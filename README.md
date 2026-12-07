# aaplesarkarsevamumbai.com

The live website of Tuljabhavani Enterprises (Aaple Sarkar Seva Kendra, Worli), served at **https://aaplesarkarsevamumbai.com** from Cloudflare Pages. Every push to `main` deploys it (see section 4). It began as the `feature/3d-service-galaxy` branch of github.com/sagargm2001-art/tulajabhavani_website.

A static, multi-page rebuild of the Tuljabhavani Enterprises website (a document and government-services centre in Worli, Mumbai). It has no framework and no dependencies, and it makes no third-party requests on page load.

```
npm run build     # node build.mjs        → dist/
npm run check     # node tools/check.mjs  → SEO / a11y / contrast checks on dist/
npm run preview   # node serve.mjs 4321   → http://localhost:4321 (behaves like Cloudflare Pages)
npm run logo      # node tools/make-logo.mjs → src/brand/logo-original.png → header/footer WebP, trimmed PNG, "e" mark (needs Chrome/Edge)
npm run images    # node tools/make-images.mjs → og.png, icons, favicon.ico from the logo (needs Chrome/Edge)
npm run banners   # node tools/make-banners.mjs → src/banners-src/*.png → responsive WebP (needs Chrome/Edge)
```

**Look:** a government-portal theme (saffron, navy and green, a tricolour strip and a navy footer) to match the old site and the shop's banners. Light theme only.

**Logo:** the same Aaple Sarkar + Maha e-Seva Kendra logo the old site used, shown in the header (next to the centre's name) and footer of every page, in the app icons and in the WhatsApp/Facebook preview image. The favicon uses only the tricolour "e" symbol from it, because the full logo can't be read at 16–48 px. The original is the old site's `/admin/assets/images/logo/1759816423aaple-sarkar.png` (583×380 PNG, 34 KB), now 4–17 KB WebP with `srcset`.

## 1. What was wrong with the old site

Source: Lighthouse 13.5 report from 30 Nov 2026 (desktop): **Performance 62 · Accessibility 71 · Best Practices 69 · SEO 77 · Agentic 0/2**, plus a manual code review.

| Area | Problem on the old site | What the rebuild does |
|---|---|---|
| Performance | 15.8 MB page. Banner PNGs of 1.6–2.4 MB each, with no caching (`Cache-Control: none`) | Banners and the logo are responsive WebP (logo 4–17 KB, banners 34–193 KB), cached for a year under hashed names. HTML is about 16 KB gzipped, with CSS inlined |
| Performance | LCP 6.5 s: the hero is a CSS background image in an Owl carousel, found late | The hero is text, so LCP is the `<h1>`. Nothing blocks rendering |
| Performance | CLS 0.222 from web fonts (Font Awesome ×3, Themify, Open Sans) and unsized images | System fonts and inline SVG icons. No web fonts, so nothing shifts |
| Performance | jQuery, Bootstrap, Popper, plugins.css (89 KB, 95% unused), core.min.js, Google Translate, Elfsight, hit counter | One 8.7 KB deferred script (app.js), which is only enhancement |
| Best practices | 22 third-party cookies (Google Translate, Elfsight); console errors: `countdown` TypeError, Elfsight `APP_VIEWS_LIMIT_REACHED` | No third parties and no cookies. The Google map loads only when someone taps "Show map here" |
| Best practices / security | No CSP, HSTS, XFO or COOP; PHP 7.4 (end of life) exposed in a header; PHPSESSID cookie on every page | `_headers` sets a strict CSP (hash-pinned styles, `script-src 'self'`, Trusted Types), HSTS, XFO, COOP, nosniff and Permissions-Policy. No server code |
| Accessibility | Zoom disabled (`user-scalable=no`), no `<main>`, unnamed buttons and links (carousel dots, flip cards, WhatsApp/Call icons), images without alt, low-contrast text, auto-scrolling service list | Zoom allowed, plus an A+ larger-text button. Landmarks and a skip link. Every control is named. All colour pairs are 5.5:1 or better in both themes. No auto-motion, and `prefers-reduced-motion` is respected |
| SEO | Malformed meta description (`<meta description=…>`), so none on any page; 30 "Click Here" links; the same `<title>` on several pages; no LocalBusiness schema; no Open Graph, so WhatsApp shares had no preview | A unique title and description on each of the 71 pages (English and Marathi). Descriptive link text. ProfessionalService, Service, BreadcrumbList, ItemList and FAQ JSON-LD. OG image for WhatsApp previews. Sitemap, robots.txt and llms.txt |
| Leads | The form's WhatsApp button used `wa.me/9892920688` (no 91, so it failed); on Contact it crashed; email was required and phone optional; State/City/Pincode asked for a walk-in shop | Name, mobile and service only, with the mobile number validated. Sends to `wa.me/91…`. Floating Call and WhatsApp buttons on every page (on service pages the WhatsApp message names the service) |
| Trust | Template leftovers ("World-Wide Logistic Services", "48+ Clients Worldwide"), contradictory numbers (12 vs 20+ years), `mssetu.gov@gmail.com`, government branding, no disclaimer, no privacy policy | One source of truth (`site.json`). A "private facilitation centre, not a government office" notice. DPDP-style privacy policy |

## 2. What's in it

- **71 pages**, all plain HTML: home, `/services`, 29 service pages, about, contact, feedback and privacy policy in English, the same 35 pages in Marathi, and one 404 page in both languages.
- **English and Marathi.** Every page also exists in Marathi under `/mr` (`/mr`, `/mr/services`, `/mr/services/<slug>`, `/mr/about` and so on). An **English | मराठी** switch at the right end of the top strip, on every screen size, opens the same page in the other language. On small phones (under 440 px) the strip's WhatsApp link makes room for it; the floating WhatsApp button stays. Each page names its twin with `hreflang` (also in the sitemap), so Google shows Marathi searchers the Marathi page. The site never redirects by browser language.
  - The templates in `build.mjs` keep both texts side by side, `T("English", "मराठी")`, and `P("/about")` gives a link in the current language. `src/app.js` and `src/galaxy.js` pick their messages from `<html lang>` (the helper is `say()` in galaxy.js, because `T` is taken there).
  - Service text in Marathi (summary, intro, documents, sections) is in `src/data/services.mr.json`, keyed by slug. Its arrays line up entry for entry with `services.json`, so checklist ticks carry over between the languages. If a service is missing there, its Marathi page shows the English and the build warns. The business name, address and branch in Marathi are `nameMr`, `descriptorMr`, `addressMr` and `branches[].…Mr` in `site.json`.
  - Service names show in the page's language, with the other language as the small second line. Form options keep the English name as their value, so the owner's sheet and WhatsApp messages always include the English name (Marathi messages read "जात प्रमाणपत्र (Caste Certificate)").
  - Numbers use Western digits in both languages. Marathi text never gets letter spacing (it breaks the line that joins Devanagari letters), and Marathi headings get taller lines.
- **Home** is the first item in the main menu (with a house icon) and in the phone menu, marked on the home page. Between 880 and 1100 px wide the header hides its phone button to make room; the number is still in the top strip.
- **The same URLs as the old site** (`/about`, `/contact`, `/feedback`, `/services/<old-slug>`), so existing Google rankings carry over. Two URLs change, with 301s in `_redirects`: `/gallery → /about`, and `/services/caste-validity-certificate- → /services/caste-validity-certificate`.
- **Banners:** the old homepage banners, about 2 MB PNGs each, are now WebP at 480–1672 px (34–193 KB). Phones download about 35–70 KB. The About page banner is chosen in `site.json → banners.about`. The home page no longer shows a banner: the 3D service galaxy is at the top instead (`banners.home` is kept in `site.json` but not used).
- **Interactive parts.** Every page works without JavaScript; the script only adds these features.
  - The home page has a "What do you need?" finder with instant search. It matches English, Marathi and transliterated keywords such as *jaat*, *utpanna* and *bhade*.
  - A **3D service galaxy** at the very top of the home page: all 29 services orbit a dotted tricolour planet that keeps turning, around the centre's "e" mark. See the next section.
  - The service directory has category filters and search.
  - Each service page has a **document checklist**. Visitors tick what they have and see a progress bar. They can share the list on WhatsApp or print it. Ticks are saved on the device only.
  - Each service page also has an **"All 29 services" board** that scrolls upward without end, like the notice boards on government sites. Each row is a link with the English and Marathi name; the page you are on is marked "This page". On desktop and tablets (960 px and wider) it sits beside the page title, as tall as the title block; on phones it comes at the bottom, after the "Visit us" panel. It is in the HTML twice and CSS shows one, so screen readers and the keyboard meet it only once. It stops while the mouse is over it, while a link in it has keyboard focus (the focused link is brought fully into view) and with its **Pause** button. With reduced motion it still moves, at 18 px/s instead of 30. It only runs while on screen. Without JavaScript it is a plain list you can scroll, with no Pause button. It replaced the "Related services" list.
  - An "Open now / closes 7 pm" status, worked out in India time, with today highlighted in the hours table.
  - An enquiry form on the Contact page (see the service request form below; both work the same way).
  - Each service page has a **"Fill Out Your Service Request Form"** card right under the document checklist, with this page's service already chosen. Name, contact number and service are required (marked \*). The contact number is in the request, so the centre can call back even when the visitor's WhatsApp is on another number. The forms work in one of two ways:
    - **With the request backend** (`site.json → requestEndpoint` set; see `tools/request-backend/SETUP.md`): the visitor presses **Submit request** and stays on the page. No WhatsApp is needed on their side. The request is saved in the owner's Google Sheet and sent to the owner's WhatsApp by a small Google Apps Script (`tools/request-backend/Code.gs`), which uses Meta's WhatsApp Cloud API or CallMeBot and can also email a copy. The visitor then sees "Request sent" with a reference number (TE-0001…). If sending fails, they see the reason, plus **Send on WhatsApp instead** and **Call** buttons; nothing opens by itself. A hidden honeypot field and a per-number limit (3 per 10 minutes, 60 per hour overall) keep spam off the owner's WhatsApp. The build adds the endpoint to the CSP (`connect-src`, `form-action`) and switches the privacy policy and FAQ wording. `REQUEST_ENDPOINT=… node build.mjs` overrides it for a test build.
    - **Without it** (the default until the backend is set up; the build warns about it): the form opens WhatsApp to the centre's number with the request written out, and the visitor taps Send. On phones there is also **"No WhatsApp? Send as SMS"**, which opens the messages app with the same text.
  - A "Trusted by thousands of applicants in Mumbai" band on the home and About pages: 21,530+ certificates issued, 16,210+ happy customers, 13+ years of experience, 14,639+ government services processed (English and Marathi). Every time the band scrolls into view, the digits roll up like an odometer, card after card, while a ring fills round each icon. Then a light sweeps across each card, its icon pops and a tricolour line appears under it. Hovering or tapping a card rolls it again, and cards lift a little on hover. The digit columns are drawn by CSS, so the page text only ever holds the real figure (plus a screen-reader copy). Search engines, no-JS visitors and reduced-motion users see the plain figures. Edit them in `site.json → stats`; each gets a "+". A value of `"years"` instead of a number is worked out from `since`.
  - A **moving services bar**, like the notice tickers on government sites, is the bottom row of the sticky header on every page. It stays at the top while you scroll. On the home page it stays away while the globe is on screen, unfolds from under the header once the globe has scrolled off, and goes again when you scroll back up. There it floats over the page, so nothing moves and the globe keeps its full height, and it does not move while it is away. A saffron **All services** tag (to `/services`) is followed by every service flowing right to left: category icon, name, and the name in the other language. It stops while the mouse is over it and can be dragged or swiped by hand (it carries on 1.5 s later; a tap still opens the service). The round **Pause** button is remembered on the device, so a visitor who pauses it is not bothered on the next page. With reduced motion it moves at half speed (25 instead of 50 px/s). Without JS it is a strip you scroll sideways. The moving links are hidden from screen readers and the Tab key, because 29 tab stops in the header of every page would be too many; the tag and the menu reach the same pages. Its height is `--tkr` in `styles.css` (40 px, 38 px on phones); sticky offsets and anchor jumps allow for it.
  - Floating Call and WhatsApp buttons, bottom left, like the old site but smaller. The Call button is saffron with a mobile-phone icon, so it never looks like the green WhatsApp button; they sit 20 px apart. They are on the left so the thumb that scrolls down the right side of a phone does not tap them by mistake. They show a label on hover or keyboard focus. The WhatsApp button pulses softly three times after the page loads, then stays still (no pulse for reduced motion). On phones they slide away while someone is typing in a form. Directions are on the home "Visit us" panel and the Contact page.
  - A larger-text toggle. Cards slide in gently on scroll; they only move and never fade, so text contrast always stays full.
- **Content** for the 29 service pages comes from the old site's own service pages (`tools/import-old-content.py`). The repeated "Why choose…" block was removed because it was duplicate content.

### The 3D service galaxy (home page)

The aim is a "look at this" moment that people show each other, and every service on it leads to a WhatsApp enquiry.

- **Where.** It is the first thing on the home page, right under the header: a one-line kicker ("Aaple Sarkar Seva Kendra, Mumbai") and then the globe, sized to fill most of the first screen. The heading "Explore all 29 services" is kept for screen readers only. The hint, Pause button and "Can't find yours?" line sit under the globe on phones and tablets, with Pause first (on phones a round icon button, and the row sits to the right, clear of the floating call/WhatsApp buttons); on desktop the hint and Pause float over the globe's bottom-right corner. The hero with the search box follows.
- **What visitors see.** A night sky with twinkling stars and the odd shooting star. In the middle, the "e" mark glows inside a planet made of dots (saffron in the north, white in the middle, green in the south) with three tilted orbits, each with a comet running round it. The 29 service cards orbit around it, colour-coded by category and joined by constellation lines with sparks of light running along them. On load the cards burst out of the core with a tricolour shockwave. The globe never stops turning (about 30 seconds per turn). Front cards are large and bright; cards at the back are small and dim. Every few seconds the card nearest the front sends out a ring.
- **How it works.** Drag or swipe sideways to spin it; a flick also sets which way it keeps turning, and on phones a vertical swipe still scrolls the page. With a mouse the globe leans toward the pointer. Scrolling the page gives it a small push. Hovering a card slows the spin right down (it keeps turning), enlarges the card, lights up its links and draws a beam from the core to it. Tapping the core pulls every card back in and bursts them out again. **Pause** stops the spin and every effect; **Play** starts it again.
- **Tapping a service** opens a panel with the name in English and Marathi, a one-line summary, the first four documents, **WhatsApp us about this** (the message names the service) and **See full checklist** (the service page). Ctrl/middle-click still opens the service page directly. On phones the panel sits in the page flow, so the full list is never cut off.
- **Accessibility.** Every card is a real link. Arrow keys spin the globe when it has focus. Tab walks through the services, turning each one to the front. Enter opens the panel, focus stays inside it, and Esc closes it and returns focus to the card.
- **Fallbacks.** Without JavaScript the band shows the same 29 links as a tidy grid, with no Pause button. With *reduced motion* (an OS setting, for example Windows Settings → Accessibility → Visual effects → Animation effects off) the globe still turns, but at about half speed and without the burst, shockwaves, lean, shooting stars, rings, scroll push or core burst; arrow keys turn the globe instantly, and Pause stops it. While galaxy.js loads, the band already has its final height (`@media (scripting: enabled)`), so nothing below it jumps (CLS 0).
- **Performance.** There is no 3D library: a hand-written perspective projection moves the 29 cards with `transform` and `opacity` only, and a small canvas draws the planet (320–580 dots in 12 batched fills), orbits, lines and sparks. The loop runs only while the band is on screen and the tab is visible; when paused, it stops once nothing moves. The files are loaded on the home page only: `galaxy.js` (about 11 KB gzipped) and `galaxy.css` (about 3.5 KB gzipped). The markup and panel data add about 4.7 KB gzipped to the home HTML.
- **Files.** `src/galaxy.js`, `src/galaxy.css`, the `galaxy()` component in `build.mjs`, and `src/static/logo/mark-96.webp` and `mark-144.webp` (made by `tools/make-logo.mjs`). Panel data comes from `services.json` (`summary`, `documents`), so editing a service updates the galaxy too.

## 3. Before launch: confirm with the owner

`node build.mjs` prints this list every time it runs.

- [ ] **Opening hours.** The current hours are a sample (Mon–Sat 10–7). Set `hours.confirmed: true` in `src/data/site.json`, which also removes the "please call before visiting" note.
- [ ] **Fees and processing times** per service (`fee`, `processingTime` in `src/data/services.json`). They show "Ask us" and "Varies" until they are filled in.
- [ ] **Caste Validity document list.** The old page had none, so I wrote a general list; it needs checking.
- [ ] **Domain email** (for example `info@aaplesarkarsevamumbai.com` on Zoho Mail's free plan) to replace `mssetu.gov@gmail.com`. Then set `email`.
- [ ] **Centre ID and authorisation.** The header and footer now show the Aaple Sarkar and Maha e-Seva Kendra logo, which tells visitors this is an authorised centre. Confirm the owner holds that authorisation and set `centreId` (the footer then says "Aaple Sarkar Seva Kendra, Centre ID …"). If they are not authorised, remove the logo: delete `src/data/logo.json` and rebuild.
- [ ] **Map coordinates** (`geo`) and the **Google review link** (`googleReviewUrl`) from their Google Business Profile.
- [ ] **Copy on the home and about pages**: "documents checked before filing", "updates on WhatsApp" and "clear about cost". Make sure the owner agrees these are true.
- [ ] **Banners and the national emblem.** (The home page no longer shows the banners; the About page still does.) Three of the four old banners show the State Emblem of India (with "भारत सरकार" or "सत्यमेव जयते"), and the fourth shows the Maharashtra Government seal. The State Emblem of India (Prohibition of Improper Use) Act, 2005 does not allow a private business to use the emblem. Ask the designer for versions without it, put them in `src/banners-src/` under the same file names, and run `npm run banners && npm run build`.
- [ ] **Trust numbers** (`site.json → stats`): 21,530 certificates, 16,210 customers, 13+ years and 14,639 services (updated 7 Dec 2026). Keep them in line with the centre's records (overstated figures are a consumer-protection risk), and update them and `asOf` every few months. The site also says "since 2015" (`since`); "13+ years of experience" is set on its own, so if the centre itself opened earlier, change `since` too.
- [ ] **Kalachowki branch** (Building No. 11, Abhyudaya Nagar, 400033). The address comes from the owner's banner. Confirm it, and give it its own Google Business Profile if it is a staffed office.
- [ ] **Marathi pages.** The Marathi was written for this rebuild. Have the owner or a native speaker read `/mr` once, in particular the service pages (`src/data/services.mr.json`) and the Marathi address (`site.json → addressMr`). Some English source lines are doubtful themselves, for example the Caste Certificate's "Election Certificate 1960", "Corporate Letter" on Income (Medical), "4 witnesses" for Marriage Registration and the Class 2 DSC. Fix those in both files together.
- [ ] Real photos of the shop front and counter (optional). Add them as WebP files under 100 KB each, with `width`/`height` set.

## 4. Deploy: aaplesarkarsevamumbai.com on Cloudflare (free)

The site runs as a Cloudflare **Worker** with static assets (no Worker script), named `aaplesarkarsevamumbai`. It is connected to this private repo and rebuilds on every push to `main`. `wrangler.jsonc` tells Cloudflare to serve `dist/`, to give unknown URLs `404.html`, and to serve `/about` from `about.html`. `_headers` (CSP, HSTS) and `_redirects` in `dist/` apply as they are.

1. **Build settings** (Worker → Settings → Build): build command `node build.mjs && node tools/check.mjs`; deploy command `npx wrangler deploy`; root directory `/`; build variable `NODE_VERSION` = `22`.
   If the checks fail, the deploy stops and the live site stays as it was.
2. **Test on `aaplesarkarsevamumbai.<account>.workers.dev`** (Settings → Domains & Routes): every Call and WhatsApp link on a real phone, the request form and the checklist share.
3. **Domain (GoDaddy → Cloudflare).** First delete the GoDaddy **forwarding** on the domain. Then in Cloudflare: Add a domain → `aaplesarkarsevamumbai.com` → Free plan. Cloudflare gives you two nameservers: enter them in GoDaddy (Domain → DNS → Nameservers → *I'll use my own nameservers*). Wait for Cloudflare's "active" email.
4. **Custom domains** (Worker → Settings → Domains & Routes → Add → Custom domain): add `aaplesarkarsevamumbai.com` and `www.aaplesarkarsevamumbai.com`. Then Rules → Redirect Rules → the "Redirect from WWW to root" template (301). SSL is automatic.
5. **Google.** In Search Console, add a Domain property for `aaplesarkarsevamumbai.com`; the TXT record verifies it in one click on Cloudflare. Submit `https://aaplesarkarsevamumbai.com/sitemap.xml`. Put the new address in the Google Business Profile.
6. **Old domain** `tuljabhavanienterprises.in` (expires 13 Dec 2026; it holds the current Google ranking): renew it for a year and forward it to `https://aaplesarkarsevamumbai.com` with **301, keeping the path**. `_redirects` already maps the old `.php` pages. Then use Search Console's **Change of Address** from the old property to the new one. Copy its MX records first if any mailbox uses that domain.
7. Run PageSpeed Insights on the live URL (mobile and desktop).

Day to day: change files, `node build.mjs && node tools/check.mjs`, commit and push to `main`. Cloudflare deploys it within a minute or two. A branch you push other than `main` gets its own preview URL.

`PAGES_URL=https://<owner>.github.io/<repo> node build.mjs` still builds a GitHub-Pages-style preview (links under `/<repo>/`, `noindex`), but this repo does not publish one.

**Note:** the CSP pins the exact hash of the inline CSS. Always deploy the `dist/` that a single `node build.mjs` run produced. If you hand-edit CSS inside `dist/`, the browser will refuse to load it.

## 5. Layout

```
src/data/site.json       business details, hours, categories (edit this)
src/data/services.json   29 services: names, Marathi names, documents, sections (edit this)
src/data/services.mr.json  the same 29 services in Marathi, keyed by slug (edit it together with services.json)
src/styles.css           all styles (inlined into each page)
src/app.js               progressive enhancement (no innerHTML, so it is Trusted-Types safe)
src/galaxy.js, .css      the home-page 3D service galaxy (hashed files under assets/, home page only)
src/static/              og.png, icons, favicon.ico (from tools/make-images.mjs)
src/brand/               logo-original.png (from the old site); logo.png + logo-mark.png and src/static/logo/ + src/data/logo.json are generated by tools/make-logo.mjs
src/banners-src/         banner originals (PNG); src/static/banners/ + src/data/banners.json are generated from them
build.mjs                generator → dist/
serve.mjs                local preview with the real headers, redirects and compression
tools/check.mjs          pre-launch checks
tools/import-old-content.py, tools/old-site-services.json   one-time import from the old site
```
