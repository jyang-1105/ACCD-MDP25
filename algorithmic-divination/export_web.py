"""
Export the trained model so the webpage can run it in the browser.

  python export_web.py          (the newest model, in out2/)
  python export_web.py out      (the first, smaller model)

reads   <folder>/model.pt + <folder>/vocab.json
writes  model/weights.bin   all weights as float16, one after another
        model/meta.json     vocabulary, model size, where each weight sits in weights.bin,
                            plus a few reference numbers to check the browser version
        model/horoscope.pt  a copy of the PyTorch weights to publish with the documentation
"""
import json
import os
import shutil
import sys

import numpy as np
import torch

from mingpt.model import GPT

WORK = sys.argv[1] if len(sys.argv) > 1 else "out2"
vocab = json.load(open(f"{WORK}/vocab.json"))
chars = vocab["chars"]
stoi = {c: i for i, c in enumerate(chars)}

config = GPT.get_default_config()
config.model_type = vocab["model_type"]
if not config.model_type:  # a custom size, given layer by layer
    config.n_layer, config.n_head, config.n_embd = vocab["n_layer"], vocab["n_head"], vocab["n_embd"]
config.vocab_size = len(chars)
config.block_size = vocab["block_size"]
model = GPT(config)
sd = torch.load(f"{WORK}/model.pt", map_location="cpu")
model.load_state_dict(sd)
model.eval()

os.makedirs("model", exist_ok=True)
tensors, offset = [], 0
with open("model/weights.bin", "wb") as f:
    for name, t in sd.items():
        if name.endswith(".attn.bias"):  # causal mask, not a weight
            continue
        a = t.detach().float().numpy().astype("<f2")
        f.write(a.tobytes())
        tensors.append({"name": name, "shape": list(a.shape), "offset": offset})
        offset += a.size

# reference: logits for the last position of a test prompt, computed with
# the float16-rounded weights so the browser should match closely
test_prompt = "@pisces/general\nToday"
sd16 = {k: v.half().float() for k, v in sd.items()}
model.load_state_dict(sd16)  # reuse the same model; building a second one from this config fails
with torch.no_grad():
    x = torch.tensor([[stoi[c] for c in test_prompt]], dtype=torch.long)
    logits, _ = model(x)
last = logits[0, -1].tolist()

meta = {
    "chars": chars,
    "n_layer": config.n_layer,
    "n_head": config.n_head,
    "n_embd": config.n_embd,
    "block_size": config.block_size,
    "vocab_size": len(chars),
    "dtype": "float16",
    "n_values": offset,
    "tensors": tensors,
    "test": {"prompt": test_prompt, "last_logits": [round(v, 5) for v in last]},
}
json.dump(meta, open("model/meta.json", "w"))
shutil.copy(f"{WORK}/model.pt", "model/horoscope.pt")

print(f"wrote model/weights.bin ({os.path.getsize('model/weights.bin') / 1e6:.1f} MB, {offset:,} values)")
print("wrote model/meta.json and model/horoscope.pt")
