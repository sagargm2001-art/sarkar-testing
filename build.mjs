// Static site generator for aaplesarkarsevamumbai.com (Tuljabhavani Enterprises): zero dependencies (Node 18+).
// Usage: node build.mjs   → writes ./dist
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, "src");
const OUT = join(ROOT, "dist");
const site = JSON.parse(readFileSync(join(SRC, "data/site.json"), "utf8"));
const services = JSON.parse(readFileSync(join(SRC, "data/services.json"), "utf8"));
const bannerMeta = existsSync(join(SRC, "data/banners.json")) ? JSON.parse(readFileSync(join(SRC, "data/banners.json"), "utf8")) : {};
// Marathi text of each service (summary, intro, documents, sections), keyed by slug. Arrays line up with services.json.
const servicesMr = existsSync(join(SRC, "data/services.mr.json")) ? JSON.parse(readFileSync(join(SRC, "data/services.mr.json"), "utf8")) : {};
const BUILD_DATE = new Date().toISOString().slice(0, 10);
const YEAR = new Date().getFullYear();

/* ---------------- helpers ---------------- */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sha = (s, enc = "base64") => createHash("sha256").update(s).digest(enc);
const abs = (p) => site.url + (p === "/" ? "/" : p);
const write = (rel, content) => { const f = join(OUT, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, content); };
// Preview build for a GitHub Pages project site, which lives under a sub-path:
//   PAGES_URL=https://<user>.github.io/<repo> node build.mjs
// Root-relative links get the /<repo> prefix, link previews (og:url / og:image) point at the preview,
// and every page is noindex so the copy never competes with the real domain in Google.
const PAGES_URL = (process.env.PAGES_URL || "").replace(/\/$/, "");
const BASE = PAGES_URL ? new URL(PAGES_URL).pathname.replace(/\/$/, "") : "";
const rebase = (html) => !PAGES_URL ? html : html
  .replace(/(\shref=")\/(mr\/services|services|mr)(?=["?#])/g, "$1/$2/") // on GitHub Pages these are also folders
  .replace(/(\s(?:href|src|action)=")\/(?!\/)/g, `$1${BASE}/`)
  .replace(/(\s(?:srcset|imagesrcset)=")([^"]*)"/g, (m, a, v) => a + v.replace(/(^|,\s*)\/(?!\/)/g, `$1${BASE}/`) + '"');

/* ---------------- languages ---------------- */
// Every page is built twice: English at /… and Marathi at /mr/… (buildLang below). Templates keep both texts side by
// side, T("English", "मराठी"), and localised links go through P(). Paths given to emit()/page() are the English ones.
const LANGS = { en: { html: "en-IN", og: "en_IN", name: "English" }, mr: { html: "mr-IN", og: "mr_IN", name: "मराठी" } };
let LANG = "en";
const isMr = () => LANG === "mr";
const T = (en, mr) => (LANG === "mr" ? mr : en);
// The same page in a language: "/" → "/mr", "/about" → "/mr/about", "/#how" → "/mr#how", "/services?q=x" → "/mr/services?q=x"
const inLang = (p, lang) => (lang === "en" ? p : p === "/" ? "/mr" : /^\/[#?]/.test(p) ? "/mr" + p.slice(1) : "/mr" + p);
const P = (p) => inLang(p, LANG);
const other = () => (isMr() ? "en" : "mr"); // the language of the small second line (e.g. a service's name in the other language)
// Per-service text in the current language (falls back to English where the Marathi is missing)
const sName = (s) => T(s.name, s.nameMr || s.name);
const sAlt = (s) => T(s.nameMr || "", s.name);
const sText = (s, key) => (isMr() && servicesMr[s.slug]?.[key] != null ? servicesMr[s.slug][key] : s[key]);
const svcPath = (s) => `/services/${s.slug}`;
const svcUrl = (s) => P(svcPath(s));
const wa = (text) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
const tel = `tel:${site.phoneE164}`;
const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(site.mapsQuery)}`;
const mapEmbed = `https://www.google.com/maps?q=${encodeURIComponent(site.mapsQuery)}&output=embed`;
const reviewUrl = site.googleReviewUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapsQuery)}`;
const addrLine = `${site.address.line1}, ${site.address.line2}, ${site.address.locality}, ${site.address.city} ${site.address.postalCode}`;
const years = YEAR - site.since + 1; // calendar years served, counting this one (2015–2026 = 12); same number everywhere
const ext = 'target="_blank" rel="noopener"';
const warnings = [];
const branches = site.branches || [];
// Service request backend (tools/request-backend: a Google Apps Script web app). When it is set, the forms send the
// request straight to the owner's WhatsApp and the visitor stays on the site. Until then they open WhatsApp on the
// visitor's phone. REQUEST_ENDPOINT overrides site.json for a test build.
const endpoint = process.env.REQUEST_ENDPOINT || site.requestEndpoint || "";
const endpointOrigins = !endpoint ? [] : [new URL(endpoint).origin, ...(new URL(endpoint).hostname === "script.google.com" ? ["https://script.googleusercontent.com"] : [])];
!endpoint && warnings.push("Service request form: no backend set (site.json → requestEndpoint), so it opens WhatsApp on the visitor's phone. To have requests arrive on WhatsApp by themselves, follow tools/request-backend/SETUP.md.");

/* banners + logo: copied with a content hash in the name so they can be cached for a year */
const bannerFiles = {};
const hashedImg = (dir, key) => {
  if (!bannerFiles[key]) {
    const buf = readFileSync(join(SRC, "static", dir, `${key}.webp`));
    bannerFiles[key] = { rel: `assets/b/${key}.${sha(buf, "hex").slice(0, 8)}.webp`, buf };
  }
  return "/" + bannerFiles[key].rel;
};
const bannerSrc = (name, w) => hashedImg("banners", `${name}-${w}`);
// Aaple Sarkar / Maha e-Seva Kendra logo, as on the old site (tools/make-logo.mjs). `w` = CSS width in px.
const logoMeta = existsSync(join(SRC, "data/logo.json")) ? JSON.parse(readFileSync(join(SRC, "data/logo.json"), "utf8")) : null;
const LOGO_ALT = () => T("Aaple Sarkar and Maha e-Seva Kendra logo", "आपले सरकार आणि महा ई-सेवा केंद्राचा लोगो");
const logoImg = ({ w, sizes = `${w}px`, cls = "logo", alt = LOGO_ALT() }) => {
  if (!logoMeta) { warnings.push("Logo missing: run node tools/make-logo.mjs"); return ""; }
  const h = Math.round((w * logoMeta.height) / logoMeta.width);
  const set = logoMeta.widths.filter((x) => x <= w * 3).map((x) => `${hashedImg("logo", `logo-${x}`)} ${x}w`).join(", ");
  const def = logoMeta.widths.find((x) => x >= w * 2) || logoMeta.widths[logoMeta.widths.length - 1];
  return `<img class="${cls}" src="${hashedImg("logo", `logo-${def}`)}" srcset="${set}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}" decoding="async">`;
};
const srcset = (name) => bannerMeta[name].widths.map((w) => `${bannerSrc(name, w)} ${w}w`).join(", ");
const BANNER_SIZES = "(min-width: 1120px) 1072px, (min-width: 720px) calc(100vw - 48px), calc(100vw - 32px)";
const bannerImg = (b, { eager = false, sizes = BANNER_SIZES } = {}) => {
  const m = bannerMeta[b.name];
  if (!m) { warnings.push(`Banner ${b.name} not found: run node tools/make-banners.mjs`); return ""; }
  const def = m.widths.find((w) => w >= 800) || m.widths[m.widths.length - 1];
  return `<img src="${bannerSrc(b.name, def)}" srcset="${srcset(b.name)}" sizes="${sizes}" width="${m.width}" height="${m.height}" alt="${esc(T(b.alt, b.altMr || b.alt))}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};

// "10 am" / "सकाळी 10" (Marathi says the part of the day first). Keep in step with nice() in src/app.js.
const nice = (t) => {
  const [h, m] = t.split(":").map(Number), n = `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""}`;
  return T(`${n} ${h < 12 ? "am" : "pm"}`, `${h < 12 ? "सकाळी" : h < 16 ? "दुपारी" : h < 20 ? "सायंकाळी" : "रात्री"} ${n}`);
};
const DAY_MR = { Monday: "सोमवार", Tuesday: "मंगळवार", Wednesday: "बुधवार", Thursday: "गुरुवार", Friday: "शुक्रवार", Saturday: "शनिवार", Sunday: "रविवार" };
const dayName = (d) => T(d, DAY_MR[d] || d);
const MONTH_MR = { January: "जानेवारी", February: "फेब्रुवारी", March: "मार्च", April: "एप्रिल", May: "मे", June: "जून", July: "जुलै", August: "ऑगस्ट", September: "सप्टेंबर", October: "ऑक्टोबर", November: "नोव्हेंबर", December: "डिसेंबर" };
const monthsMr = (s) => String(s).replace(/[A-Z][a-z]+/g, (w) => MONTH_MR[w] || w); // "December 2026" → "डिसेंबर 2026"
const hoursSummaryText = () => {
  const open = site.hours.week.filter((d) => d.open);
  const same = open.every((d) => d.open === open[0].open && d.close === open[0].close);
  if (same && open.length === 6 && !site.hours.week[6].open) return `${T("Mon–Sat", "सोम–शनि")}, ${nice(open[0].open)} – ${nice(open[0].close)}`;
  return T("See opening hours", "कामकाजाच्या वेळा पाहा");
};
if (!site.hours.confirmed) warnings.push("Opening hours are sample values (site.json → hours.confirmed = false).");
if (!site.email) warnings.push("No email set (site.json → email). Pages show phone/WhatsApp only.");
if (!site.geo) warnings.push("No map coordinates (site.json → geo). LocalBusiness schema has no geo.");
if (!site.googleReviewUrl) warnings.push("No Google review link (site.json → googleReviewUrl). Falls back to a Maps search link.");
branches.length && warnings.push("Branch office (Kalachowki) comes from the owner's banner: confirm before launch.");
logoMeta && !site.centreId && warnings.push("Header/footer show the Aaple Sarkar + Maha e-Seva Kendra logo: confirm the centre is authorised and add its Centre ID (site.json → centreId).");
site.banners?.about && warnings.push("The About banner shows the State Emblem of India / Maharashtra Govt seal: get emblem-free versions before launch.");
site.stats?.items?.length && warnings.push(`Trust numbers (${site.stats.items.filter((i) => i.value !== "years").map((i) => i.value).join(", ")}): keep them in line with the centre's records and site.json → stats.asOf current.`);
services.filter((s) => s.documentsNeedReview).forEach((s) => warnings.push(`Document list needs owner review: ${s.name}`));
services.filter((s) => s.fee == null).length && warnings.push(`${services.filter((s) => s.fee == null).length} services have no fee set (shown as "Ask us").`);

/* ---------------- icons (inline SVG sprite) ---------------- */
const ICONS = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z"/><path d="M8.5 10.5h7M8.5 13.5h4.5"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  store: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  scale: '<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0zM8 21h8"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 13h3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-6h4v6"/>',
  // solid mobile phone with ringing waves, on the floating Call button
  mobile: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5.7 2.5h5.6a2.2 2.2 0 0 1 2.2 2.2v14.6a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V4.7a2.2 2.2 0 0 1 2.2-2.2zM5.4 5.4v11.2h6.2V5.4zm3.1 12.75a.95.95 0 1 0 0 1.9.95.95 0 1 0 0-1.9z"/><path d="M15.8 9.2a4 4 0 0 1 0 5.6M18.4 6.6a7.6 7.6 0 0 1 0 10.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  lang: '<path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c-1 4-4 7-6 8M13 21l4-10 4 10M14.5 17.5h5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="m8.6 13.9-1.6 7.6 5-2.6 5 2.6-1.6-7.6"/><path d="m9.7 9 1.6 1.6 3-3"/>',
  // WhatsApp glyph (filled), used on the floating button
  whatsapp: '<path fill="currentColor" stroke="none" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/>',
};
const CAT_ICON = { cert: "doc", biz: "store", legal: "scale", id: "idcard", other: "shield" };
const sprite = `<svg class="sprite" width="0" height="0" aria-hidden="true"><defs>${Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join("")}</defs></svg>`;
const ic = (n, label) => `<svg class="ico" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><use href="#i-${n}"/></svg>`;

/* ---------------- assets ---------------- */
const minCss = (c) => c.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{};,>])\s*/g, "$1").replace(/;}/g, "}").replace(/:\s+/g, ":").trim();
const css = minCss(readFileSync(join(SRC, "styles.css"), "utf8"));
const js = readFileSync(join(SRC, "app.js"), "utf8");
const jsName = `assets/app.${sha(js, "hex").slice(0, 10)}.js`;

/* ---------------- structured data ---------------- */
const BIZ_ID = site.url + "/#business";
const business = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": BIZ_ID,
  name: site.name,
  alternateName: [site.descriptor, site.nameMr, site.descriptorMr].filter(Boolean),
  url: site.url + "/",
  telephone: site.phoneE164,
  ...(site.email ? { email: site.email } : {}),
  image: site.url + "/og.png",
  logo: site.url + "/icon-512.png",
  priceRange: "₹",
  foundingDate: String(site.since),
  address: { "@type": "PostalAddress", streetAddress: `${site.address.line1}, ${site.address.line2}`, addressLocality: `${site.address.locality}, ${site.address.city}`, addressRegion: site.address.region, postalCode: site.address.postalCode, addressCountry: site.address.country },
  ...(site.geo ? { geo: { "@type": "GeoCoordinates", latitude: site.geo.lat, longitude: site.geo.lng } } : {}),
  areaServed: ["Worli", "Lower Parel", "Parel", "Prabhadevi", "Dadar", "Mumbai"].map((n) => ({ "@type": "Place", name: n })),
  knowsLanguage: ["mr", "hi", "en"],
  openingHoursSpecification: site.hours.week.filter((d) => d.open).map((d) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: d.day, opens: d.open, closes: d.close })),
  hasOfferCatalog: { "@type": "OfferCatalog", name: "Services", itemListElement: services.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.name, url: abs(svcUrl(s)) } })) },
};
const crumbs = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })) });
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

/* ---------------- page shell ---------------- */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  `style-src 'self' 'sha256-${sha(css)}'`,
  "img-src 'self' data:",
  "font-src 'self'",
  ["connect-src 'self'", ...endpointOrigins].join(" "),
  "frame-src https://www.google.com https://maps.google.com",
  ["form-action 'self' https://wa.me", ...endpointOrigins].join(" "),
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "require-trusted-types-for 'script'",
  "upgrade-insecure-requests",
].join("; ");

/* ---------------- output ---------------- */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const pages = []; // English paths of the sitemap pages; each one also exists in Marathi under /mr
const inr = new Intl.NumberFormat("en-IN"); // Western digits in both languages, as on most Marathi sites

// Feature assets (src/<name>.js|css): hashed files under assets/, linked only from the pages that use them.
const featureFiles = {};
const feature = (name, ext) => featureFiles[`${name}.${ext}`] ||= (() => {
  const raw = readFileSync(join(SRC, `${name}.${ext}`), "utf8");
  const body = ext === "css" ? minCss(raw) : raw;
  const rel = `assets/${name}.${sha(body, "hex").slice(0, 10)}.${ext}`;
  write(rel, body);
  return "/" + rel;
})();

const kw = (s) => [s.name, s.nameMr, s.keywords, site.categories[s.category].name, site.categories[s.category].nameMr].join(" ").toLowerCase();

/* ---------------- one language: shared fragments, components and pages ---------------- */
// buildLang("en") writes the English pages (/…), buildLang("mr") the Marathi ones (/mr/…).
// The body below is not indented, so the long HTML templates stay readable.
function buildLang(lang) {
LANG = lang;
if (isMr()) services.filter((s) => !servicesMr[s.slug]).forEach((s) => warnings.push(`No Marathi text for ${s.name} (src/data/services.mr.json): its /mr page shows the English`));
const NAME = T(site.name, site.nameMr);
const DESC = T(site.descriptor, site.descriptorMr);
const A = isMr() ? { ...site.address, ...site.addressMr } : site.address;
const branchesL = branches.map((b) => (isMr() ? { ...b, name: b.nameMr || b.name, line1: b.line1Mr || b.line1, locality: b.localityMr || b.locality, city: b.cityMr || b.city } : b));
const addrHtml = (sep = ",<br>") => `${esc(A.line1)}${sep}${esc(A.line2)}${sep}${esc(A.locality)}, ${esc(A.city)} ${esc(A.postalCode)}`;
const hoursSummary = hoursSummaryText();
const waGeneral = wa(T(`Hello ${site.name}, I need help with a service.`, `नमस्कार ${site.nameMr}, मला एका सेवेसाठी मदत हवी आहे.`));
// Same wording as the panel's WhatsApp button in src/galaxy.js
const waAbout = (s) => wa(T(`Hello ${site.name}, I need help with ${s.name}. Please tell me the documents and fee.`, `नमस्कार ${site.nameMr}, मला या सेवेसाठी मदत हवी आहे: ${s.nameMr}. कृपया लागणारी कागदपत्रे आणि शुल्क सांगा.`));
const callTxt = `${T("Call", "कॉल करा")} ${esc(site.phoneDisplay)}`;
const siteData = JSON.stringify({ name: NAME, phone: site.phoneDisplay, tel: site.phoneE164, whatsapp: site.whatsapp, hours: site.hours.week });
const HOME = T("Home", "मुख्यपृष्ठ");
// Breadcrumbs: [[text, English path], …]; the last one is the current page
const crumbsNav = (items) => `<nav class="crumbs" aria-label="${T("Breadcrumb", "तुम्ही येथे आहात")}"><ol>${items.map(([t, h], i) => (i === items.length - 1 ? `<li aria-current="page">${esc(t)}</li>` : `<li><a href="${P(h)}">${esc(t)}</a></li>`)).join("")}</ol></nav>`;
const crumbsLd = (items) => crumbs(items.map(([n, p]) => [n, P(p)]));

/* ---- shared fragments ---- */
const NAV = [["/", HOME, "home"], ["/services", T("Services", "सेवा")], ["/#how", T("How it works", "प्रक्रिया")], ["/about", T("About", "आमच्याविषयी")], ["/contact", T("Contact", "संपर्क")]];
const navLink = ([h, t, icon], path) => `<a href="${P(h)}"${h === path ? ' aria-current="page"' : ""}>${icon ? ic(icon) : ""}${t}</a>`;
// English | मराठी in the top strip: the same page in the other language. (404 is one shared page: it offers the Marathi home.)
const langSwitch = (path) => `<nav class="lang" aria-label="${T("Language", "भाषा")}">${Object.entries(LANGS).map(([k, l]) => (k === LANG
  ? `<span lang="${k}" aria-current="true">${l.name}</span>`
  : `<a href="${inLang(path === "/404" ? "/" : path, k)}" lang="${k}" hreflang="${l.html}">${l.name}</a>`)).join("")}</nav>`;
// Moving services bar, like the notice tickers on government sites: every service, right to left, without end.
// It sits in the sticky header, so it stays at the top of every page. src/app.js moves it (with a copy for a seamless
// loop); it stops on hover, can be dragged or swiped by hand, and has a Pause button that the device remembers.
// Without JS it is a strip you can scroll sideways. The moving links are hidden from screen readers and the Tab key
// (29 stops in the header of every page would be too many); "All services" in the bar and the menu reach the same pages.
// On the home page it waits until the globe has scrolled away (data-tkr-after), then slides in over the page.
const ticker = (home) => {
  const pause = '<svg class="ico" data-i="pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
  const play = '<svg class="ico" data-i="play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5.5v13L18.5 12z"/></svg>';
  return `<div class="tkr" data-tkr${home ? ' data-tkr-after="#explore"' : ""}>
<a class="tkr-tag" href="${P("/services")}"><i aria-hidden="true"></i>${T("All services", "सर्व सेवा")}</a>
<div class="tkr-view" aria-hidden="true"><ul class="tkr-list">${services.map((s) => `<li><a href="${svcUrl(s)}" tabindex="-1" data-c="${s.category}" draggable="false">${ic(CAT_ICON[s.category])}<b>${esc(sName(s))}</b><small lang="${other()}">${esc(sAlt(s))}</small></a></li>`).join("")}</ul></div>
<button class="tkr-play" type="button" data-tkr-play hidden aria-label="${T("Pause the moving services bar", "सरकणारी सेवा-पट्टी थांबवा")}">${pause}${play}</button>
</div>`;
};
const header = (path) => `
<a class="skip" href="#main">${T("Skip to content", "मुख्य मजकुराकडे जा")}</a>
<div class="topbar"><div class="wrap"><div class="topbar-l"><a href="${tel}">${ic("phone")}${esc(site.phoneDisplay)}</a><a href="${waGeneral}" ${ext}>${ic("chat")}WhatsApp</a></div><div class="topbar-r">${esc(hoursSummary)} · ${esc(A.locality)}${branchesL.length ? T(" & ", " व ") + branchesL.map((b) => esc(b.locality)).join(", ") : ""}</div>${langSwitch(path)}</div></div>
<header class="hdr"><div class="wrap">
<a class="brand" href="${P("/")}" aria-label="${esc(NAME)}, ${T("home", "मुख्यपृष्ठ")}">${logoImg({ w: 86, sizes: "(min-width: 1080px) 86px, (min-width: 720px) 77px, 62px", alt: "" })}<span class="brand-txt"><b>${esc(NAME)}</b><small>${esc(DESC)}</small></span></a>
<nav class="nav" aria-label="${T("Main", "मुख्य मेनू")}">${NAV.map((n) => navLink(n, path)).join("")}</nav>
<div class="tools">
<button class="iconbtn" id="textsize" type="button" aria-pressed="false" title="${T("Larger text", "मोठा मजकूर")}"><span aria-hidden="true">A+</span><span class="sr">${T("Larger text", "मोठा मजकूर")}</span></button>
<a class="btn btn-primary btn-sm hdr-call" href="${tel}">${ic("phone")}${esc(site.phoneDisplay)}</a>
<details class="menu"><summary class="iconbtn" aria-label="${T("Menu", "मेनू")}">${ic("menu")}</summary><div class="menu-pop">${NAV.map((n) => navLink(n, path)).join("")}<a href="${tel}">${ic("phone")}${callTxt}</a></div></details>
</div>
</div>
${ticker(path === "/")}
</header>`;

const disclaimer = `<div class="notice">${ic("info")}<p>${T(
  `<strong>${esc(site.name)} is a private facilitation centre, not a government office.</strong> We help you prepare and file applications. Government fees are charged as per the official rate, plus our service charge${site.centreId ? `. Centre ID: ${esc(site.centreId)}` : ""}.`,
  `<strong>${esc(site.nameMr)} हे खासगी सुविधा केंद्र आहे, सरकारी कार्यालय नाही.</strong> आम्ही तुम्हाला अर्ज तयार करण्यास व दाखल करण्यास मदत करतो. सरकारी शुल्क अधिकृत दराने आकारले जाते, त्याशिवाय आमचे सेवा शुल्क लागते${site.centreId ? `. केंद्र क्रमांक: ${esc(site.centreId)}` : ""}.`,
)}</p></div>`;

// Floating Call + WhatsApp buttons (the old site had these too). `waHref` lets a service page prefill its own message.
const waLbl = T("Chat on WhatsApp", "WhatsApp वर बोला");
const fab = (waHref) => `<nav class="fab" aria-label="${T("Quick contact", "त्वरित संपर्क")}">
<a class="fab-btn fab-call" href="${tel}" aria-label="${callTxt}"><span class="fab-ico">${ic("mobile")}</span><span class="fab-lbl" aria-hidden="true">${callTxt}</span></a>
<a class="fab-btn fab-wa" href="${waHref}" ${ext} aria-label="${waLbl}"><span class="fab-ico">${ic("whatsapp")}</span><span class="fab-lbl" aria-hidden="true">${waLbl}</span></a>
</nav>`;

const footer = (waHref = waGeneral) => `
<footer class="ftr"><div class="wrap">
<div class="ftr-grid">
<div><div class="ftr-logo">${logoImg({ w: 124 })}</div><h2>${esc(NAME)}</h2><address>${addrHtml()}</address>
<ul><li><a href="${tel}">${callTxt}</a></li><li><a href="${waGeneral}" ${ext}>WhatsApp ${esc(site.phoneDisplay)}</a></li>${site.email ? `<li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>` : ""}<li>${esc(hoursSummary)}</li></ul>${branchesL.map((b) => `<p class="mt-s"><strong>${esc(b.name)}</strong><br>${esc(b.line1)}, ${esc(b.locality)}, ${esc(b.city)} ${esc(b.postalCode)}</p>`).join("")}</div>
<div><h2>${T("Certificates", "प्रमाणपत्रे")}</h2><ul>${services.filter((s) => s.category === "cert").slice(0, 6).map((s) => `<li><a href="${svcUrl(s)}">${esc(sName(s))}</a></li>`).join("")}</ul></div>
<div><h2>${T("Licences &amp; legal", "परवाने व कायदेशीर")}</h2><ul>${services.filter((s) => ["biz", "legal"].includes(s.category) && s.popular).concat(services.filter((s) => s.slug === "udyam-registration-msme")).slice(0, 6).map((s) => `<li><a href="${svcUrl(s)}">${esc(sName(s))}</a></li>`).join("")}<li><a href="${P("/services")}">${T(`All ${services.length} services`, `सर्व ${services.length} सेवा`)}</a></li></ul></div>
<div><h2>${T("About", "आमच्याविषयी")}</h2><ul><li><a href="${P("/about")}">${T("About us", "आमच्याविषयी")}</a></li><li><a href="${P("/contact")}">${T("Contact &amp; directions", "संपर्क व पत्ता")}</a></li><li><a href="${P("/feedback")}">${T("Feedback &amp; reviews", "अभिप्राय व रिव्ह्यू")}</a></li><li><a href="${P("/privacy-policy")}">${T("Privacy policy", "गोपनीयता धोरण")}</a></li></ul></div>
</div>
<p class="note">© ${YEAR} ${esc(NAME)}. ${site.centreId
  ? T(`Aaple Sarkar Seva Kendra, Centre ID ${esc(site.centreId)}. A privately run centre in Worli, Mumbai, not a government office.`, `आपले सरकार सेवा केंद्र, केंद्र क्रमांक ${esc(site.centreId)}. वरळी, मुंबई येथील खासगीरीत्या चालवले जाणारे केंद्र, सरकारी कार्यालय नाही.`)
  : T("A private facilitation centre in Worli, Mumbai. Not a government office.", "वरळी, मुंबई येथील खासगी सुविधा केंद्र. सरकारी कार्यालय नाही.")} ${T("Government fees as per official rates; service charges apply.", "सरकारी शुल्क अधिकृत दरानुसार; सेवा शुल्क लागू.")}</p>
</div></footer>
${fab(waHref)}`;

function page({ path, title, description, body, schema = [], ogType = "website", head = "", waHref }) {
  const here = P(path), url = abs(here);
  if (title.length > 65) warnings.push(`Long title (${title.length}) on ${here}`);
  if (description.length > 165 || description.length < 70) warnings.push(`Description length ${description.length} on ${here}`);
  // Each page names its other-language twin, so Google shows Marathi searchers the /mr page
  const alternates = path === "/404" ? "" : "\n" + Object.entries(LANGS).map(([k, l]) => `<link rel="alternate" hreflang="${l.html}" href="${abs(inLang(path, k))}">`).join("\n") + `\n<link rel="alternate" hreflang="x-default" href="${abs(path)}">`;
  const html = `<!doctype html>
<html lang="${LANGS[LANG].html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">${alternates}
<meta name="theme-color" content="#12306b">${PAGES_URL ? '\n<meta name="robots" content="noindex">' : ""}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${PAGES_URL ? PAGES_URL + (here === "/" ? "/" : here) : url}">
<meta property="og:image" content="${PAGES_URL || site.url}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(NAME)}, ${esc(DESC)}. ${T("Call or WhatsApp", "कॉल किंवा WhatsApp:")} ${esc(site.phoneDisplay)}">
<meta property="og:locale" content="${LANGS[LANG].og}">
<meta property="og:locale:alternate" content="${LANGS[other()].og}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${head}
<style>${css}</style>
<script src="/${jsName}" defer></script>
${schema.map(ld).join("\n")}
</head>
<body>
${sprite}
${header(path)}
<main id="main">
${body}
</main>
${footer(waHref)}
<script type="application/json" id="site-data">${siteData.replace(/</g, "\\u003c")}</script>
</body>
</html>`;
  return rebase(html.replace(/\n\s+/g, "\n"));
}
// English path → its file: /about → about.html (English) or mr/about.html (Marathi); the Marathi home is mr.html (served at /mr)
const emit = (path, file, opts) => {
  write(isMr() ? (file === "index.html" ? "mr.html" : `mr/${file}`) : file, page({ path, ...opts }));
  if (!isMr()) pages.push(path);
};

/* ---- components ---- */
// One compact row per service (replaces the old tall cards). The small line is the name in the other language.
const row = (s) => `<li data-svc data-k="${esc(kw(s))}"><a class="svc-row" href="${svcUrl(s)}" data-c="${s.category}">
<span class="svc-ico">${ic(CAT_ICON[s.category])}</span>
<span class="svc-txt"><b>${esc(sName(s))}</b><small lang="${other()}">${esc(sAlt(s))}</small></span>
<span class="svc-docs">${s.documents.length} ${T("docs", "कागदपत्रे")}</span>${ic("arrow")}</a></li>`;

// "Service desk": category tabs + a short list for the chosen tab. Without JS every list shows, stacked.
const desk = ({ search = false, level = 3 } = {}) => {
  const groups = [
    { key: "popular", name: "Popular", nameMr: "लोकप्रिय", icon: "star", items: services.filter((s) => s.popular) },
    ...Object.entries(site.categories).map(([k, c]) => ({ key: k, name: c.name, nameMr: c.nameMr, icon: CAT_ICON[k], items: services.filter((s) => s.category === k) })),
  ].map((g) => ({ ...g, t: T(g.name, g.nameMr), alt: T(g.nameMr, g.name) }));
  const h = `h${level}`;
  return `
<div class="desk${search ? " desk-search" : ""}" data-desk>
${search ? `<div class="search desk-q"><label class="sr" for="desk-q">${T("Search all services", "सर्व सेवा शोधा")}</label>${ic("search")}<input id="desk-q" data-q type="search" placeholder="${T("Search, e.g. caste, income, rent…", "शोधा, उदा. जात, उत्पन्न, भाडेकरार…")}" autocomplete="off" enterkeyhint="search"></div>
<p class="count" data-count aria-live="polite">${T(`All ${services.length} services`, `सर्व ${services.length} सेवा`)}</p>` : ""}
<div class="desk-body">
<div class="desk-tabs" role="tablist" aria-label="${T("Service categories", "सेवांचे प्रकार")}" data-js hidden>${groups.map((g, i) => `<button class="desk-tab" type="button" role="tab" id="tab-${g.key}" aria-controls="panel-${g.key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-c="${g.key}"><span class="desk-tab-ico">${ic(g.icon)}</span><span class="desk-tab-txt"><b>${esc(g.t)}</b><small lang="${other()}">${esc(g.alt)}</small></span><span class="desk-count">${g.items.length}</span></button>`).join("")}</div>
<div class="desk-panels">
${groups.map((g) => `<section class="desk-panel" id="panel-${g.key}" data-panel="${g.key}">
<${h} class="desk-h">${esc(g.t)} <span lang="${other()}">${esc(g.alt)}</span><span class="desk-h-n">${T(`${g.items.length} services`, `${g.items.length} सेवा`)}</span></${h}>
<ul class="desk-list">${g.items.map(row).join("")}</ul></section>`).join("")}
<div class="empty" data-empty><p><strong>${T("No service matched your search.", "तुमच्या शोधाशी जुळणारी सेवा सापडली नाही.")}</strong></p><p>${T("We handle many more government services. Tell us what you need.", "आम्ही इतरही अनेक सरकारी सेवा देतो. तुम्हाला काय हवे ते आम्हाला सांगा.")}</p><a class="btn btn-wa" href="${waGeneral}" ${ext}>${ic("chat")}${T("Ask on WhatsApp", "WhatsApp वर विचारा")}</a></div>
</div>
</div>
<p class="desk-foot">${T("Can't find your service?", "तुमची सेवा सापडली नाही?")} <a href="${waGeneral}" ${ext}>${T("Ask us on WhatsApp", "WhatsApp वर विचारा")}</a>${search ? "" : ` · <a href="${P("/services")}">${T(`Browse all ${services.length} services`, `सर्व ${services.length} सेवा पाहा`)}</a>`}</p>
</div>`;
};

const hoursTable = () => `<table class="hours"><caption class="sr">${T("Opening hours", "कामकाजाच्या वेळा")}</caption><tbody>${site.hours.week.map((d) => `<tr data-day="${d.day}"><th scope="row">${dayName(d.day)}</th><td>${d.open ? `${nice(d.open)} – ${nice(d.close)}` : T("Closed", "बंद")}</td></tr>`).join("")}</tbody></table>${site.hours.confirmed ? "" : `<p class="note">${T("Hours are being confirmed. Please call before visiting.", "वेळा अजून निश्चित होत आहेत. येण्यापूर्वी कृपया फोन करा.")}</p>`}`;

const branchHtml = () => branchesL.map((b) => `<p class="branch"><strong>${esc(b.name)}</strong>${esc(b.line1)}, ${esc(b.locality)}, ${esc(b.city)} ${esc(b.postalCode)}</p>`).join("");
const statusPill = () => `<p class="status" data-status><i aria-hidden="true"></i><span>${esc(hoursSummary)}</span></p>`;

const mapBox = () => `<div class="map"><div class="map-bg" aria-hidden="true"></div><div class="map-pin">${ic("pin")}<p><strong>${esc(A.locality)}, ${esc(A.city)} ${esc(A.postalCode)}</strong><br><span class="note">${esc(T("Near Kasturba Gandhi Nagar", site.addressMr.landmark))}</span></p><div class="btn-row"><a class="btn btn-primary btn-sm" href="${directions}" ${ext}>${ic("pin")}${T("Get directions", "मार्ग पाहा")}</a><button class="btn btn-ghost btn-sm" type="button" data-map="${esc(mapEmbed + T("", "&hl=mr"))}">${T("Show map here", "नकाशा इथे दाखवा")}</button></div></div></div>`;

const steps = [
  [T("Tell us what you need", "तुम्हाला काय हवे ते सांगा"), T("Call, WhatsApp or walk in. We tell you which documents you need and what it will cost.", "फोन करा, WhatsApp करा किंवा थेट केंद्रावर या. कोणती कागदपत्रे लागतील आणि खर्च किती येईल हे आम्ही सांगतो.")],
  [T("Bring your documents", "कागदपत्रे घेऊन या"), T("We check every document before filing. Most rejections come from a missing or wrong paper.", "अर्ज दाखल करण्यापूर्वी आम्ही प्रत्येक कागद तपासतो. बहुतेक अर्ज एखादा कागद कमी किंवा चुकीचा असल्यामुळेच नाकारले जातात.")],
  [T("We file and follow up", "आम्ही अर्ज दाखल करून पाठपुरावा करतो"), T("We submit the application, track it and update you on WhatsApp.", "आम्ही अर्ज सादर करतो, त्याची स्थिती पाहत राहतो आणि तुम्हाला WhatsApp वर कळवतो.")],
  [T("Collect your certificate", "प्रमाणपत्र घेऊन जा"), T("We let you know when it is ready to collect or download.", "प्रमाणपत्र घेण्यासाठी किंवा डाउनलोड करण्यासाठी तयार झाले की आम्ही तुम्हाला कळवतो.")],
];
const stepsHtml = `<ol class="steps">${steps.map(([h, p]) => `<li class="reveal"><h3>${h}</h3><p>${p}</p></li>`).join("")}</ol>`;

// Enquiry / service request form (Contact page and every service page). src/app.js checks the required fields
// (name, contact number, service). With a backend (`endpoint`) it posts the request there: it is saved to the
// owner's Google Sheet and sent to his WhatsApp, and the visitor stays on the page and needs no WhatsApp.
// Without one, it opens WhatsApp (or the SMS app on phones) with the request written; the visitor taps Send.
// The contact number is in the request either way, so the centre can call back on the right number.
// Each service option's value is its English name in both languages, so the owner's sheet stays consistent.
const req = '<span class="req" aria-hidden="true">*</span>';
const formIntro = endpoint
  ? T("Send us your name, contact number and the service you need. Press Submit and your request comes straight to us. You do not need WhatsApp. We will call you back.", "तुमचे नाव, संपर्क क्रमांक आणि हवी असलेली सेवा आम्हाला पाठवा. ‘विनंती पाठवा’ दाबताच तुमची विनंती थेट आमच्याकडे येते. त्यासाठी WhatsApp ची गरज नाही. आम्ही तुम्हाला परत फोन करू.")
  : T("Send us your name, contact number and the service you need. It opens WhatsApp with your request already written. Just tap Send and we will call you back.", "तुमचे नाव, संपर्क क्रमांक आणि हवी असलेली सेवा आम्हाला पाठवा. WhatsApp उघडेल आणि त्यात तुमची विनंती आधीच लिहिलेली असेल. फक्त Send दाबा, आम्ही तुम्हाला परत फोन करू.");
const formButtons = endpoint
  ? `<button class="btn btn-primary" type="submit" data-submit>${ic("arrow")}<span data-submit-t>${T("Submit request", "विनंती पाठवा")}</span></button>`
  : `<button class="btn btn-wa" type="submit">${ic("chat")}${T("Send on WhatsApp", "WhatsApp वर पाठवा")}</button><button class="btn btn-ghost btn-sms" type="button" data-sms data-js hidden>${ic("chat")}${T("No WhatsApp? Send as SMS", "WhatsApp नाही? SMS ने पाठवा")}</button>`;
const formNote = endpoint
  ? T(`Your request is sent to our team only. Prefer to talk? Call <a href="${tel}">${esc(site.phoneDisplay)}</a>.`, `तुमची विनंती फक्त आमच्या टीमकडे जाते. बोलायचे आहे? <a href="${tel}">${esc(site.phoneDisplay)}</a> वर फोन करा.`)
  : T(`Your details go straight to our WhatsApp. This website does not store them. Or call <a href="${tel}">${esc(site.phoneDisplay)}</a>.`, `तुमची माहिती थेट आमच्या WhatsApp वर येते. ही वेबसाइट ती साठवत नाही. किंवा <a href="${tel}">${esc(site.phoneDisplay)}</a> वर फोन करा.`);
// Shown by app.js after a successful send, and when sending fails (with WhatsApp and Call as a way out).
const formAfter = !endpoint ? "" : `
<div class="sent" data-sent hidden tabindex="-1"><h3>${ic("check")}${T("Request sent", "विनंती पाठवली")}</h3><p data-sent-t></p><button class="btn btn-ghost btn-sm" type="button" data-again>${T("Send another request", "आणखी एक विनंती पाठवा")}</button></div>`;
const enquiryForm = (preset = "") => `
<form class="form" data-enquiry ${endpoint ? `data-endpoint action="${esc(endpoint)}" method="post"` : `action="https://wa.me/${site.whatsapp}" method="get" target="_blank"`} novalidate>
<p class="note mb-0">${T(`Fields marked ${req.replace(' aria-hidden="true"', "")} are required.`, `${req.replace(' aria-hidden="true"', "")} खूण असलेली माहिती भरणे आवश्यक आहे.`)}</p>
<div class="two">
<div class="field"><label for="f-name">${T("Your name", "तुमचे नाव")} ${req}</label><input id="f-name" name="name" autocomplete="name" required aria-describedby="e-name"><span class="err" id="e-name" aria-live="polite"></span></div>
<div class="field"><label for="f-phone">${T("Contact number", "संपर्क क्रमांक")} ${req}</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" required aria-describedby="e-phone h-phone" placeholder="${T("10-digit mobile number", "10 अंकी मोबाइल क्रमांक")}"><small id="h-phone">${T("We call you back on this number. It does not have to be your WhatsApp number.", "आम्ही या क्रमांकावर तुम्हाला परत फोन करू. हा तुमचा WhatsApp क्रमांकच असायला हवा असे नाही.")}</small><span class="err" id="e-phone" aria-live="polite"></span></div>
</div>
<div class="field"><label for="f-service">${T("Service needed", "हवी असलेली सेवा")} ${req}</label><select id="f-service" name="service" required aria-describedby="e-service"><option value="">${T("Choose a service", "सेवा निवडा")}</option>${services.map((s) => `<option value="${esc(s.name)}"${s.name === preset ? " selected" : ""}>${esc(sName(s))}</option>`).join("")}<option value="Something else">${T("Something else", "इतर सेवा")}</option></select><span class="err" id="e-service" aria-live="polite"></span></div>
<div class="field"><label for="f-text">${T("Message", "संदेश")} <span class="note">${T("(optional)", "(ऐच्छिक)")}</span></label><textarea id="f-text" name="text" placeholder="${T("For example: I need it for college admission.", "उदा. कॉलेज प्रवेशासाठी हवे आहे.")}"></textarea></div>
${endpoint ? `<div class="hp" aria-hidden="true"><label for="f-web">${T("Leave this empty", "हे रिकामे ठेवा")}</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>` : ""}
<div class="btn-row">${formButtons}</div>
<p class="note" data-form-msg aria-live="polite">${formNote}</p>
${endpoint ? `<div class="btn-row" data-fallback hidden><a class="btn btn-wa btn-sm" data-fallback-wa href="${waGeneral}" ${ext}>${ic("chat")}${T("Send on WhatsApp instead", "त्याऐवजी WhatsApp वर पाठवा")}</a><a class="btn btn-ghost btn-sm" href="${tel}">${ic("phone")}${callTxt}</a></div>` : ""}
</form>${formAfter}`;

const faqs = [
  [T("Are you a government office?", "तुम्ही सरकारी कार्यालय आहात का?"), T(`No. ${site.name} is a private facilitation centre in Worli. We help you prepare documents and file applications on the official government portals. The certificate itself is issued by the government department.`, `नाही. ${site.nameMr} हे वरळीतील खासगी सुविधा केंद्र आहे. आम्ही कागदपत्रे तयार करण्यास आणि अधिकृत सरकारी पोर्टलवर अर्ज दाखल करण्यास मदत करतो. प्रमाणपत्र मात्र संबंधित सरकारी विभागच देतो.`)],
  [T("How much does it cost?", "खर्च किती येतो?"), T("You pay the official government fee plus our service charge. The total depends on the service, so ask us on WhatsApp or at the counter and we will tell you before we start.", "तुम्ही अधिकृत सरकारी शुल्क आणि आमचे सेवा शुल्क भरता. एकूण खर्च सेवेनुसार बदलतो, म्हणून WhatsApp वर किंवा काउंटरवर विचारा. काम सुरू करण्यापूर्वीच आम्ही तुम्हाला सांगतो.")],
  [T("How long does a certificate take?", "प्रमाणपत्र मिळायला किती वेळ लागतो?"), T("It depends on the certificate and on the government office. Some services, like a notary or a digital life certificate, are done the same day. Certificates such as caste or income usually take a few weeks. We tell you the expected time for your case.", "हे प्रमाणपत्रावर आणि सरकारी कार्यालयावर अवलंबून असते. नोटरी किंवा डिजिटल हयात प्रमाणपत्रासारख्या काही सेवा त्याच दिवशी होतात. जात किंवा उत्पन्न प्रमाणपत्रासारख्या प्रमाणपत्रांना साधारण काही आठवडे लागतात. तुमच्या कामाला किती वेळ लागेल हे आम्ही तुम्हाला सांगतो.")],
  [T("Do I need to visit the centre?", "मला केंद्रावर यावे लागेल का?"), T("For most services, yes, at least once, because original documents need to be checked and some services need a fingerprint or photo. You can share the documents on WhatsApp first so we can check that nothing is missing.", "बहुतेक सेवांसाठी हो, किमान एकदा. कारण मूळ कागदपत्रे तपासावी लागतात आणि काही सेवांसाठी बोटांचे ठसे किंवा फोटो लागतो. काही राहून गेले नाही ना हे तपासण्यासाठी तुम्ही आधी कागदपत्रे WhatsApp वर पाठवू शकता.")],
  [T("Which languages do you speak?", "तुम्ही कोणत्या भाषांमध्ये बोलता?"), T("Marathi, Hindi and English.", "मराठी, हिंदी आणि इंग्रजी.")],
  [T("Is my information safe?", "माझी माहिती सुरक्षित आहे का?"), T(`We use your documents only for your application. ${endpoint ? "Details you send through our request form go only to our team, to call you back." : "This website does not collect or store personal data."} See our privacy policy for details.`, `तुमची कागदपत्रे आम्ही फक्त तुमच्या अर्जासाठीच वापरतो. ${endpoint ? "विनंती फॉर्ममधून पाठवलेली माहिती फक्त तुम्हाला परत फोन करण्यासाठी आमच्या टीमकडे जाते." : "ही वेबसाइट कोणतीही वैयक्तिक माहिती गोळा करत नाही किंवा साठवत नाही."} अधिक माहितीसाठी आमचे गोपनीयता धोरण पाहा.`)],
];
const faqHtml = `<div class="faq">${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>`;
const faqSchema = { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: LANGS[LANG].html, mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };

// Trust numbers band (home + about). The final figure is in the HTML (search engines, no JS, reduced motion);
// app.js rolls the digits up like an odometer and fills the ring round each icon whenever the band scrolls into view.
const statsBand = () => {
  const items = site.stats?.items || [];
  if (!items.length) return "";
  return `
<section class="stats" aria-labelledby="stats-h"><div class="wrap">
<div class="stats-head"><h2 id="stats-h">${T("Trusted by thousands of applicants in Mumbai", "मुंबईतील हजारो अर्जदारांचा विश्वास")}</h2><p lang="${other()}">${T("मुंबईतील हजारो अर्जदारांचा विश्वास", "Trusted by thousands of applicants in Mumbai")}</p></div>
<ul class="stats-grid">${items.map((it) => {
    const n = it.value === "years" ? years : Number(it.value), plus = it.value === "years" ? "" : "+";
    return `<li class="stat"><span class="stat-ico"><svg class="stat-ring" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28"/></svg>${ic(it.icon)}</span><b class="stat-n" data-stat="${n}" data-suffix="${plus}">${inr.format(n)}${plus}</b><span class="stat-l">${esc(T(it.label, it.labelMr))}</span><small lang="${other()}">${esc(T(it.labelMr, it.label))}</small></li>`;
  }).join("")}</ul>
${site.stats.asOf ? `<p class="stats-note">${T(`From our centre's records, ${esc(site.stats.asOf)}.`, `आमच्या केंद्राच्या नोंदींनुसार, ${esc(monthsMr(site.stats.asOf))}.`)}</p>` : ""}
</div></section>`;
};

// 3D service galaxy (the top of the home page). Without JS it is a grid of the same links; src/galaxy.js turns it into a
// dotted tricolour planet that keeps turning, with the services orbiting it.
const galaxyHead = () => `<link rel="stylesheet" href="${feature("galaxy", "css")}"><script src="${feature("galaxy", "js")}" defer></script>`;
const galaxy = () => {
  const cats = Object.entries(site.categories);
  const mark = logoMeta ? `<img src="${hashedImg("logo", "mark-144")}" srcset="${hashedImg("logo", "mark-96")} 66w, ${hashedImg("logo", "mark-144")} 99w" sizes="(min-width: 960px) 40px, 30px" width="66" height="96" alt="" decoding="async">` : `<b>TE</b>`; // above the fold: not lazy
  const data = { cats: Object.fromEntries(cats.map(([k, c]) => [k, T(c.name, c.nameMr)])), items: services.map((s) => ({ c: s.category, s: sText(s, "summary"), d: sText(s, "documents").slice(0, 4), x: s.documents.length })) };
  const x = '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const spin = '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>';
  const pause = '<svg class="ico" data-i="pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
  const play = '<svg class="ico" data-i="play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5.5v13L18.5 12z"/></svg>';
  return `
<section class="gx" id="explore" aria-labelledby="gx-h">
<div class="wrap">
<div class="gx-head"><p class="gx-kicker">${esc(DESC.split(",")[0])}, ${esc(A.city)}</p><h2 class="sr" id="gx-h">${T(`Explore all ${services.length} services`, `सर्व ${services.length} सेवा पाहा`)}</h2></div>
<div class="gx-stage" data-galaxy>
<div class="gx-core" aria-hidden="true">${mark}</div>
<ul class="gx-list">${services.map((s, i) => `<li class="gx-item" data-c="${s.category}"><a class="gx-card" href="${svcUrl(s)}" data-i="${i}"><span class="gx-ico">${ic(CAT_ICON[s.category])}</span><span class="gx-txt"><b>${esc(sName(s))}</b><small lang="${other()}">${esc(sAlt(s))}</small></span></a></li>`).join("")}</ul>
<div class="gx-panel" role="dialog" aria-modal="true" aria-labelledby="gx-p-h" tabindex="-1" hidden>
<button class="gx-x" type="button" aria-label="${T("Close", "बंद करा")}">${x}</button>
<p class="gx-p-cat" data-p="cat"></p>
<h3 id="gx-p-h" data-p="name"></h3>
<p class="gx-p-mr" lang="${other()}" data-p="mr"></p>
<p class="gx-p-sum" data-p="sum"></p>
<p class="gx-p-dh">${T("Documents you need", "लागणारी कागदपत्रे")}</p>
<ul class="gx-p-docs" data-p="docs"></ul>
<p class="gx-p-more" data-p="more"></p>
<div class="btn-row"><a class="btn btn-wa" data-p="wa" href="${waGeneral}" ${ext}>${ic("chat")}${T("WhatsApp us about this", "याबद्दल WhatsApp करा")}</a><a class="btn btn-ghost" data-p="link" href="${P("/services")}">${T("See full checklist", "संपूर्ण यादी पाहा")}${ic("arrow")}</a></div>
</div>
</div>
<div class="gx-ctl gx-js"><p class="gx-hint">${spin}<span data-hint>${T("Drag to spin · click a service", "फिरवण्यासाठी ओढा · सेवेवर क्लिक करा")}</span></p><button class="gx-play" type="button" data-play aria-label="${T("Pause the spinning globe", "फिरणारा गोल थांबवा")}">${pause}${play}<span data-play-t>${T("Pause", "थांबवा")}</span></button></div>
<p class="gx-foot">${T("Can't find yours?", "तुमची सेवा सापडली नाही?")} <a href="${waGeneral}" ${ext}>${T("Ask us on WhatsApp", "WhatsApp वर विचारा")}</a> · <a href="${P("/services")}">${T(`See all ${services.length} as a list`, `सर्व ${services.length} सेवा यादीत पाहा`)}</a></p>
</div>
<script type="application/json" id="galaxy-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</section>`;
};

/* ---- pages ---- */
// Home
const QUICK = isMr()
  ? [["जात", "जात"], ["उत्पन्न", "उत्पन्न"], ["अधिवास", "अधिवास"], ["पॅन कार्ड", "पॅन"], ["भाडेकरार", "लायसन्स करार"], ["नाव बदल", "नाव बदल"]]
  : [["Caste", "caste"], ["Income", "income"], ["Domicile", "domicile"], ["PAN card", "pan"], ["Rent agreement", "leave license"], ["Name change", "gazette"]];
emit("/", "index.html", {
  title: T(`Aaple Sarkar Seva Kendra in Worli | ${site.name}`, `वरळीतील आपले सरकार सेवा केंद्र | ${site.nameMr}`),
  description: T(`Caste, income, domicile, PAN, passport, Gumasta and 20+ government services in Worli, Mumbai. Documents checked, filed and followed up. Call ${site.phoneDisplay}.`, `वरळी, मुंबईत जात, उत्पन्न, अधिवास, पॅन, पासपोर्ट, गुमास्ता यांसह 20+ सरकारी सेवा. कागदपत्रांची तपासणी, अर्ज आणि पाठपुरावा. कॉल: ${site.phoneDisplay}.`),
  schema: [business, faqSchema],
  head: galaxyHead(),
  body: `
${galaxy()}
<section class="hero"><div class="wrap hero-grid">
<div>
<p class="eyebrow">${ic("pin")}${esc(DESC)}, ${esc(A.city)}</p>
<h1>${T(`Government certificates and documents, <span class="hl">handled properly.</span>`, `सरकारी प्रमाणपत्रे आणि कागदपत्रांचे काम, <span class="hl">अचूक आणि व्यवस्थित.</span>`)}</h1>
<p class="lede">${T(`Caste, income, domicile, PAN, passport, Gumasta, rent agreements and ${services.length - 7} more services. We check your documents before filing, submit the application, and follow it up until it is issued.`, `जात, उत्पन्न, अधिवास, पॅन, पासपोर्ट, गुमास्ता, भाडेकरार आणि आणखी ${services.length - 7} सेवा. अर्ज दाखल करण्यापूर्वी आम्ही तुमची कागदपत्रे तपासतो, अर्ज सादर करतो आणि प्रमाणपत्र मिळेपर्यंत पाठपुरावा करतो.`)}</p>
<div class="btn-row"><a class="btn btn-wa" href="${waGeneral}" ${ext}>${ic("chat")}${T("WhatsApp us", "WhatsApp करा")}</a><a class="btn btn-ghost" href="${tel}">${ic("phone")}${callTxt}</a></div>
<ul class="trust"><li>${ic("check")}${T(`Serving Worli since ${site.since}`, `${site.since} पासून वरळीत सेवा`)}</li><li>${ic("check")}${T("Documents checked before filing", "दाखल करण्यापूर्वी कागदपत्रांची तपासणी")}</li><li>${ic("check")}${T("Help in Marathi, Hindi and English", "मराठी, हिंदी आणि इंग्रजीत मदत")}</li></ul>
<div class="mt-s">${statusPill()}</div>
</div>
<div class="finder">
<h2>${T("What do you need?", "तुम्हाला काय हवे आहे?")}</h2>
<div class="search"><label class="sr" for="finder-q">${T("Search all services", "सर्व सेवा शोधा")}</label>${ic("search")}<input id="finder-q" type="search" placeholder="${T("Type a service, e.g. caste", "सेवेचे नाव लिहा, उदा. जात")}" autocomplete="off" enterkeyhint="go" aria-controls="finder-results"></div>
<div class="quick" aria-label="${T("Popular searches", "लोकप्रिय शोध")}">${QUICK.map(([t, q]) => `<a href="${P(`/services?q=${encodeURIComponent(q)}`)}" data-fill="${esc(q)}">${t}</a>`).join("")}</div>
<ul class="results" id="finder-results" aria-label="${T("Matching services", "जुळणाऱ्या सेवा")}">${services.map((s) => `<li data-k="${esc(kw(s))}" data-pop="${s.popular ? 1 : 0}"${s.popular ? "" : " hidden"}><a href="${svcUrl(s)}"><span>${esc(sName(s))}</span><small>${T(`${s.documents.length} documents`, `${s.documents.length} कागदपत्रे`)}</small></a></li>`).join("")}</ul>
<p class="finder-foot" id="finder-none" hidden>${T("No match.", "काही जुळले नाही.")} <a href="${waGeneral}" ${ext}>${T("Ask us on WhatsApp", "WhatsApp वर विचारा")}</a>${T(", we handle many more services.", ", आम्ही आणखी अनेक सेवा देतो.")}</p>
<p class="finder-foot"><a href="${P("/services")}">${T(`See all ${services.length} services`, `सर्व ${services.length} सेवा पाहा`)}</a></p>
</div>
</div></section>
${statsBand()}
<section class="sec" id="services" aria-labelledby="services-h"><div class="wrap">
<div class="sec-head"><div><p class="kicker">${T("Services", "सेवा")}</p><h2 id="services-h">${T("Everything we help with", "आम्ही कशाकशात मदत करतो")}</h2></div><p>${T("Pick a category, then open a service to see its document checklist.", "प्रकार निवडा, मग सेवा उघडून तिच्या कागदपत्रांची यादी पाहा.")}</p></div>
${desk({ search: false, level: 3 })}
</div></section>

<section class="sec sec-alt" id="how" aria-labelledby="how-h"><div class="wrap">
<div class="sec-head"><div><p class="kicker">${T("How it works", "प्रक्रिया")}</p><h2 id="how-h">${T("Four steps, one visit for most services", "चार पायऱ्या; बहुतेक सेवांसाठी एकच फेरी")}</h2></div></div>
${stepsHtml}
</div></section>

<section class="sec" aria-labelledby="why-h"><div class="wrap">
<div class="sec-head"><div><p class="kicker">${T("Why people come to us", "लोक आमच्याकडे का येतात")}</p><h2 id="why-h">${T("Less running around, fewer rejections", "कमी धावपळ, कमी नकार")}</h2></div></div>
<div class="feats">
<div class="feat reveal"><span class="card-ico">${ic("list")}</span><div><h3>${T("Documents checked first", "आधी कागदपत्रांची तपासणी")}</h3><p>${T("We go through every paper before filing, so your application is not sent back for a missing document.", "अर्ज दाखल करण्यापूर्वी आम्ही प्रत्येक कागद तपासतो, त्यामुळे एखादा कागद कमी असल्याने तुमचा अर्ज परत येत नाही.")}</p></div></div>
<div class="feat reveal"><span class="card-ico">${ic("bell")}</span><div><h3>${T("Updates on WhatsApp", "WhatsApp वर अपडेट")}</h3><p>${T("No need to keep calling or visiting. We message you when there is progress or when we need something.", "सारखे फोन करण्याची किंवा चकरा मारण्याची गरज नाही. काम पुढे सरकले किंवा आम्हाला काही हवे असले की आम्ही तुम्हाला मेसेज करतो.")}</p></div></div>
<div class="feat reveal"><span class="card-ico">${ic("lang")}</span><div><h3>${T("Help in your language", "तुमच्या भाषेत मदत")}</h3><p>${T("We explain forms and requirements in Marathi, Hindi or English, whichever you prefer.", "अर्ज आणि आवश्यक गोष्टी आम्ही मराठी, हिंदी किंवा इंग्रजीत, तुम्हाला सोयीच्या भाषेत समजावून सांगतो.")}</p></div></div>
<div class="feat reveal"><span class="card-ico">${ic("shield")}</span><div><h3>${T("Clear about cost", "खर्चाबाबत स्पष्टता")}</h3><p>${T("You know the government fee and our service charge before we start. No surprises later.", "काम सुरू करण्यापूर्वीच तुम्हाला सरकारी शुल्क आणि आमचे सेवा शुल्क कळते. नंतर कोणताही अनपेक्षित खर्च नाही.")}</p></div></div>
</div>
</div></section>

<section class="sec sec-alt" id="visit" aria-labelledby="visit-h"><div class="wrap">
<div class="sec-head"><div><p class="kicker">${T("Visit us", "भेट द्या")}</p><h2 id="visit-h">${T("Walk in at Worli", "वरळीतील केंद्रावर थेट या")}</h2></div>${statusPill()}</div>
<div class="visit">
<div class="panel"><h3>${ic("pin")}${T("Address", "पत्ता")}</h3><address>${addrHtml()}</address>
${branchHtml()}
<h3>${ic("clock")}${T("Opening hours", "कामकाजाच्या वेळा")}</h3>${hoursTable()}
<div class="btn-row mt-s"><a class="btn btn-primary btn-sm" href="${tel}">${ic("phone")}${T("Call", "कॉल करा")}</a><a class="btn btn-wa btn-sm" href="${waGeneral}" ${ext}>${ic("chat")}WhatsApp</a></div></div>
${mapBox()}
</div>
</div></section>

<section class="sec" id="faq" aria-labelledby="faq-h"><div class="wrap">
<div class="sec-head"><div><p class="kicker">${T("Questions", "प्रश्न")}</p><h2 id="faq-h">${T("Before you visit", "येण्यापूर्वी")}</h2></div></div>
${faqHtml}
<div class="mt">${disclaimer}</div>
</div></section>`,
});

// Services directory
emit("/services", "services.html", {
  title: T("All Services: Certificates, Licences & Legal | Tuljabhavani", "सर्व सेवा: प्रमाणपत्रे, परवाने व कायदेशीर | तुळजाभवानी"),
  description: T(`All ${services.length} services at our Worli centre: caste, income, domicile and EWS certificates, Gumasta, Udyam, PAN, passport, notary and rent agreements.`, `आमच्या वरळी केंद्रातील सर्व ${services.length} सेवा: जात, उत्पन्न, अधिवास, EWS प्रमाणपत्रे, गुमास्ता, उद्यम, पॅन, पासपोर्ट, नोटरी आणि भाडेकरार.`),
  schema: [crumbsLd([[HOME, "/"], [T("Services", "सेवा"), "/services"]]), { "@context": "https://schema.org", "@type": "ItemList", itemListElement: services.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: abs(svcUrl(s)), name: sName(s) })) }],
  body: `
<section class="phead"><div class="wrap">
${crumbsNav([[HOME, "/"], [T("Services", "सेवा")]])}
<h1>${T("All services", "सर्व सेवा")}</h1>
<p class="lede">${T("Search, or pick a category, then open a service to see its document checklist.", "शोधा किंवा प्रकार निवडा, मग सेवा उघडून तिच्या कागदपत्रांची यादी पाहा.")}</p>
</div></section>
<section class="sec pt-xs"><div class="wrap">${desk({ search: true, level: 2 })}</div></section>`,
});

// "All services" board on every service page: a list that scrolls upward without end, like the
// notice boards on government sites (src/app.js moves it; without JS it is a plain scrolling list).
// It is in the page twice: beside the title on desktop ("top") and after the page on phones ("end").
// CSS shows one of the two, so a screen reader or keyboard only ever meets one.
const board = (cur, where) => {
  const pause = '<svg class="ico" data-i="pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
  const play = '<svg class="ico" data-i="play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5.5v13L18.5 12z"/></svg>';
  return `<section class="tick tick-${where}" data-tick aria-labelledby="tick-h-${where}">
<div class="tick-head"><h2 id="tick-h-${where}">${ic("list")}${T(`All ${services.length} services`, `सर्व ${services.length} सेवा`)}</h2><button class="tick-play" type="button" data-tick-play hidden>${pause}${play}<span data-tick-t>${T("Pause", "थांबवा")}</span><span class="sr">${T(" the scrolling list", " (सरकणारी यादी)")}</span></button></div>
<div class="tick-view"><ul class="tick-list">${services.map((r) => `<li><a href="${svcUrl(r)}"${r.slug === cur.slug ? ' aria-current="page"' : ""}>${ic(CAT_ICON[r.category] || "doc")}<span class="tick-t">${esc(sName(r))}<small lang="${other()}">${esc(sAlt(r))}</small></span>${r.slug === cur.slug ? `<span class="tick-here" aria-hidden="true">${T("This page", "हे पान")}</span>` : ""}</a></li>`).join("")}</ul></div>
<a class="tick-all" href="${P("/services")}">${T("See all services as a list", "सर्व सेवा यादीत पाहा")}${ic("arrow")}</a>
</section>`;
};

// Service pages
for (const s of services) {
  const cat = site.categories[s.category];
  const name = sName(s), short = name.replace(/\s*\(.*\)/, ""), summary = sText(s, "summary"), documents = sText(s, "documents");
  const waSvc = waAbout(s);
  let title, description;
  if (isMr()) {
    title = `${name}: कागदपत्रे व मदत, वरळी | तुळजाभवानी`;
    if (title.length > 65) title = `${short}, वरळी, मुंबई | तुळजाभवानी`;
    if (title.length > 65) title = `${short} | तुळजाभवानी`;
    description = `${summary} वरळी केंद्रात कागदपत्रांची यादी व मदत. कॉल/WhatsApp: ${site.phoneDisplay}.`;
    if (description.length > 160) description = `${summary} कॉल/WhatsApp: ${site.phoneDisplay}.`;
  } else {
    title = `${s.name} in Worli, Mumbai – Documents & Help | Tuljabhavani`;
    if (title.length > 65) title = `${short} in Mumbai – Documents & Help | Tuljabhavani`;
    if (title.length > 65) title = `${short} in Mumbai | Tuljabhavani`;
    description = `${s.summary} Document checklist and help at our Worli centre. Call or WhatsApp ${site.phoneDisplay}.`;
    if (description.length > 160) description = `${s.summary} Checklist and help in Worli. Call ${site.phoneDisplay}.`;
  }
  // Sections: the Marathi lines up with the English entry for entry; the English decides which closing paragraphs to drop
  const secMr = (isMr() && servicesMr[s.slug]?.sections) || [];
  const sections = s.sections.map((sec, i) => {
    const m = secMr[i] || sec;
    const heading = secMr[i] ? m.heading : sec.heading.replace(/^Eligibility Criteria$/, "Who can apply");
    const paras = sec.paragraphs.map((p, j) => [p, m.paragraphs?.[j] ?? p]).filter(([p]) => !/^(visit us today|start your)/i.test(p)).map(([, q]) => `<p>${esc(q)}</p>`).join("");
    return `<h2>${esc(heading)}</h2>${m.items.length ? `<ul>${m.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${paras}`;
  }).join("");
  const nDocs = T(`${s.documents.length} items`, `एकूण ${s.documents.length}`);
  emit(svcPath(s), `services/${s.slug}.html`, {
    title, description, ogType: "article", waHref: waSvc,
    schema: [
      crumbsLd([[HOME, "/"], [T("Services", "सेवा"), "/services"], [name, svcPath(s)]]),
      { "@context": "https://schema.org", "@type": "Service", name, alternateName: sAlt(s), description: summary, serviceType: s.name, url: abs(svcUrl(s)), inLanguage: LANGS[LANG].html, provider: { "@id": BIZ_ID }, areaServed: { "@type": "City", name: "Mumbai" }, category: T(cat.name, cat.nameMr) },
    ],
    body: `
<section class="phead"><div class="wrap phead-in">
<div class="phead-main">
${crumbsNav([[HOME, "/"], [T("Services", "सेवा"), "/services"], [name]])}
<h1>${esc(name)}</h1>
<span class="mr" lang="${other()}">${esc(sAlt(s))}</span>
<p class="lede">${esc(summary)}</p>
<div class="btn-row"><a class="btn btn-wa" href="${waSvc}" ${ext}>${ic("chat")}${T("Ask about this on WhatsApp", "याबद्दल WhatsApp वर विचारा")}</a><a class="btn btn-ghost" href="${tel}">${ic("phone")}${callTxt}</a></div>
</div>
${board(s, "top")}
</div></section>
<div class="wrap detail">
<article class="prose">
<form class="checklist" data-checklist data-slug="${s.slug}" data-name="${esc(name)}" aria-labelledby="docs-h">
<div class="checklist-head"><h2 id="docs-h">${T("Documents you need", "लागणारी कागदपत्रे")}</h2><span class="note">${nDocs}</span></div>
<div class="progress" data-js hidden aria-hidden="true"><i></i></div>
<p class="progress-label" data-js hidden aria-live="polite"></p>
<ul class="docs">${documents.map((d, i) => `<li><label><input type="checkbox" name="d${i}"><span>${esc(d)}</span></label></li>`).join("")}</ul>
<div class="btn-row no-print" data-js hidden><button class="btn btn-wa btn-sm" type="button" data-share>${ic("share")}${T("Share list on WhatsApp", "यादी WhatsApp वर पाठवा")}</button><button class="btn btn-ghost btn-sm" type="button" data-print>${ic("print")}${T("Print", "प्रिंट करा")}</button><button class="btn btn-ghost btn-sm" type="button" data-reset>${T("Clear ticks", "खुणा काढा")}</button></div>
<p class="note mt-s mb-0">${s.documentsNeedReview ? T("Requirements differ by category and purpose. ", "प्रवर्ग आणि उद्देशानुसार लागणारी कागदपत्रे बदलतात. ") : ""}${T("Rules change from time to time. We confirm the final list for your case before you start collecting papers. Your ticks are saved only on this device.", "नियम वेळोवेळी बदलतात. तुम्ही कागद जमवायला सुरुवात करण्यापूर्वी तुमच्या कामासाठीची अंतिम यादी आम्ही निश्चित करून देतो. तुमच्या खुणा फक्त याच डिव्हाइसवर जतन होतात.")}</p>
</form>
<section class="request no-print" id="request" aria-labelledby="request-h">
<h2 id="request-h">${T("Fill Out Your Service Request Form", "सेवा विनंती फॉर्म भरा")}</h2>
<span class="mr" lang="${other()}">${T("सेवा विनंती फॉर्म भरा", "Fill Out Your Service Request Form")}</span>
<p class="note">${formIntro}</p>
${enquiryForm(s.name)}
</section>
<h2>${T("About this service", "या सेवेविषयी")}</h2>
${sText(s, "intro").map((p) => `<p>${esc(p)}</p>`).join("")}
${sections}
<h2>${T("How it works", "प्रक्रिया")}</h2>
<ol>${steps.map(([h, p]) => `<li><strong>${h}.</strong> ${p}</li>`).join("")}</ol>
${disclaimer}
</article>
<aside class="aside" aria-label="${T("Contact and visit details", "संपर्क व भेटीची माहिती")}">
<div class="cta-card"><h2>${T(`Need help with ${esc(short)}?`, "या सेवेसाठी मदत हवी आहे?")}</h2><p>${T("Send us a message with what you have. We will tell you what is missing and what it costs.", "तुमच्याकडे कोणती कागदपत्रे आहेत ते आम्हाला मेसेज करा. काय कमी आहे आणि खर्च किती येईल ते आम्ही सांगू.")}</p>
<div class="btn-row"><a class="btn btn-wa" href="${waSvc}" ${ext}>${ic("chat")}${T("WhatsApp us", "WhatsApp करा")}</a><a class="btn btn-ghost" href="${tel}">${ic("phone")}${callTxt}</a></div></div>
<div class="facts">
<div class="fact"><span>${T("Documents", "कागदपत्रे")}</span><b>${nDocs}</b></div>
<div class="fact"><span>${T("Fee", "शुल्क")}</span><b>${s.fee != null ? `₹${Number(s.fee).toLocaleString("en-IN")}+` : T("Ask us", "विचारा")}</b></div>
<div class="fact"><span>${T("Time", "वेळ")}</span><b>${s.processingTime ? esc(sText(s, "processingTime")) : T("Varies", "बदलते")}</b></div>
<div class="fact"><span>${T("Where", "कुठे")}</span><b>${T("Worli centre", "वरळी केंद्र")}</b></div>
</div>
<div class="panel"><h3>${ic("pin")}${T("Visit us", "भेट द्या")}</h3><address>${esc(A.line1)}, ${esc(A.line2)}, ${esc(A.locality)} ${esc(A.postalCode)}</address>${statusPill()}<p><a href="${directions}" ${ext}>${T("Get directions", "मार्ग पाहा")}</a></p></div>
</aside>
${board(s, "end")}
</div>`,
  });
}

// About
emit("/about", "about.html", {
  title: T(`About Us: Seva Kendra in Worli since ${site.since} | Tuljabhavani`, `आमच्याविषयी: ${site.since} पासून वरळीतील सेवा केंद्र | तुळजाभवानी`),
  description: T(`${site.name} has helped people in Worli and nearby areas with government certificates, licences and legal documents since ${site.since}. Learn how we work.`, `${site.nameMr} ${site.since} पासून वरळी व परिसरातील लोकांना सरकारी प्रमाणपत्रे, परवाने आणि कायदेशीर कागदपत्रांसाठी मदत करते.`),
  schema: [crumbsLd([[HOME, "/"], [T("About", "आमच्याविषयी"), "/about"]]), business],
  body: `
<section class="phead"><div class="wrap">
${crumbsNav([[HOME, "/"], [T("About", "आमच्याविषयी")]])}
<h1>${T(`About ${esc(site.name)}`, `${esc(site.nameMr)}विषयी`)}</h1>
<p class="lede">${T(`A neighbourhood document and government-services centre in Worli, helping families, students, pensioners and small businesses since ${site.since}.`, `वरळीतील तुमच्या परिसरातील कागदपत्र व सरकारी सेवा केंद्र. ${site.since} पासून आम्ही कुटुंबे, विद्यार्थी, निवृत्तिवेतनधारक आणि लहान व्यावसायिकांना मदत करत आहोत.`)}</p>
</div></section>
${statsBand()}
<section class="sec pt-s"><div class="wrap detail">
<article class="prose">
${site.banners?.about && bannerMeta[site.banners.about.name] ? `<figure class="figure">${bannerImg(site.banners.about, { sizes: "(min-width: 960px) 700px, calc(100vw - 32px)" })}<figcaption>${esc(T(site.banners.about.caption || "", site.banners.about.captionMr || site.banners.about.caption || ""))}</figcaption></figure>` : ""}
<h2>${T("What we do", "आम्ही काय करतो")}</h2>
<p>${T("Government paperwork takes time, and small mistakes send applications back. We help you get it right the first time: we tell you exactly which documents you need, check them before filing, submit the application on the official portal, and follow it up until your certificate or licence is issued.", "सरकारी कागदपत्रांच्या कामाला वेळ लागतो, आणि छोट्या चुकांमुळे अर्ज परत येतात. पहिल्याच प्रयत्नात काम बरोबर व्हावे यासाठी आम्ही मदत करतो: नेमकी कोणती कागदपत्रे लागतील ते सांगतो, दाखल करण्यापूर्वी ती तपासतो, अधिकृत पोर्टलवर अर्ज सादर करतो आणि तुमचे प्रमाणपत्र किंवा परवाना मिळेपर्यंत पाठपुरावा करतो.")}</p>
<p>${T(`Since ${site.since} we have helped people from Worli, Lower Parel, Prabhadevi, Parel and Dadar with:`, `${site.since} पासून आम्ही वरळी, लोअर परळ, प्रभादेवी, परळ आणि दादर येथील लोकांना या कामांत मदत करत आहोत:`)}</p>
<ul>${Object.entries(site.categories).map(([k, c]) => `<li><strong>${esc(T(c.name, c.nameMr))}</strong>: ${services.filter((s) => s.category === k).slice(0, 4).map((s) => `<a href="${svcUrl(s)}">${esc(sName(s))}</a>`).join(", ")}${services.filter((s) => s.category === k).length > 4 ? T(" and more", " आणि इतर") : ""}</li>`).join("")}</ul>
<h2>${T("How we work", "आमची कार्यपद्धती")}</h2>
<ul>${T(
  "<li><strong>Clear cost.</strong> You know the government fee and our service charge before we begin.</li><li><strong>Checked documents.</strong> Every paper is checked before filing.</li><li><strong>Your language.</strong> Marathi, Hindi or English.</li><li><strong>Your data stays private.</strong> Documents are used only for your application.</li>",
  "<li><strong>स्पष्ट खर्च.</strong> काम सुरू करण्यापूर्वीच तुम्हाला सरकारी शुल्क आणि आमचे सेवा शुल्क कळते.</li><li><strong>तपासलेली कागदपत्रे.</strong> दाखल करण्यापूर्वी प्रत्येक कागद तपासला जातो.</li><li><strong>तुमची भाषा.</strong> मराठी, हिंदी किंवा इंग्रजी.</li><li><strong>तुमची माहिती गोपनीय.</strong> कागदपत्रे फक्त तुमच्या अर्जासाठीच वापरली जातात.</li>",
)}</ul>
<h2>${T("Who we are not", "आम्ही कोण नाही")}</h2>
${disclaimer}
<h2>${T("How it works", "प्रक्रिया")}</h2>
${stepsHtml}
</article>
<aside class="aside"><div class="cta-card"><h2>${T("Talk to us", "आमच्याशी बोला")}</h2><p>${T("Not sure what you need? Tell us your situation and we will guide you.", "नेमके काय हवे हे माहीत नाही? तुमची परिस्थिती सांगा, आम्ही मार्गदर्शन करू.")}</p><div class="btn-row"><a class="btn btn-wa" href="${waGeneral}" ${ext}>${ic("chat")}${T("WhatsApp us", "WhatsApp करा")}</a><a class="btn btn-ghost" href="${tel}">${ic("phone")}${callTxt}</a></div></div>
<div class="panel"><h3>${ic("clock")}${T("Opening hours", "कामकाजाच्या वेळा")}</h3>${hoursTable()}</div></aside>
</div></section>`,
});

// Contact
emit("/contact", "contact.html", {
  title: T("Contact & Directions, Worli, Mumbai 400018 | Tuljabhavani", "संपर्क व पत्ता, वरळी, मुंबई 400018 | तुळजाभवानी"),
  description: T(`Call or WhatsApp ${site.phoneDisplay}, or visit us at Parel Shivneri CHS, Kasturba Gandhi Nagar, Worli, Mumbai 400018. Opening hours and directions.`, `${site.phoneDisplay} वर कॉल किंवा WhatsApp करा, किंवा परळ शिवनेरी सोसायटी, कस्तुरबा गांधी नगर, वरळी, मुंबई 400018 येथे भेट द्या.`),
  schema: [crumbsLd([[HOME, "/"], [T("Contact", "संपर्क"), "/contact"]]), business],
  body: `
<section class="phead"><div class="wrap">
${crumbsNav([[HOME, "/"], [T("Contact", "संपर्क")]])}
<h1>${T("Contact us", "संपर्क करा")}</h1>
<p class="lede">${T("The quickest way to reach us is WhatsApp or a phone call. You can also walk in during opening hours.", "आमच्याशी संपर्क साधण्याचा सर्वात जलद मार्ग म्हणजे WhatsApp किंवा फोन. कामकाजाच्या वेळेत तुम्ही थेट केंद्रावरही येऊ शकता.")}</p>
${statusPill()}
</div></section>
<section class="sec pt-s"><div class="wrap">
<div class="visit">
<div class="panel"><h2 class="h-sm">${T("Send an enquiry", "चौकशी पाठवा")}</h2><p class="note">${endpoint
  ? T("Fill this in and press Submit. It comes straight to us, and you do not need WhatsApp.", "हे भरा आणि ‘विनंती पाठवा’ दाबा. ती थेट आमच्याकडे येते, WhatsApp ची गरज नाही.")
  : T("Fill this in and it opens WhatsApp with your message ready to send.", "हे भरा, मग तुमचा संदेश लिहिलेले WhatsApp उघडेल. फक्त Send दाबा.")}</p>${enquiryForm()}</div>
<div>
<div class="panel"><h2 class="h-sm">${T("Reach us directly", "थेट संपर्क")}</h2>
<div class="btn-row mb"><a class="btn btn-primary" href="${tel}">${ic("phone")}${callTxt}</a><a class="btn btn-wa" href="${waGeneral}" ${ext}>${ic("chat")}WhatsApp</a></div>
${site.email ? `<p>${T("Email", "ईमेल")}: <a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>` : ""}
<h3>${ic("pin")}${T("Address", "पत्ता")}</h3><address>${esc(NAME)}<br>${addrHtml()}</address>
${branchHtml()}
<h3>${ic("clock")}${T("Opening hours", "कामकाजाच्या वेळा")}</h3>${hoursTable()}</div>
<div class="mt">${mapBox()}</div>
</div>
</div>
</div></section>`,
});

// Feedback
emit("/feedback", "feedback.html", {
  title: T(`Feedback & Reviews | ${site.name}, Worli`, `अभिप्राय व रिव्ह्यू | ${site.nameMr}, वरळी`),
  description: T(`Tell us how we did. Leave a Google review for ${site.name} in Worli or send your feedback and suggestions to us directly on WhatsApp.`, `आमचे काम कसे वाटले ते सांगा. ${site.nameMr}साठी Google रिव्ह्यू लिहा किंवा तुमचा अभिप्राय व सूचना थेट WhatsApp वर पाठवा.`),
  schema: [crumbsLd([[HOME, "/"], [T("Feedback", "अभिप्राय"), "/feedback"]])],
  body: `
<section class="phead"><div class="wrap">
${crumbsNav([[HOME, "/"], [T("Feedback", "अभिप्राय")]])}
<h1>${T("Share your feedback", "तुमचा अभिप्राय कळवा")}</h1>
<p class="lede">${T("Your review helps neighbours find a centre they can trust, and your suggestions help us improve.", "तुमच्या रिव्ह्यूमुळे शेजाऱ्यांना विश्वासार्ह केंद्र शोधायला मदत होते, आणि तुमच्या सूचनांमुळे आम्हाला सुधारणा करता येते.")}</p>
</div></section>
<section class="sec pt-s"><div class="wrap visit">
<div class="panel"><h2 class="h-sm">${ic("star")} ${T("Review us on Google", "Google वर रिव्ह्यू द्या")}</h2><p>${T("Had a good experience? A short Google review takes a minute and means a lot to a small business.", "चांगला अनुभव आला? छोटा Google रिव्ह्यू लिहायला एक मिनिट लागतो, आणि लहान व्यवसायासाठी त्याचे मोल खूप असते.")}</p><a class="btn btn-primary" href="${esc(reviewUrl)}" ${ext}>${T("Write a Google review", "Google रिव्ह्यू लिहा")}</a></div>
<div class="panel"><h2 class="h-sm">${ic("chat")} ${T("Tell us privately", "थेट आम्हाला सांगा")}</h2><p>${T("Something we could do better? Message the owner directly.", "आम्ही काही अधिक चांगले करू शकतो का? थेट मालकांना मेसेज करा.")}</p><a class="btn btn-wa" href="${wa(T(`Feedback for ${site.name}: `, `${site.nameMr}साठी अभिप्राय: `))}" ${ext}>${ic("chat")}${T("Send feedback on WhatsApp", "WhatsApp वर अभिप्राय पाठवा")}</a></div>
</div></section>`,
});

// Privacy
emit("/privacy-policy", "privacy-policy.html", {
  title: T(`Privacy Policy | ${site.name}`, `गोपनीयता धोरण | ${site.nameMr}`),
  description: T(`How ${site.name} handles your personal information and documents, in line with India's Digital Personal Data Protection Act, 2023.`, `${site.nameMr} तुमची वैयक्तिक माहिती आणि कागदपत्रे कशी हाताळते, डिजिटल वैयक्तिक डेटा संरक्षण कायदा, 2023 नुसार.`),
  schema: [crumbsLd([[HOME, "/"], [T("Privacy policy", "गोपनीयता धोरण"), "/privacy-policy"]])],
  body: `
<section class="phead"><div class="wrap">
${crumbsNav([[HOME, "/"], [T("Privacy policy", "गोपनीयता धोरण")]])}
<h1>${T("Privacy policy", "गोपनीयता धोरण")}</h1><p class="note">${T(`Last updated ${BUILD_DATE}`, `शेवटचा बदल: ${BUILD_DATE}`)}</p>
</div></section>
<section class="sec pt-xs"><div class="wrap"><article class="prose maxw">
${isMr() ? `<p class="note">हा इंग्रजी धोरणाचा मराठी अनुवाद आहे. दोघांमध्ये फरक आढळल्यास <a href="/privacy-policy" lang="en" hreflang="en-IN">इंग्रजी आवृत्ती</a> ग्राह्य धरली जाईल.</p>` : ""}
<h2>${T("This website", "ही वेबसाइट")}</h2>
<p>${T(
  `This website does not use cookies, advertising trackers or analytics that identify you. ${endpoint ? "When you submit the enquiry or service request form, your name, contact number, chosen service and message are sent to us: they are saved in our own Google Sheet (Google) and delivered to the owner's WhatsApp through a WhatsApp messaging service. We use them only to contact you about your request." : "The enquiry and service request forms do not send anything to our server: they open WhatsApp (or, if you choose, your SMS app) on your phone with your message filled in, and you choose whether to send it."} Document checklist ticks are saved only in your own browser.`,
  `ही वेबसाइट कुकीज, जाहिरातींचे ट्रॅकर किंवा तुमची ओळख पटवणारे ॲनालिटिक्स वापरत नाही. ${endpoint ? "चौकशी किंवा सेवा विनंती फॉर्म पाठवल्यावर तुमचे नाव, संपर्क क्रमांक, निवडलेली सेवा आणि संदेश आमच्याकडे पाठवले जातात: ते आमच्या स्वतःच्या Google Sheet (Google) मध्ये जतन होतात आणि WhatsApp मेसेजिंग सेवेमार्फत मालकांच्या WhatsApp वर पोहोचवले जातात. आम्ही ते फक्त तुमच्या विनंतीबाबत तुमच्याशी संपर्क साधण्यासाठी वापरतो." : "चौकशी आणि सेवा विनंती फॉर्म आमच्या सर्व्हरला काहीही पाठवत नाहीत: ते तुमच्या फोनवर तुमचा संदेश भरलेले WhatsApp (किंवा तुम्ही निवडल्यास SMS ॲप) उघडतात, आणि तो पाठवायचा की नाही हे तुम्ही ठरवता."} कागदपत्र यादीतील खुणा फक्त तुमच्याच ब्राउझरमध्ये जतन होतात.`,
)}</p>
<h2>${T("Information you give us", "तुम्ही दिलेली माहिती")}</h2>
<p>${T("When you contact us or apply for a service, we collect only what the application needs, such as your name, mobile number, address and the documents the government department requires. We use this information only to prepare, file and follow up your application, and to contact you about it.", "तुम्ही आमच्याशी संपर्क साधता किंवा एखाद्या सेवेसाठी अर्ज करता तेव्हा आम्ही फक्त अर्जासाठी आवश्यक तेवढीच माहिती घेतो, जसे तुमचे नाव, मोबाइल क्रमांक, पत्ता आणि सरकारी विभागाला लागणारी कागदपत्रे. ही माहिती आम्ही फक्त तुमचा अर्ज तयार करणे, दाखल करणे, त्याचा पाठपुरावा करणे आणि त्याबाबत तुमच्याशी संपर्क साधणे यासाठीच वापरतो.")}</p>
<h2>${T("Sharing", "माहिती कोणाला दिली जाते")}</h2>
<p>${T("We share your information only with the government department or official portal that handles your application, or where the law requires it. We do not sell or rent your data.", "तुमची माहिती आम्ही फक्त तुमचा अर्ज हाताळणाऱ्या सरकारी विभागाला किंवा अधिकृत पोर्टलला देतो, किंवा कायद्याने आवश्यक असेल तेव्हा. आम्ही तुमची माहिती विकत नाही किंवा भाड्याने देत नाही.")}</p>
<h2>${T("Storage and retention", "साठवण आणि कालावधी")}</h2>
<p>${T("We keep copies of your documents only for as long as your application needs them, and delete them afterwards unless the law requires us to keep them.", "तुमच्या कागदपत्रांच्या प्रती आम्ही फक्त तुमच्या अर्जासाठी आवश्यक असेपर्यंतच ठेवतो, आणि कायद्याने ठेवणे आवश्यक नसल्यास नंतर हटवतो.")}</p>
<h2>${T("Your rights", "तुमचे हक्क")}</h2>
<p>${T(`Under the Digital Personal Data Protection Act, 2023, you can ask us what personal data we hold about you, ask us to correct it, or ask us to delete it once your application is complete. Contact us on ${esc(site.phoneDisplay)} or visit the centre.`, `डिजिटल वैयक्तिक डेटा संरक्षण कायदा, 2023 अंतर्गत, आमच्याकडे तुमची कोणती वैयक्तिक माहिती आहे हे तुम्ही विचारू शकता, ती दुरुस्त करायला सांगू शकता, किंवा तुमचा अर्ज पूर्ण झाल्यावर ती हटवायला सांगू शकता. त्यासाठी ${esc(site.phoneDisplay)} वर संपर्क करा किंवा केंद्रावर या.`)}</p>
<h2>${T("Contact", "संपर्क")}</h2>
<p>${esc(NAME)}, ${addrHtml(", ")}. ${T("Phone and WhatsApp", "फोन व WhatsApp")}: <a href="${tel}">${esc(site.phoneDisplay)}</a>${site.email ? `, ${T("email", "ईमेल")}: <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>` : ""}.</p>
</article></div></section>`,
});

// 404: one page for every unknown URL (/… and /mr/…), so it speaks both languages
if (!isMr()) write("404.html", page({
  path: "/404", title: `Page not found | ${site.name}`,
  description: `This page does not exist. Search all government services at ${site.name}, Worli, or call or WhatsApp us on ${site.phoneDisplay} for help.`,
  body: `<section class="phead"><div class="wrap"><h1>We couldn't find that page</h1><p class="lede">It may have moved. Try the service list, or ask us directly.</p><p class="lede" lang="mr">हे पान सापडले नाही. ते हलवले गेले असेल. सेवांची यादी पाहा किंवा आम्हाला थेट विचारा.</p><div class="btn-row"><a class="btn btn-primary" href="/services">See all services</a><a class="btn btn-ghost" href="/mr/services" lang="mr">सर्व सेवा पाहा</a><a class="btn btn-wa" href="${waGeneral}" ${ext}>${ic("chat")}WhatsApp us</a></div></div></section><div class="spacer"></div>`,
}).replace(`<link rel="canonical" href="${abs("/404")}">`, '<meta name="robots" content="noindex">'));
}
for (const l of Object.keys(LANGS)) buildLang(l);
LANG = "en";

/* ---------------- assets & host config ---------------- */
write(jsName, js);
write("site.webmanifest", JSON.stringify({ name: site.name, short_name: "Tuljabhavani", start_url: `${BASE}/`, display: "browser", background_color: "#ffffff", theme_color: "#12306b", icons: [{ src: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png" }, { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png" }] }, null, 1));
// Pre-rendered images (og.png, icons, favicon.ico) come from tools/make-images.mjs → src/static (logo: tools/make-logo.mjs)
const STATIC = join(SRC, "static");
if (existsSync(STATIC)) {
  for (const f of readdirSync(STATIC)) if (statSync(join(STATIC, f)).isFile()) copyFileSync(join(STATIC, f), join(OUT, f));
} else {
  warnings.push("src/static missing: run `node tools/make-images.mjs` to create og.png and icons.");
}
for (const { rel, buf } of Object.values(bannerFiles)) write(rel, buf);
if (PAGES_URL) {
  copyFileSync(join(OUT, "services.html"), join(OUT, "services", "index.html")); // serves /services/
  copyFileSync(join(OUT, "mr.html"), join(OUT, "mr", "index.html")); // serves /mr/
  copyFileSync(join(OUT, "mr", "services.html"), join(OUT, "mr", "services", "index.html")); // serves /mr/services/
  write(".nojekyll", ""); // publish files exactly as built
}

write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
// Both languages; each URL names its twin (hreflang), as Google recommends for translated pages
const hrefl = (p) => Object.entries(LANGS).map(([k, l]) => `<xhtml:link rel="alternate" hreflang="${l.html}" href="${abs(inLang(p, k))}"/>`).join("");
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${pages.flatMap((p) => Object.keys(LANGS).map((k) => `<url><loc>${abs(inLang(p, k))}</loc><lastmod>${BUILD_DATE}</lastmod>${hrefl(p)}</url>`)).join("\n")}\n</urlset>\n`);
write("llms.txt", `# ${site.name}\n\n> Private government-services facilitation centre (${site.descriptor}), ${addrLine}. Phone/WhatsApp ${site.phoneDisplay}. Not a government office.\n\n## Services\n\n${services.map((s) => `- [${s.name}](${abs(svcUrl(s))}): ${s.summary}`).join("\n")}\n\n## Pages\n\n- [About](${abs("/about")})\n- [Contact and opening hours](${abs("/contact")})\n- [Privacy policy](${abs("/privacy-policy")})\n- [Marathi version (मराठी)](${abs("/mr")}): every page is also in Marathi under /mr/…\n`);
// Cloudflare Pages / Netlify config
write("_headers", `/*
  Content-Security-Policy: ${CSP}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/*.png
  Cache-Control: public, max-age=2592000

/favicon.*
  Cache-Control: public, max-age=2592000
`);
write("_redirects", [
  ...services.filter((s) => s.oldSlug).map((s) => `/services/${s.oldSlug} /services/${s.slug} 301`),
  "/gallery /about 301",
  "/index.php / 301",
  "/home / 301",
  // the old PHP site's pages (tuljabhavanienterprises.in), for when that domain forwards here with the path kept
  "/about.php /about 301",
  "/contact.php /contact 301",
  "/services.php /services 301",
  "/gallery.php /about 301",
  "/feedback.php /feedback 301",
  "/service-details.php /services 301",
].join("\n") + "\n");

console.log(`Built ${pages.length * Object.keys(LANGS).length + 1} pages (English + Marathi) → dist/  (css ${(css.length / 1024).toFixed(1)} KB inline, js ${(js.length / 1024).toFixed(1)} KB)`);
if (warnings.length) console.log("\nTo confirm before launch:\n" + warnings.map((w) => "  • " + w).join("\n"));
