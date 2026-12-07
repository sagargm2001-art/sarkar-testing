// Pre-launch checks on dist/: SEO tags, headings, accessible names, JSON-LD, inline styles, weight, contrast.
// Usage: node tools/check.mjs   (run after node build.mjs). Exits 1 on errors.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, "dist");
const SITE_URL = JSON.parse(readFileSync(join(ROOT, "src/data/site.json"), "utf8")).url.replace(/\/$/, ""); // the canonical domain
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && files.push(p); } })(DIST);

const errors = [], notes = [];
const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
let maxGz = 0;
for (const f of files) {
  const rel = relative(DIST, f).replace(/\\/g, "/");
  const h = readFileSync(f, "utf8");
  const err = (m) => errors.push(`${rel}: ${m}`);
  const unesc = (t) => t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const title = unesc((h.match(/<title>([^<]*)<\/title>/) || [])[1] || "");
  const desc = unesc((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
  if (!title) err("missing <title>"); else if (title.length > 65) err(`title ${title.length} chars`);
  if (!desc) err("missing meta description"); else if (desc.length < 70 || desc.length > 165) err(`description ${desc.length} chars`);
  if (rel !== "404.html" && !h.includes(`<link rel="canonical" href="${SITE_URL}`)) err(`missing canonical on ${SITE_URL}`);
  if (rel === "404.html" && !h.includes('<meta name="robots" content="noindex">')) err("404 page is not noindex");
  const h1 = (h.match(/<h1[\s>]/g) || []).length; if (h1 !== 1) err(`${h1} <h1> elements`);
  if (/ style="/.test(h.replace(/<svg class="sprite"[^>]*>/, ""))) err("inline style attribute (blocked by CSP)");
  // Marathi pages live at mr.html and mr/…; each page except 404 names both language versions, and they exist
  const mr = rel === "mr.html" || rel.startsWith("mr/");
  if (!h.includes(`<html lang="${mr ? "mr-IN" : "en-IN"}">`)) err(`missing lang (${mr ? "mr-IN" : "en-IN"})`);
  if (rel !== "404.html") for (const hl of ["en-IN", "mr-IN", "x-default"]) {
    const href = (h.match(new RegExp(`<link rel="alternate" hreflang="${hl}" href="([^"]+)">`)) || [])[1];
    if (!href) { err(`missing hreflang ${hl}`); continue; }
    const p = href.replace(SITE_URL, "").replace(/^\/$/, "/index").replace(/^\//, "");
    if (!files.some((f) => relative(DIST, f).replace(/\\/g, "/") === p + ".html")) err(`hreflang ${hl} points to a missing page: ${href}`);
  }
  if (!h.includes('class="lang"')) err("no English / मराठी switch");
  if (!/<main id="main">/.test(h)) err("missing <main>");
  if (/maximum-scale|user-scalable=no/.test(h)) err("zoom disabled");
  for (const m of h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) if (!strip(m[2]) && !/aria-label="/.test(m[1])) err(`link without text: ${m[1].slice(0, 60)}`);
  for (const m of h.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) if (!strip(m[2]) && !/aria-label="/.test(m[1])) err(`button without text`);
  for (const m of h.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) if (/^(click here|read more|here)$/i.test(strip(m[1]))) err(`vague link text "${strip(m[1])}"`);
  for (const m of h.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    if (/type="(hidden|checkbox)"/.test(m[2])) continue;
    const id = (m[2].match(/id="([^"]+)"/) || [])[1];
    if (!id || !h.includes(`for="${id}"`)) err(`form field without label: ${m[0].slice(0, 60)}`);
  }
  const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i); if (dup.length) err(`duplicate ids: ${[...new Set(dup)].join(", ")}`);
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch { err("invalid JSON-LD"); } }
  for (const m of h.matchAll(/<img\b([^>]*)>/g)) if (!/alt="/.test(m[1])) err("img without alt");
  maxGz = Math.max(maxGz, gzipSync(h).length);
}

// WCAG contrast for the colour pairs the CSS actually uses
const lum = (hex) => { const c = hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pairs = {
  page: [["text on bg", "#0f1f3d", "#f4f6fa"], ["muted on bg", "#4a5873", "#f4f6fa"], ["muted on white", "#4a5873", "#ffffff"], ["muted on surface-2", "#4a5873", "#eef2f8"], ["muted on checked doc", "#4a5873", "#e7f5ea"], ["navy heading on bg", "#12306b", "#f4f6fa"], ["navy on navy-soft chip", "#12306b", "#e8eef9"], ["saffron text on white", "#b34100", "#ffffff"], ["saffron text on saffron-soft", "#b34100", "#fff1e6"], ["green text on green-soft", "#13703a", "#e7f5ea"], ["purple icon on tint", "#5b2a86", "#f1e9fb"], ["teal icon on tint", "#0c5f68", "#e2f3f5"], ["error text", "#b42318", "#ffffff"]],
  buttons: [["white on navy", "#ffffff", "#12306b"], ["white on WhatsApp green", "#ffffff", "#13703a"], ["white on dark saffron", "#ffffff", "#c2410c"], ["navy on yellow", "#0b1f4a", "#ffc928"], ["CTA card text", "#dbe3f2", "#12306b"]],
  topbar: [["white on saffron end", "#ffffff", "#c2410c"], ["white on saffron mid", "#ffffff", "#a1430f"], ["white on green mid", "#ffffff", "#1f6b37"], ["white on green end", "#ffffff", "#15803d"], ["language switch, current", "#12306b", "#ffffff"]],
  // moving services bar in the header (navy-deep band, dark saffron tag)
  ticker: [["service name", "#ffffff", "#0b1f4a"], ["other-language name", "#b8c4da", "#0b1f4a"], ["name on hover", "#ffc928", "#0b1f4a"], ["All services tag", "#ffffff", "#c2410c"]],
  footer: [["footer text", "#d6deeb", "#0b1f4a"], ["footer headings", "#ffb27a", "#0b1f4a"], ["footer note", "#b8c4da", "#0b1f4a"], ["footer links", "#ffffff", "#0b1f4a"]],
  // stat cards: navy-deep + 9% white (hover state, the lightest case) = #213359
  stats: [["stats Marathi line", "#ffb27a", "#0b1f4a"], ["stat label", "#e9eef7", "#213359"], ["stat Marathi label", "#b8c4da", "#213359"], ["stats note", "#b8c4da", "#0b1f4a"]],
  // 3D galaxy (src/galaxy.css): night sky at its lightest (#16306a, centre of the radial), cards' lighter end #1d2f60
  // "All services" board on service pages: navy head (Pause hover = navy + 12% white), current row saffron-soft, hover navy-soft
  board: [["heading on navy", "#ffffff", "#12306b"], ["Pause on hover", "#ffffff", "#2e497d"], ["name, current row", "#12306b", "#fff1e6"], ["Marathi, current row", "#4a5873", "#fff1e6"], ["This page pill", "#b34100", "#ffffff"], ["name on hover", "#b34100", "#e8eef9"], ["Marathi on hover", "#4a5873", "#e8eef9"]],
  galaxy: [["kicker on sky", "#ffb27a", "#16306a"], ["hint, foot", "#c9d4ea", "#16306a"], ["card name", "#ffffff", "#1d2f60"], ["card Marathi", "#c9d4ea", "#1d2f60"], ["Pause button", "#e9eef7", "#16306a"]],
};
for (const [mode, list] of Object.entries(pairs)) for (const [name, fg, bg] of list) {
  const r = ratio(fg, bg);
  if (r < 4.5) errors.push(`contrast ${mode} ${name}: ${r.toFixed(2)}:1 (< 4.5)`);
  else notes.push(`contrast ${mode.padEnd(7)} ${name.padEnd(30)} ${r.toFixed(2)}:1`);
}

console.log(`Checked ${files.length} pages. Largest page ${(maxGz / 1024).toFixed(1)} KB gzipped (HTML incl. inline CSS).`);
console.log(notes.join("\n"));
if (errors.length) { console.log(`\n${errors.length} problem(s):\n` + errors.map((e) => "  ✗ " + e).join("\n")); process.exit(1); }
console.log("\nAll checks passed.");
