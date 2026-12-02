// Prepares the Aaple Sarkar / Maha e-Seva Kendra logo (the one the old site used) for the web, with headless Chrome.
// Input:  src/brand/logo-original.png   (old site: /admin/assets/images/logo/1759816423aaple-sarkar.png)
// Output: src/static/logo/logo-<w>.webp  responsive copies for the header and footer
//         src/brand/logo.png             trimmed full-size PNG (make-images uses it for og.png and the app icons)
//         src/brand/logo-mark.png        only the tricolour "e" symbol, for sizes where the full logo is unreadable (favicon)
//         src/static/logo/mark-<h>.webp  the same symbol, 96 and 144 px tall (the glowing core of the home-page service galaxy)
//         src/data/logo.json             { width, height, widths }
// Usage: node tools/make-logo.mjs   (then node tools/make-images.mjs, then node build.mjs)
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BRAND = join(ROOT, "src", "brand");
const OUT = join(ROOT, "src", "static", "logo");
const PROFILE = join(tmpdir(), "tje-logo-chrome");
const WIDTHS = [80, 120, 160, 240, 320];
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
  .find((p) => p && existsSync(p));
if (!CHROME) throw new Error("Chrome/Edge not found. Set CHROME_PATH.");

const page = `<!doctype html><meta charset="utf-8"><body><script>
(async () => {
  const img = new Image(); img.src = "/logo-original.png"; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const base = document.createElement("canvas"); base.width = W; base.height = H;
  const bx = base.getContext("2d"); bx.drawImage(img, 0, 0);
  const px = bx.getImageData(0, 0, W, H).data;
  const bbox = (keep) => { let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (keep(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
  const crop = (src, b, keep) => { const c = document.createElement("canvas"); c.width = b.w; c.height = b.h;
    const x = c.getContext("2d"); x.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    if (keep) { const d = x.getImageData(0, 0, b.w, b.h); for (let i = 0; i < b.w * b.h; i++) if (!keep((i % b.w) + b.x, Math.floor(i / b.w) + b.y)) d.data[i * 4 + 3] = 0; x.putImageData(d, 0, 0); }
    return c; };
  const resize = (src, w) => { let cur = src, cw = src.width, ch = src.height;
    while (cw / 2 >= w) { const c = document.createElement("canvas"); c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, c.width, c.height); cur = c; cw = c.width; ch = c.height; }
    const c = document.createElement("canvas"); c.width = w; c.height = Math.round(src.height * w / src.width);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, c.width, c.height); return c; };

  // 1. full logo, trimmed to its visible pixels
  const full = bbox((x, y) => px[(y * W + x) * 4 + 3] > 8);
  const logo = crop(base, full);
  const variants = {};
  for (const w of ${JSON.stringify(WIDTHS)}) variants[w] = resize(logo, w).toDataURL("image/webp", 0.8);

  // 2. the "e" symbol only: flood-fill from seeds inside the saffron flame, green flame and blue ring/e,
  //    each staying inside its own colour, so the neighbouring "महा" and Aaple Sarkar artwork are left out.
  const at = (x, y) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  const tests = {
    orange: ([r, g, b, a]) => a > 0 && r > 170 && g > 70 && g < 190 && b < 110 && r - g > 50,
    green: ([r, g, b, a]) => a > 0 && g > r + 25 && g > b + 15,
    blue: ([r, g, b, a]) => a > 0 && b > r + 25 && b > g + 25,
  };
  const inMark = new Uint8Array(W * H);
  const seeds = [];
  // seeds = the first pixel of each colour found in the right-hand part of the logo (where only the "e" symbol lives)
  for (const [name, t] of Object.entries(tests)) {
    let best = null;
    for (let y = 0; y < H && !best; y += 2) for (let x = Math.round(W * 0.7); x < W && !best; x += 2) if (t(at(x, y)) && at(x, y)[3] > 200) best = [x, y];
    if (!best) throw new Error("no seed for " + name);
    seeds.push([best, t]);
  }
  for (const [[sx, sy], t] of seeds) {
    const stack = [[sx, sy]];
    while (stack.length) { const [x, y] = stack.pop(); if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const k = y * W + x; if (inMark[k] || !t(at(x, y))) continue; inMark[k] = 1;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]); }
  }
  // the inner "e" is a separate blue shape inside the ring: add every blue pixel inside the ring's box
  const ring = bbox((x, y) => inMark[y * W + x] && tests.blue(at(x, y)));
  for (let y = ring.y; y < ring.y + ring.h; y++) for (let x = ring.x; x < ring.x + ring.w; x++) if (tests.blue(at(x, y))) inMark[y * W + x] = 1;
  // keep the soft anti-aliased edge: one pixel around the shapes
  const grown = inMark.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!inMark[y * W + x] && (inMark[y * W + x + 1] || inMark[y * W + x - 1] || inMark[(y + 1) * W + x] || inMark[(y - 1) * W + x])) {
    const [r, g, b] = at(x, y); if (!(r < 80 && g < 80 && b < 80) && !(r > 180 && g < 60 && b < 60)) grown[y * W + x] = 1; }
  const markBox = bbox((x, y) => grown[y * W + x] && px[(y * W + x) * 4 + 3] > 8);
  const mark = crop(base, markBox, (x, y) => grown[y * W + x]);
  const markVariants = {};
  for (const h of [96, 144]) markVariants[h] = resize(mark, Math.round((mark.width * h) / mark.height)).toDataURL("image/webp", 0.9);

  await fetch("/result", { method: "POST", body: JSON.stringify({ width: logo.width, height: logo.height, trim: full, markBox,
    png: logo.toDataURL("image/png"), mark: mark.toDataURL("image/png"), variants, markVariants }) });
  document.title = "done";
})().catch((e) => fetch("/result", { method: "POST", body: JSON.stringify({ error: String(e) }) }));
</script>`;

let done;
const result = new Promise((r) => { done = r; });
const server = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/result") {
    const chunks = []; req.on("data", (c) => chunks.push(c));
    req.on("end", () => { res.end("ok"); done(JSON.parse(Buffer.concat(chunks).toString("utf8"))); });
    return;
  }
  if (req.url === "/logo-original.png") { res.writeHead(200, { "Content-Type": "image/png" }); return res.end(readFileSync(join(BRAND, "logo-original.png"))); }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(page);
});
server.listen(0, "127.0.0.1", async () => {
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${PROFILE}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  const timer = setTimeout(() => { console.error("Timed out"); chrome.kill(); process.exit(1); }, 120000);
  const d = await result;
  clearTimeout(timer); chrome.kill(); server.close();
  try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold it */ }
  if (d.error) throw new Error(d.error);
  const buf = (u) => Buffer.from(u.split(",")[1], "base64");
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  for (const [w, u] of Object.entries(d.variants)) { const b = buf(u); writeFileSync(join(OUT, `logo-${w}.webp`), b); console.log(`logo-${w}.webp  ${(b.length / 1024).toFixed(1)} KB`); }
  for (const [h, u] of Object.entries(d.markVariants)) { const b = buf(u); writeFileSync(join(OUT, `mark-${h}.webp`), b); console.log(`mark-${h}.webp  ${(b.length / 1024).toFixed(1)} KB`); }
  writeFileSync(join(BRAND, "logo.png"), buf(d.png));
  writeFileSync(join(BRAND, "logo-mark.png"), buf(d.mark));
  writeFileSync(join(ROOT, "src", "data", "logo.json"), JSON.stringify({ width: d.width, height: d.height, widths: WIDTHS }, null, 2));
  console.log(`logo.png ${d.width}x${d.height} (trim ${JSON.stringify(d.trim)}), logo-mark.png ${d.markBox.w}x${d.markBox.h} at ${d.markBox.x},${d.markBox.y}`);
});
