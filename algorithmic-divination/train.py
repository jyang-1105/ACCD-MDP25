"""
Train the horoscope model. Based on the class chargpt.py, with a few additions:
  - uses the Mac GPU (mps) when available
  - a bigger model than gpt-mini: 8 layers, 8 heads, 256 wide (about 6.3M parameters)
  - stops by itself after max_iters (default 10000, change with --trainer.max_iters=...)
  - samples with a horoscope tag as the prompt
  - saves out2/model.pt + out2/vocab.json (needed to generate later / in the browser)
  - logs loss to out2/loss.csv and samples to out2/samples.txt (for the documentation)
  (the first, smaller model stays in out/ so the two can be compared)

run:  python train.py
"""
import json
import os
import sys

import torch

from chargpt import CharDataset
from mingpt.model import GPT
from mingpt.trainer import Trainer
from mingpt.utils import set_seed, setup_logging, CfgNode as CN


def get_config():
    C = CN()
    C.system = CN()
    C.system.seed = 3407
    C.system.work_dir = "./out2"
    C.data = CharDataset.get_default_config()
    C.model = GPT.get_default_config()
    C.model.model_type = None
    C.model.n_layer = 8
    C.model.n_head = 8
    C.model.n_embd = 256
    C.trainer = Trainer.get_default_config()
    C.trainer.learning_rate = 5e-4
    C.trainer.max_iters = 10000
    if torch.cuda.is_available():
        C.trainer.device = "cuda"
    elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        C.trainer.device = "mps"
    else:
        C.trainer.device = "cpu"
    C.sample_prompt = "@pisces/general\n"
    return C


if __name__ == "__main__":
    config = get_config()
    config.merge_from_args(sys.argv[1:])
    print(config)
    setup_logging(config)
    set_seed(config.system.seed)

    text = open("input.txt", "r", encoding="utf-8").read()
    train_dataset = CharDataset(config.data, text)

    config.model.vocab_size = train_dataset.get_vocab_size()
    config.model.block_size = train_dataset.get_block_size()
    model = GPT(config.model)

    work = config.system.work_dir
    with open(os.path.join(work, "vocab.json"), "w") as f:
        json.dump({
            "chars": [train_dataset.itos[i] for i in range(train_dataset.vocab_size)],
            "model_type": config.model.model_type,
            "n_layer": config.model.n_layer,
            "n_head": config.model.n_head,
            "n_embd": config.model.n_embd,
            "block_size": config.model.block_size,
        }, f)

    loss_log = open(os.path.join(work, "loss.csv"), "w")
    loss_log.write("iter,loss\n")
    sample_log = open(os.path.join(work, "samples.txt"), "w")

    trainer = Trainer(config.trainer, model, train_dataset)

    def batch_end_callback(trainer):
        it = trainer.iter_num
        if it % 10 == 0:
            loss = trainer.loss.item()
            print(f"iter {it}: train loss {loss:.4f}  ({trainer.iter_dt * 1000:.0f}ms/iter)")
            loss_log.write(f"{it},{loss:.5f}\n")
            loss_log.flush()

        if it % 500 == 0 or it == config.trainer.max_iters - 1:
            model.eval()
            with torch.no_grad():
                ctx = config.sample_prompt
                x = torch.tensor([train_dataset.stoi.get(s, 0) for s in ctx], dtype=torch.long)[None, ...].to(trainer.device)
                y = model.generate(x, 400, temperature=1.0, do_sample=True, top_k=10)[0]
                completion = "".join(train_dataset.itos[int(i)] for i in y)
            print(completion)
            sample_log.write(f"===== iter {it}  loss {trainer.loss.item():.4f}\n{completion}\n\n")
            sample_log.flush()
            print("saving model")
            torch.save(model.state_dict(), os.path.join(work, "model.pt"))
            model.train()

    trainer.set_callback("on_batch_end", batch_end_callback)
    trainer.run()
    torch.save(model.state_dict(), os.path.join(work, "model.pt"))
    print("done. model saved to", os.path.join(work, "model.pt"))
