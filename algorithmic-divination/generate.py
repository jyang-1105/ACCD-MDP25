"""
Ask the trained model for one horoscope.

  python generate.py                                  # pisces / general, newest model (out2)
  python generate.py --work_dir out                   # the first, smaller model
  python generate.py --sign leo --category love
  python generate.py --sign leo --temp 1.3 --seed 20261205
"""
import argparse
import json

import torch

from mingpt.model import GPT

p = argparse.ArgumentParser()
p.add_argument("--sign", default="pisces")
p.add_argument("--category", default="general")
p.add_argument("--temp", type=float, default=1.0)
p.add_argument("--top_k", type=int, default=10)
p.add_argument("--seed", type=int, default=None)
p.add_argument("--length", type=int, default=600)
p.add_argument("--work_dir", default="./out2")
a = p.parse_args()

vocab = json.load(open(f"{a.work_dir}/vocab.json"))
chars = vocab["chars"]
stoi = {c: i for i, c in enumerate(chars)}

config = GPT.get_default_config()
config.model_type = vocab["model_type"]
if not config.model_type:  # a custom size, given layer by layer
    config.n_layer, config.n_head, config.n_embd = vocab["n_layer"], vocab["n_head"], vocab["n_embd"]
config.vocab_size = len(chars)
config.block_size = vocab["block_size"]
model = GPT(config)
model.load_state_dict(torch.load(f"{a.work_dir}/model.pt", map_location="cpu"))
model.eval()

if a.seed is not None:
    torch.manual_seed(a.seed)

prompt = f"@{a.sign.lower()}/{a.category.lower()}\n"
x = torch.tensor([stoi[c] for c in prompt if c in stoi], dtype=torch.long)[None, ...]
with torch.no_grad():
    y = model.generate(x, a.length, temperature=a.temp, do_sample=True, top_k=a.top_k)[0]
out = "".join(chars[int(i)] for i in y)[len(prompt):]
print(prompt + out.split("\n\n")[0].strip())
