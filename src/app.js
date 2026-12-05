// Tuljabhavani Enterprises — progressive enhancement only. Every page works without this file.
// No innerHTML / eval anywhere, so the site can run under a strict CSP with Trusted Types.
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
  const matches = (hay, q) => norm(q).split(/\s+/).filter(Boolean).every((t) => hay.includes(t));
  const site = JSON.parse(($("#site-data") || {}).textContent || "{}");

  /* ---------- larger text ---------- */
  const big = $("#textsize");
  const applyBig = (on) => {
    document.documentElement.classList.toggle("lg", on);
    if (big) big.setAttribute("aria-pressed", String(on));
  };
  applyBig(store.get("tje-lg") === "1");
  big && big.addEventListener("click", () => {
    const on = !document.documentElement.classList.contains("lg");
    applyBig(on);
    store.set("tje-lg", on ? "1" : "0");
  });

  /* ---------- open / closed (India time) ---------- */
  const week = site.hours || [];
  if (week.length) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((p) => [p.type, p.value]));
    const today = parts.weekday;
    const mins = (+parts.hour) * 60 + (+parts.minute);
    const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const nice = (t) => {
      const [h, m] = t.split(":").map(Number);
      const hh = ((h + 11) % 12) + 1;
      return hh + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " am" : " pm");
    };
    const idx = week.findIndex((d) => d.day === today);
    const d = week[idx];
    let open = false, text;
    if (d && d.open && mins >= toMin(d.open) && mins < toMin(d.close)) {
      open = true;
      text = "Open now · closes " + nice(d.close);
    } else if (d && d.open && mins < toMin(d.open)) {
      text = "Closed now · opens today at " + nice(d.open);
    } else {
      for (let i = 1; i <= 7; i++) {
        const n = week[(idx + i) % 7];
        if (n.open) { text = "Closed now · opens " + (i === 1 ? "tomorrow" : n.day) + " at " + nice(n.open); break; }
      }
    }
    $$("[data-status]").forEach((el) => {
      el.dataset.open = String(open);
      const span = $("span", el);
      if (span && text) span.textContent = text;
    });
    $$(".hours tr[data-day]").forEach((tr) => tr.classList.toggle("today", tr.dataset.day === today));
  }

  /* ---------- hero finder ---------- */
  const fq = $("#finder-q");
  if (fq) {
    const items = $$("#finder-results li");
    const none = $("#finder-none");
    const run = () => {
      const q = fq.value;
      let shown = 0;
      items.forEach((li) => {
        const ok = q.trim() ? matches(li.dataset.k, q) && shown < 8 : li.dataset.pop === "1" && shown < 6;
        li.hidden = !ok;
        if (ok) shown++;
      });
      if (none) none.hidden = shown > 0;
    };
    fq.addEventListener("input", run);
    fq.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const first = items.find((li) => !li.hidden);
        if (first) { e.preventDefault(); location.href = $("a", first).href; }
      }
    });
    $$("[data-fill]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault(); fq.value = a.dataset.fill; run(); fq.focus();
    }));
    run();
  }

  /* ---------- service desk: category tabs (+ search on /services) ---------- */
  $$("[data-desk]").forEach((desk) => {
    const tablist = $('[role="tablist"]', desk);
    const tabs = $$('[role="tab"]', desk);
    const panels = $$("[data-panel]", desk);
    if (!tablist || !tabs.length) return;
    tablist.hidden = false;
    desk.classList.add("tabbed");
    panels.forEach((p) => {
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", "tab-" + p.dataset.panel);
      p.tabIndex = 0;
    });
    let current = 0;
    const show = (i, user) => {
      current = i;
      tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
      panels.forEach((p, k) => { p.hidden = k !== i; });
      if (user) {
        panels[i].classList.remove("enter");
        requestAnimationFrame(() => panels[i].classList.add("enter"));
      }
    };
    tabs.forEach((t, i) => t.addEventListener("click", () => show(i, true)));
    tablist.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      let n = null;
      if (step) n = (current + step + tabs.length) % tabs.length;
      if (e.key === "Home") n = 0;
      if (e.key === "End") n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); show(n, true); tabs[n].focus(); }
    });
    show(0, false);

    const q = $("[data-q]", desk);
    if (!q) return;
    const count = $("[data-count]", desk);
    const empty = $("[data-empty]", desk);
    const total = $$("[data-svc]", desk).filter((r) => r.closest("[data-panel]").dataset.panel !== "popular").length;
    const run = () => {
      const term = q.value.trim();
      desk.classList.toggle("searching", !!term);
      if (!term) {
        $$("[data-svc]", desk).forEach((r) => { r.hidden = false; });
        show(current, false);
        if (count) count.textContent = `All ${total} services`;
        if (empty) empty.classList.remove("show");
        return;
      }
      let n = 0;
      panels.forEach((p) => {
        if (p.dataset.panel === "popular") { p.hidden = true; return; } // avoid duplicates in results
        let m = 0;
        $$("[data-svc]", p).forEach((r) => { const ok = matches(r.dataset.k, term); r.hidden = !ok; if (ok) m++; });
        p.hidden = m === 0;
        n += m;
      });
      if (count) count.textContent = n ? `${n} matching service${n > 1 ? "s" : ""}` : "";
      if (empty) empty.classList.toggle("show", n === 0);
    };
    q.addEventListener("input", run);
    const pre = new URLSearchParams(location.search).get("q");
    if (pre) q.value = pre;
    run();
  });

  /* ---------- document checklist ---------- */
  const list = $("[data-checklist]");
  if (list) {
    const key = "tje-docs-" + list.dataset.slug;
    const boxes = $$("input[type=checkbox]", list);
    const bar = $(".progress i", list);
    const label = $(".progress-label", list);
    let saved = [];
    try { saved = JSON.parse(store.get(key) || "[]"); } catch { saved = []; }
    boxes.forEach((b, i) => { b.checked = saved.includes(i); });
    const update = () => {
      const done = boxes.filter((b) => b.checked).length;
      bar.style.width = (boxes.length ? (done / boxes.length) * 100 : 0) + "%";
      label.textContent = done === boxes.length
        ? "All " + boxes.length + " documents ready. Bring them to the counter."
        : done + " of " + boxes.length + " ready";
      store.set(key, JSON.stringify(boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0)));
    };
    boxes.forEach((b) => b.addEventListener("change", update));
    update();
    $$("[data-js]", list).forEach((el) => { el.hidden = false; });
    const share = $("[data-share]", list);
    share && share.addEventListener("click", () => {
      const lines = boxes.map((b) => (b.checked ? "✅ " : "⬜ ") + b.closest("label").textContent.trim());
      const msg = `Documents for ${list.dataset.name}\n\n${lines.join("\n")}\n\n${site.name}, Worli · Call/WhatsApp ${site.phone}\n${location.href}`;
      window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener");
    });
    const print = $("[data-print]", list);
    print && print.addEventListener("click", () => window.print());
    const reset = $("[data-reset]", list);
    reset && reset.addEventListener("click", () => { boxes.forEach((b) => { b.checked = false; }); update(); });
  }

  /* ---------- enquiry / service request form ---------- */
  // Name, contact number and service are required. With a backend (data-endpoint: tools/request-backend) the
  // request is posted there and arrives on the owner's WhatsApp by itself; the visitor stays here and needs no
  // WhatsApp. Without one, it is written into a WhatsApp (or SMS) message to the centre and the visitor taps Send.
  // The contact number is in the request either way, so the centre can call back on the right number.
  $$("[data-enquiry]").forEach((form) => {
    const msg = $("[data-form-msg]", form);
    const field = (n) => form.elements.namedItem(n);
    const endpoint = form.hasAttribute("data-endpoint") ? form.getAttribute("action") : "";
    const note0 = msg ? Array.from(msg.childNodes, (n) => n.cloneNode(true)) : []; // the note has a Call link: keep it to restore
    const restoreNote = () => msg && msg.replaceChildren(...note0.map((n) => n.cloneNode(true)));
    const setErr = (el, text) => {
      el.setAttribute("aria-invalid", text ? "true" : "false");
      const e = $("#" + el.getAttribute("aria-describedby").split(" ")[0]);
      if (e) e.textContent = text || "";
    };
    const digitsOf = (v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    const problems = () => [
      [field("name"), field("name").value.trim() ? "" : "Please enter your name."],
      [field("phone"), /^[6-9]\d{9}$/.test(digitsOf(field("phone").value)) ? "" : "Enter a 10-digit mobile number."],
      [field("service"), field("service").value ? "" : "Please choose the service you need."],
    ];
    // Once a field has shown an error, clear it as soon as the visitor fixes it (a <select> fires "input" too).
    form.addEventListener("input", (e) => {
      const hit = problems().find(([el]) => el === e.target);
      if (hit && e.target.getAttribute("aria-invalid") === "true" && !hit[1]) setErr(e.target, "");
    });
    const send = (via) => {
      let bad = null;
      problems().forEach(([el, text]) => { setErr(el, text); if (text && !bad) bad = el; });
      if (bad) { bad.focus(); return; }
      const note = field("text").value.trim();
      const text = [
        `Hello ${site.name}, I want to request a service.`,
        `Service needed: ${field("service").value}`,
        `Name: ${field("name").value.trim()}`,
        `Contact number: ${digitsOf(field("phone").value)}`,
        note ? `Message: ${note}` : "",
      ].filter(Boolean).join("\n");
      if (endpoint) { post(text); return; }
      if (via === "sms") {
        // "?&body=" is the form both Android and iPhone messages apps read.
        location.href = `sms:${site.tel}?&body=${encodeURIComponent(text)}`;
        if (msg) msg.textContent = "Opening your messages app… Tap Send there. If nothing happens, call us on " + site.phone + ".";
        return;
      }
      const url = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
      // Not the "noopener" feature: with it window.open always returns null, and the fallback would open WhatsApp twice.
      const w = window.open(url, "_blank");
      if (w) w.opener = null; else location.href = url; // popup blocked: go in this tab
      if (msg) msg.textContent = "Opening WhatsApp… Tap Send there. If nothing happens, call us on " + site.phone + ".";
    };
    // Backend mode: post, then show "Request sent" in place of the form. If it fails, offer WhatsApp and Call.
    const btn = $("[data-submit]", form), btnT = $("[data-submit-t]", form);
    const fallback = $("[data-fallback]", form), fallbackWa = $("[data-fallback-wa]", form);
    const sent = form.nextElementSibling && form.nextElementSibling.matches("[data-sent]") ? form.nextElementSibling : null;
    let busy = false;
    const post = async (text) => {
      if (busy) return;
      busy = true;
      btn.disabled = true; btn.setAttribute("aria-busy", "true"); btnT.textContent = "Sending…";
      if (fallback) fallback.hidden = true;
      if (msg) msg.textContent = "Sending your request…";
      const name = field("name").value.trim(), phone = digitsOf(field("phone").value), service = field("service").value;
      const body = new URLSearchParams({ name, phone, service, text: field("text").value.trim(), page: location.pathname, website: field("website") ? field("website").value : "", js: "1" });
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 25000);
      let res = null;
      try { res = await (await fetch(endpoint, { method: "POST", body, signal: ctl.signal })).json(); } catch (_) { res = null; }
      clearTimeout(timer);
      busy = false; btn.disabled = false; btn.removeAttribute("aria-busy"); btnT.textContent = "Submit request";
      if (res && res.ok && sent) {
        $("[data-sent-t]", sent).textContent = `Thank you, ${name}. We have received your request for ${service} and will call you on ${phone.slice(0, 5)} ${phone.slice(5)} soon.` + (res.ref ? ` Your reference is ${res.ref}.` : "");
        form.hidden = true; sent.hidden = false; sent.focus();
        return;
      }
      if (res && res.error === "invalid" && Array.isArray(res.fields)) {
        problems().forEach(([el, t]) => { if (res.fields.includes(el.name)) setErr(el, t || "Please check this."); });
        if (msg) msg.textContent = "Please check the fields marked in red.";
        return;
      }
      if (msg) msg.textContent = res && res.error === "rate"
        ? "You have already sent a few requests. We have them and will call you soon. If it is urgent, please call us."
        : "Sorry, your request could not be sent just now. Please try again, or send it on WhatsApp or call us.";
      if (fallbackWa) fallbackWa.href = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
      if (fallback) fallback.hidden = false;
    };
    const again = sent && $("[data-again]", sent);
    if (again) again.addEventListener("click", () => {
      field("text").value = "";
      restoreNote();
      sent.hidden = true; form.hidden = false; field("name").focus();
    });
    form.addEventListener("submit", (e) => { e.preventDefault(); send("wa"); });
    const sms = $("[data-sms]", form);
    if (sms) { sms.hidden = false; sms.addEventListener("click", () => send("sms")); }
  });

  /* ---------- trust numbers: count up once when they scroll into view ---------- */
  // The real figure is already in the HTML (for search engines, no-JS and reduced motion); this only animates it.
  const stats = $$("[data-stat]");
  if (stats.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const fmt = new Intl.NumberFormat("en-IN");
    const count = (el) => {
      const end = Number(el.dataset.stat), suffix = el.dataset.suffix || "", dur = end > 100 ? 1600 : 1000;
      let t0 = null, done = false;
      // Always land on the real figure, even if animation frames are paused or throttled
      // (background tab, battery saver, search-engine renderers that only advance timers).
      const finish = () => { done = true; el.textContent = fmt.format(end) + suffix; };
      const step = (t) => {
        if (done) return;
        if (t0 === null) t0 = t;
        const p = Math.min(1, (t - t0) / dur), eased = 1 - Math.pow(1 - p, 3);
        if (p >= 1) return finish();
        el.textContent = fmt.format(Math.round(end * eased)) + suffix;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(finish, dur + 250);
    };
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      count(en.target);
    }), { threshold: 0.5 });
    stats.forEach((el) => io.observe(el));
  }

  /* ---------- "All services" board on service pages ---------- */
  // Scrolls upward without end, like the notice boards on government sites. The links are already
  // in the HTML (a plain scrolling box without JS); this adds a hidden second copy for a seamless
  // loop and moves the pair. Mouse hover, keyboard focus or the Pause button stop it (WCAG 2.2.2).
  // With reduced motion it still moves, more slowly, like the globe on the home page.
  $$("[data-tick]").forEach((box) => {
    const view = $(".tick-view", box), list = $("ul", view), btn = $("[data-tick-play]", box);
    const items = Array.from(list.children);
    if (!btn || items.length < 4 || !("IntersectionObserver" in window)) return;
    const slow = window.matchMedia("(prefers-reduced-motion: reduce)");
    let ready = false, seen = false, hover = false, focus = false, paused = false;
    let pos = 0, loop = 1, last = 0, raf = 0;
    const place = () => { list.style.transform = `translate3d(0,${-pos}px,0)`; };
    const measure = () => { loop = list.children[items.length].offsetTop - items[0].offsetTop || 1; };
    const moving = () => seen && !hover && !focus && !paused && !document.hidden;
    const frame = (t) => {
      raf = 0;
      if (!moving()) { last = 0; return; }
      pos += (last ? Math.min(t - last, 50) : 0) * (slow.matches ? 0.018 : 0.03); // px per ms
      last = t;
      if (pos >= loop) pos -= loop; else if (pos < 0) pos += loop;
      place();
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      if (moving()) { if (!raf) raf = requestAnimationFrame(frame); return; }
      if (raf) cancelAnimationFrame(raf);
      raf = 0; last = 0;
    };
    const setup = () => {
      ready = true;
      items.forEach((li) => {
        const copy = li.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        $$("a", copy).forEach((a) => { a.tabIndex = -1; });
        list.append(copy);
      });
      box.classList.add("is-live");
      view.scrollTop = 0;
      btn.hidden = false;
      measure();
    };
    // Only runs while on screen; the copy is made the first time it shows (the hidden board never pays).
    new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      if (seen && !ready) setup();
      sync();
    }).observe(view);
    view.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; sync(); } });
    view.addEventListener("pointerleave", () => { hover = false; sync(); });
    // Tabbing in: stop, and bring the focused link fully into view (the browser would scroll the box instead).
    view.addEventListener("focusin", (e) => {
      focus = true; sync();
      const li = e.target.closest("li");
      if (!li || !ready) return;
      view.scrollTop = 0;
      const top = li.offsetTop - items[0].offsetTop, h = li.offsetHeight, room = view.clientHeight, pad = 22;
      if (top - pos < pad) pos = Math.max(0, top - pad);
      else if (top + h - pos > room - pad) pos = top + h - room + pad;
      place();
    });
    view.addEventListener("focusout", (e) => { if (!view.contains(e.relatedTarget)) { focus = false; sync(); } });
    btn.addEventListener("click", () => {
      paused = !paused;
      btn.toggleAttribute("data-paused", paused);
      $("[data-tick-t]", btn).textContent = paused ? "Play" : "Pause";
      sync();
    });
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("resize", () => { if (ready) { measure(); pos %= loop; place(); } });
  });

  /* ---------- map facade (no Google requests until asked) ---------- */
  $$("[data-map]").forEach((btn) => btn.addEventListener("click", () => {
    const box = btn.closest(".map");
    const f = document.createElement("iframe");
    f.src = btn.dataset.map;
    f.title = "Map showing " + site.name + " in Worli";
    f.loading = "lazy";
    f.referrerPolicy = "no-referrer-when-downgrade";
    f.allowFullscreen = true;
    box.replaceChildren(f);
  }));
})();
