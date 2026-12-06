// A tiny GPT that runs in the browser.
// Same architecture as minGPT (class repo); weights come from export_web.py.

function halfToFloat(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : (s ? -Infinity : Infinity);
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

export class GPT {
  static async load(base) {
    const [meta, buf] = await Promise.all([
      fetch(base + "meta.json").then((r) => r.json()),
      fetch(base + "weights.bin").then((r) => r.arrayBuffer()),
    ]);
    return new GPT(meta, buf);
  }

  constructor(meta, buf) {
    this.meta = meta;
    this.chars = meta.chars;
    this.stoi = Object.fromEntries(meta.chars.map((c, i) => [c, i]));
    this.C = meta.n_embd;
    this.nh = meta.n_head;
    this.hs = this.C / this.nh;
    this.L = meta.n_layer;
    this.T = meta.block_size;
    this.V = meta.vocab_size;

    // float16 -> float32 (lookup table is much faster than decoding each value)
    const lut = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) lut[i] = halfToFloat(i);
    const h = new Uint16Array(buf);
    const all = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) all[i] = lut[h[i]];

    this.w = {};
    for (const t of meta.tensors) {
      const n = t.shape.reduce((a, b) => a * b, 1);
      this.w[t.name] = all.subarray(t.offset, t.offset + n);
    }

    const C = this.C;
    this.K = Array.from({ length: this.L }, () => new Float32Array(this.T * C));
    this.Vc = Array.from({ length: this.L }, () => new Float32Array(this.T * C));
    this.x = new Float32Array(C);
    this.h = new Float32Array(C);
    this.qkv = new Float32Array(3 * C);
    this.y = new Float32Array(C);
    this.tmp = new Float32Array(C);
    this.m = new Float32Array(4 * C);
    this.att = new Float32Array(this.T);
    this.logits = new Float32Array(this.V);
    this.pos = 0;
  }

  // out = W x + b   (W is [out, in], like PyTorch)
  linear(out, x, W, b, nIn, nOut) {
    for (let o = 0; o < nOut; o++) {
      let s = b ? b[o] : 0;
      const row = o * nIn;
      for (let i = 0; i < nIn; i++) s += W[row + i] * x[i];
      out[o] = s;
    }
  }

  layerNorm(out, x, g, b) {
    const C = this.C;
    let mean = 0;
    for (let i = 0; i < C; i++) mean += x[i];
    mean /= C;
    let v = 0;
    for (let i = 0; i < C; i++) v += (x[i] - mean) * (x[i] - mean);
    const inv = 1 / Math.sqrt(v / C + 1e-5);
    for (let i = 0; i < C; i++) out[i] = (x[i] - mean) * inv * g[i] + b[i];
  }

  reset() {
    this.pos = 0;
  }

  // feed one token at the next position, return logits for what comes after it
  step(token) {
    const { C, nh, hs, w } = this;
    const p = this.pos;
    const x = this.x;
    const wte = w["transformer.wte.weight"], wpe = w["transformer.wpe.weight"];
    for (let i = 0; i < C; i++) x[i] = wte[token * C + i] + wpe[p * C + i];

    const scale = 1 / Math.sqrt(hs);
    for (let l = 0; l < this.L; l++) {
      const pre = `transformer.h.${l}.`;
      this.layerNorm(this.h, x, w[pre + "ln_1.weight"], w[pre + "ln_1.bias"]);
      this.linear(this.qkv, this.h, w[pre + "attn.c_attn.weight"], w[pre + "attn.c_attn.bias"], C, 3 * C);
      const K = this.K[l], Vc = this.Vc[l];
      for (let i = 0; i < C; i++) {
        K[p * C + i] = this.qkv[C + i];
        Vc[p * C + i] = this.qkv[2 * C + i];
      }
      const att = this.att, y = this.y;
      for (let hd = 0; hd < nh; hd++) {
        const off = hd * hs;
        let max = -Infinity;
        for (let t = 0; t <= p; t++) {
          let s = 0;
          for (let i = 0; i < hs; i++) s += this.qkv[off + i] * K[t * C + off + i];
          s *= scale;
          att[t] = s;
          if (s > max) max = s;
        }
        let sum = 0;
        for (let t = 0; t <= p; t++) {
          att[t] = Math.exp(att[t] - max);
          sum += att[t];
        }
        for (let i = 0; i < hs; i++) y[off + i] = 0;
        for (let t = 0; t <= p; t++) {
          const a = att[t] / sum;
          for (let i = 0; i < hs; i++) y[off + i] += a * Vc[t * C + off + i];
        }
      }
      this.linear(this.tmp, y, w[pre + "attn.c_proj.weight"], w[pre + "attn.c_proj.bias"], C, C);
      for (let i = 0; i < C; i++) x[i] += this.tmp[i];

      this.layerNorm(this.h, x, w[pre + "ln_2.weight"], w[pre + "ln_2.bias"]);
      this.linear(this.m, this.h, w[pre + "mlp.c_fc.weight"], w[pre + "mlp.c_fc.bias"], C, 4 * C);
      const k = Math.sqrt(2 / Math.PI);
      for (let i = 0; i < 4 * C; i++) {
        const v = this.m[i];
        this.m[i] = 0.5 * v * (1 + Math.tanh(k * (v + 0.044715 * v * v * v)));
      }
      this.linear(this.tmp, this.m, w[pre + "mlp.c_proj.weight"], w[pre + "mlp.c_proj.bias"], 4 * C, C);
      for (let i = 0; i < C; i++) x[i] += this.tmp[i];
    }
    this.layerNorm(this.h, x, w["transformer.ln_f.weight"], w["transformer.ln_f.bias"]);
    this.linear(this.logits, this.h, w["lm_head.weight"], null, C, this.V);
    this.pos++;
    return this.logits;
  }

  // run a whole context from position 0, return logits after its last token
  prime(ids) {
    this.reset();
    let out;
    for (const id of ids) out = this.step(id);
    return out;
  }

  encode(s) {
    return [...s].filter((c) => c in this.stoi).map((c) => this.stoi[c]);
  }

  // sample one token: temperature + top-k, like model.generate() in minGPT
  sample(logits, temperature, topK, rand) {
    const V = this.V;
    const sorted = Array.from(logits).sort((a, b) => b - a);
    const cut = sorted[Math.min(topK, V) - 1];
    let max = -Infinity;
    for (let i = 0; i < V; i++) if (logits[i] >= cut && logits[i] > max) max = logits[i];
    const probs = new Float32Array(V);
    let sum = 0;
    for (let i = 0; i < V; i++) {
      if (logits[i] >= cut) {
        probs[i] = Math.exp((logits[i] - max) / temperature);
        sum += probs[i];
      }
    }
    let r = rand() * sum;
    for (let i = 0; i < V; i++) {
      r -= probs[i];
      if (probs[i] > 0 && r <= 0) return i;
    }
    return logits.indexOf(max);
  }

  // generate text after `prompt`, calling onChar(c) for each new character.
  // When the context fills the block, keep the last half and continue,
  // so only a short re-read is needed instead of one per character.
  async *generate(prompt, { maxChars = 700, temperature = 1, topK = 10, rand = Math.random } = {}) {
    let ctx = this.encode(prompt);
    let logits = this.prime(ctx);
    for (let n = 0; n < maxChars; n++) {
      const id = this.sample(logits, temperature, topK, rand);
      ctx.push(id);
      yield this.chars[id];
      if (this.pos >= this.T) {
        ctx = ctx.slice(-this.T / 2);
        logits = this.prime(ctx);
      } else {
        logits = this.step(id);
      }
    }
  }
}
