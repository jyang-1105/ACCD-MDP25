// Turns a reading into a card image, with the night sky of that moment behind it.

const W = 1080, H = 1350, M = 96;

function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/), lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function makeCard({ sky, date, who, question, omen, where, main, extra, number }) {
  try { await document.fonts.load("300 40px Newsreader"); await document.fonts.load("italic 300 40px Newsreader"); } catch {}
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");

  // the sky, cropped to fill
  ctx.fillStyle = "#05060f";
  ctx.fillRect(0, 0, W, H);
  if (sky) {
    const s = Math.max(W / sky.width, H / sky.height);
    const sw = sky.width * s, sh = sky.height * s;
    ctx.drawImage(sky, (W - sw) / 2, (H - sh) / 2, sw, sh);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(3,4,12,0.35)");
  shade.addColorStop(0.5, "rgba(3,4,12,0.6)");
  shade.addColorStop(1, "rgba(3,4,12,0.8)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  const serif = (size, italic = false) => `${italic ? "italic " : ""}300 ${size}px Newsreader, Georgia, serif`;
  const sans = (size) => `400 ${size}px Newsreader, Georgia, serif`;
  ctx.textBaseline = "alphabetic";
  let y = M + 10;

  ctx.fillStyle = "#fff";
  ctx.font = serif(40);
  ctx.fillText("Morning Sky", M, y);
  ctx.font = sans(26);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.textAlign = "right";
  ctx.fillText(date, W - M, y);
  ctx.textAlign = "left";
  y += 40;
  ctx.fillText(who, M, y);

  y += 110;
  if (question) {
    ctx.font = serif(34);
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    for (const l of wrap(ctx, `“${question}”`, W - 2 * M)) { ctx.fillText(l, M, y); y += 46; }
    y += 30;
  }

  ctx.font = serif(64);
  ctx.fillStyle = "#fff";
  for (const l of wrap(ctx, omen, W - 2 * M)) { ctx.fillText(l, M, y); y += 74; }
  y += 6;
  ctx.font = sans(26);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  for (const l of wrap(ctx, where, W - 2 * M)) { ctx.fillText(l, M, y); y += 36; }

  y += 50;
  ctx.font = serif(36);
  ctx.fillStyle = "#fff";
  for (const l of wrap(ctx, main, W - 2 * M)) { ctx.fillText(l, M, y); y += 52; }

  y += 40;
  for (const [label, text] of extra) {
    if (y > H - 220) break;
    ctx.font = sans(24);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(label, M, y);
    ctx.font = serif(30);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    const lines = wrap(ctx, text, W - 2 * M - 170).slice(0, 3);
    lines.forEach((l, i) => ctx.fillText(l, M + 170, y + i * 42));
    y += lines.length * 42 + 22;
  }

  ctx.font = sans(26);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillText(`Your number is ${number}`, M, H - M);
  ctx.textAlign = "right";
  ctx.fillText("A reading written by a small language model", W - M, H - M);

  return c;
}
