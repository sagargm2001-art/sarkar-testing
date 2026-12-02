// Tuljabhavani Enterprises: the 3D service galaxy on the home page.
// Progressive enhancement only: without this file the section is a grid of links. No libraries and no
// innerHTML (Trusted Types): the markup comes from build.mjs; this file positions it and fills the panel.
(() => {
  "use strict";
  const stage = document.querySelector("[data-galaxy]");
  if (!stage || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
  const sec = stage.closest(".gx");
  const $ = (s, r = sec) => r.querySelector(s);
  const items = Array.from(stage.querySelectorAll(".gx-item"));
  const cards = items.map((li) => $(".gx-card", li));
  const N = items.length;
  const cat = items.map((li) => li.dataset.c);
  const json = (id) => { try { return JSON.parse(document.getElementById(id).textContent); } catch { return {}; } };
  const data = json("galaxy-data"), site = json("site-data");
  const reduceQ = matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = reduceQ.matches;
  const panel = $(".gx-panel");
  const P = (k) => $(`[data-p="${k}"]`, panel);
  const chips = Array.from(sec.querySelectorAll(".gx-chip"));
  const RGB = { cert: "255,154,77", biz: "95,211,138", legal: "143,182,255", id: "196,161,255", other: "90,209,220" };
  const hue = (c, a) => `rgba(${RGB[c] || "255,255,255"},${a})`;

  /* ---------- rotation maths: one 3x3 matrix (row-major), turned in view space ---------- */
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return r; };
  const rot = (x, y, z, t) => { const c = Math.cos(t), s = Math.sin(t), C = 1 - c; return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const ap = (p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]];
  let yaw = 0, pitch = 0, turns = 0;
  const turn = (x, y, z, t) => {
    if (!t) return;
    M = mul(rot(x, y, z, t), M);
    yaw += y * t; pitch += x * t;
    if (++turns % 240 === 0) { // re-orthonormalise so thousands of small turns never skew the globe
      const a = unit(M.slice(0, 3)), b0 = M.slice(3, 6), d = dot(a, b0), b = unit([b0[0] - d * a[0], b0[1] - d * a[1], b0[2] - d * a[2]]);
      M = [...a, ...b, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    }
  };

  /* ---------- places: a Fibonacci sphere, each category gathered into its own patch ---------- */
  const fib = Array.from({ length: N }, (_, i) => { const y = 1 - ((i + 0.5) * 2) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [Math.cos(t) * r, y, Math.sin(t) * r]; });
  const ANCHOR = { cert: [0, 0.1, 1], legal: [0, -0.15, -1], biz: [1, 0.5, -0.15], id: [-1, 0.5, -0.15], other: [0, -1, 0.25] };
  const room = {};
  cat.forEach((c) => { room[c] = (room[c] || 0) + 1; });
  const pairs = [];
  fib.forEach((p, i) => Object.keys(room).forEach((c) => pairs.push([dot(p, unit(ANCHOR[c] || [0, 0, 1])), i, c])));
  pairs.sort((a, b) => b[0] - a[0]);
  const taken = new Set(), slots = {};
  for (const [, i, c] of pairs) if (!taken.has(i) && room[c] > 0) { taken.add(i); room[c]--; (slots[c] = slots[c] || []).push(fib[i]); }
  const base = cat.map((c) => slots[c].shift());
  // constellation lines: each service to its nearest neighbours
  const edges = [];
  base.forEach((p, i) => base.map((q, j) => [dot(p, q), j]).filter(([, j]) => j !== i).sort((a, b) => b[0] - a[0]).slice(0, 2)
    .forEach(([, j]) => { if (!edges.some(([a, b]) => a === j && b === i)) edges.push([i, j]); }));
  // faint globe wireframe: 5 parallels + 6 meridians
  const RINGS = [];
  const ring = (f) => Array.from({ length: 49 }, (_, k) => f((k / 48) * 2 * Math.PI));
  [-60, -30, 0, 30, 60].forEach((d) => { const y = Math.sin((d * Math.PI) / 180), r = Math.cos((d * Math.PI) / 180); RINGS.push(ring((t) => [Math.cos(t) * r, y, Math.sin(t) * r])); });
  for (let m = 0; m < 6; m++) { const L = (m * Math.PI) / 6; RINGS.push(ring((t) => [Math.cos(t) * Math.cos(L), Math.sin(t), Math.cos(t) * Math.sin(L)])); }

  /* ---------- layout ---------- */
  const F = 2.6, PMIN = F / (F + 1), PMAX = F / (F - 1);
  let W = 0, H = 0, RX = 1, RY = 1, dpr = 1;
  const lines = document.createElement("canvas");
  lines.className = "gx-lines";
  lines.setAttribute("aria-hidden", "true");
  stage.prepend(lines);
  const g = lines.getContext("2d");
  const sky = document.createElement("canvas");
  sky.className = "gx-sky";
  sky.setAttribute("aria-hidden", "true");
  sec.prepend(sky);
  const measure = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    const cw = parseFloat(getComputedStyle(sec).getPropertyValue("--cw")) || 150;
    RY = Math.max(60, (H / 2 - 30) / 1.085);
    RX = Math.max(60, Math.min((W / 2 - cw * 0.4 - 6) / 1.085, RY * 1.45));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    lines.width = Math.round(W * dpr); lines.height = Math.round(H * dpr);
  };
  const drawSky = () => {
    const w = sec.clientWidth + 80, h = sec.clientHeight + 80, r = Math.min(1.5, window.devicePixelRatio || 1);
    sky.width = Math.round(w * r); sky.height = Math.round(h * r);
    const x = sky.getContext("2d");
    x.scale(r, r);
    let seed = 20150; // same sky every visit
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0, n = Math.round((w * h) / 3600); i < n; i++) {
      const px = rnd() * w, py = rnd() * h, s = rnd() ** 4 * 1.5 + 0.35, a = 0.3 + rnd() * 0.65, t = rnd();
      const rgb = t < 0.1 ? "255,205,160" : t < 0.2 ? "175,205,255" : "255,255,255";
      if (s > 1.2) { x.fillStyle = `rgba(${rgb},${a * 0.18})`; x.beginPath(); x.arc(px, py, s * 3.2, 0, 6.2832); x.fill(); }
      x.fillStyle = `rgba(${rgb},${a})`; x.beginPath(); x.arc(px, py, s, 0, 6.2832); x.fill();
    }
  };
  const proj = (v, k) => { const p = F / (F - v[2] * k); return [v[0] * RX * k * p, -v[1] * RY * k * p, p]; };

  /* ---------- state ---------- */
  const SPIN = 0.00013, AXIS = unit([0.14, 1, 0]); // about 48 s per turn, on a slightly tilted axis
  const BURST = 1250, STAGGER = 24;
  let burstT0 = -1, spinK = 0, vx = 0, vy = 0, tw = null, idleUntil = 0, hover = -1, focusIn = false, cur = "", openI = -1;
  let dragging = false, moved = false, pid = null, downX = 0, downY = 0, lastX = 0, lastY = 0, lastT = 0;
  const X = new Float32Array(N), Y = new Float32Array(N), T = new Float32Array(N);
  const last = items.map(() => ({ pe: "" }));
  const backOut = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const order = cat.map((_, i) => (i * 11) % N); // burst order, scattered across the categories
  const burstAt = (i, now) => {
    if (reduce) return 1;
    if (burstT0 < 0) return 0;
    const x = (now - burstT0 - order[i] * STAGGER) / BURST;
    return x <= 0 ? 0 : x >= 1 ? 1 : backOut(x);
  };
  const burstAll = (now) => (reduce ? 1 : burstT0 < 0 ? 0 : Math.min(1, 1 - (1 - (now - burstT0) / (BURST + 200)) ** 3));
  const bursting = (now) => !reduce && burstT0 >= 0 && now - burstT0 < BURST + N * STAGGER + 120;

  // bring a view-space direction to the front (0,0,1), eased
  const toFront = (v, dur) => {
    v = unit(v);
    let ax = [v[1], -v[0], 0];
    const l = Math.hypot(ax[0], ax[1]), ang = Math.acos(Math.max(-1, Math.min(1, v[2])));
    if (ang < 0.01) return;
    ax = l < 1e-6 ? [0, 1, 0] : [ax[0] / l, ax[1] / l, 0];
    vx = vy = 0;
    if (reduce) { turn(ax[0], ax[1], ax[2], ang); draw(performance.now()); return; }
    tw = { ax, ang, t0: performance.now(), dur, done: 0 };
    kick();
  };
  const holding = (now) => dragging || tw || hover >= 0 || focusIn || cur || openI >= 0 || now < idleUntil;

  const step = (dt, now) => {
    const want = reduce || holding(now) ? 0 : 1; // stop fast (the card stays under the pointer), start slowly
    spinK += (want - spinK) * Math.min(1, dt / (want ? 900 : 110));
    if (spinK > 0.002) turn(AXIS[0], AXIS[1], AXIS[2], -SPIN * spinK * dt);
    if (!dragging && (vx || vy)) {
      turn(0, 1, 0, vx * dt); turn(1, 0, 0, vy * dt);
      const d = Math.exp(-dt / 420); vx *= d; vy *= d;
      if (Math.abs(vx) + Math.abs(vy) < 2e-6) vx = vy = 0;
    }
    if (tw) {
      const p = Math.min(1, (now - tw.t0) / tw.dur), e = inOut(p);
      turn(tw.ax[0], tw.ax[1], tw.ax[2], (e - tw.done) * tw.ang);
      tw.done = e;
      if (p >= 1) tw = null;
    }
  };

  const draw = (now) => {
    for (let i = 0; i < N; i++) {
      const v = ap(base[i]), b = burstAt(i, now), [x, y, p] = proj(v, b), t = (v[2] + 1) / 2;
      const s = (0.5 + (0.5 * (p - PMIN)) / (PMAX - PMIN)) * (0.35 + 0.65 * Math.min(1, b));
      let o = (0.12 + 0.88 * t ** 1.6) * Math.min(1, b * 2.5);
      if (cur && cat[i] !== cur) o *= 0.3;
      X[i] = x; Y[i] = y; T[i] = t;
      const st = items[i].style;
      st.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      st.opacity = o.toFixed(3);
      st.zIndex = String(1 + Math.round(t * 98));
      const pe = t < 0.3 || b < 0.6 ? "none" : "";
      if (pe !== last[i].pe) { st.pointerEvents = pe; last[i].pe = pe; }
    }
    sky.style.transform = `translate3d(${(Math.sin(yaw * 0.5) * 26).toFixed(1)}px,${Math.max(-24, Math.min(24, pitch * 14)).toFixed(1)}px,0)`;
    lines3d(now);
  };

  const lines3d = (now) => {
    const k = burstAll(now);
    g.setTransform(dpr, 0, 0, dpr, (W / 2) * dpr, (H / 2) * dpr);
    g.clearRect(-W / 2, -H / 2, W, H);
    if (k < 0.01) return;
    const wire = 0.88 * k, front = new Path2D(), back = new Path2D();
    for (const r of RINGS) {
      let px = 0, py = 0, pz = 0;
      r.forEach((pt, n) => {
        const v = ap(pt), [x, y] = proj(v, wire);
        if (n) { const path = pz + v[2] > 0 ? front : back; path.moveTo(px, py); path.lineTo(x, y); }
        px = x; py = y; pz = v[2];
      });
    }
    g.lineWidth = 1;
    g.strokeStyle = "rgba(150,185,255,.07)"; g.stroke(back);
    g.strokeStyle = "rgba(150,185,255,.2)"; g.stroke(front);
    g.lineWidth = 1.3;
    for (const [i, j] of edges) {
      const a = Math.min(T[i], T[j]);
      if (a < 0.4) continue;
      let alpha = ((a - 0.4) / 0.6) * 0.55 * k;
      if (cur && (cat[i] !== cur || cat[j] !== cur)) alpha *= 0.2;
      g.strokeStyle = cat[i] === cat[j] ? hue(cat[i], alpha) : `rgba(255,255,255,${alpha * 0.5})`;
      g.beginPath(); g.moveTo(X[i], Y[i]); g.lineTo(X[j], Y[j]); g.stroke();
    }
    if (hover >= 0 && openI < 0) { // a beam from the core to the service under the pointer
      const gr = g.createLinearGradient(0, 0, X[hover], Y[hover]);
      gr.addColorStop(0, "rgba(255,220,180,0)"); gr.addColorStop(1, hue(cat[hover], 0.95));
      g.strokeStyle = gr; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(X[hover], Y[hover]); g.stroke();
    }
  };

  /* ---------- the loop runs only while the globe is on screen and something moves ---------- */
  let raf = 0, prev = 0, visible = false;
  const active = () => visible && !document.hidden;
  const busy = (now) => dragging || tw || vx || vy || bursting(now) || (!reduce && (spinK > 0.002 || !holding(now))) || now < idleUntil;
  const frame = (now) => {
    raf = 0;
    const dt = prev ? Math.min(48, now - prev) : 16;
    prev = now;
    step(dt, now);
    draw(now);
    if (active() && busy(now)) raf = requestAnimationFrame(frame); else prev = 0;
  };
  function kick() { if (!raf && active()) raf = requestAnimationFrame(frame); }

  /* ---------- detail panel ---------- */
  const open = (i) => {
    const it = (data.items || [])[i] || { d: [], x: 0 }, a = cards[i];
    const name = $("b", a).textContent;
    panel.dataset.c = cat[i];
    P("cat").textContent = (data.cats || {})[cat[i]] || "";
    P("name").textContent = name;
    P("mr").textContent = $("small", a).textContent;
    P("sum").textContent = it.s || "";
    P("docs").replaceChildren(...(it.d || []).map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
    const more = (it.x || 0) - (it.d || []).length;
    P("more").textContent = more > 0 ? `+ ${more} more on the full checklist` : "";
    P("more").hidden = more <= 0;
    P("wa").href = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(`Hello ${site.name}, I need help with ${name}. Please tell me the documents and fee.`)}`;
    P("link").href = a.href;
    openI = i;
    hover = -1;
    panel.hidden = false;
    stage.classList.add("gx-open");
    toFront(ap(base[i]), 800);
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    kick();
  };
  const close = () => {
    if (openI < 0) return;
    const a = cards[openI];
    openI = -1;
    panel.hidden = true;
    stage.classList.remove("gx-open");
    a.focus({ preventScroll: true });
    idleUntil = performance.now() + 1500;
    kick();
  };
  $(".gx-x", panel).addEventListener("click", close);
  panel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const f = Array.from(panel.querySelectorAll("a[href],button")), first = f[0], end = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); end.focus(); }
    else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  });

  /* ---------- cards ---------- */
  cards.forEach((a, i) => {
    a.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return; // new tab etc. still opens the real page
      e.preventDefault();
      if (moved && e.detail) { moved = false; return; } // the end of a drag, not a tap
      open(i);
    });
    a.addEventListener("dragstart", (e) => e.preventDefault());
    a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !dragging) { hover = i; kick(); } });
    a.addEventListener("pointerleave", () => { if (hover === i) { hover = -1; idleUntil = performance.now() + 600; kick(); } });
    a.addEventListener("focus", () => { if (openI < 0 && a.matches(":focus-visible")) toFront(ap(base[i]), 650); });
  });
  stage.addEventListener("focusin", (e) => { focusIn = e.target !== stage && e.target.matches(":focus-visible"); kick(); });
  stage.addEventListener("focusout", (e) => { if (!stage.contains(e.relatedTarget)) { focusIn = false; kick(); } });

  /* ---------- drag / swipe to spin (vertical swipes still scroll the page) ---------- */
  stage.addEventListener("pointerdown", (e) => {
    if (openI >= 0) { if (!panel.contains(e.target)) close(); return; }
    if (e.button) return;
    pid = e.pointerId; downX = lastX = e.clientX; downY = lastY = e.clientY; lastT = e.timeStamp; moved = false; tw = null; vx = vy = 0;
  });
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) < 7) return;
      dragging = moved = true; hover = -1;
      stage.classList.add("gx-drag");
      try { stage.setPointerCapture(pid); } catch { /* ignore */ }
    }
    const k = 1.15 / RY, ay = (e.clientX - lastX) * k, ax = (e.clientY - lastY) * k * (e.pointerType === "touch" ? 0.35 : 1);
    turn(0, 1, 0, ay); turn(1, 0, 0, ax);
    const dt = Math.max(8, e.timeStamp - lastT);
    vx = vx * 0.5 + (ay / dt) * 0.5; vy = vy * 0.5 + (ax / dt) * 0.5;
    lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp;
    kick();
  });
  const release = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("gx-drag");
    setTimeout(() => { moved = false; }, 0);
    if (e.timeStamp - lastT > 90) vx = vy = 0; // the finger stopped before letting go
    idleUntil = performance.now() + 2600;
    kick();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  /* ---------- keyboard: arrows spin the globe; Tab walks the services (each one turns to the front) ---------- */
  stage.tabIndex = 0;
  stage.setAttribute("role", "group");
  stage.setAttribute("aria-roledescription", "3D globe");
  stage.setAttribute("aria-label", `Globe of ${N} services. Arrow keys spin it. Tab moves through the services; Enter opens one.`);
  stage.addEventListener("keydown", (e) => {
    if (e.target !== stage || openI >= 0) return;
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    if (reduce) { turn(0, 1, 0, d[1] * 0.4); turn(1, 0, 0, d[0] * 0.4); draw(performance.now()); return; }
    vx += d[1] * 0.0013; vy += d[0] * 0.0013; idleUntil = performance.now() + 2600;
    kick();
  });

  /* ---------- category chips ---------- */
  chips.forEach((b) => b.addEventListener("click", () => {
    cur = b.dataset.cat || "";
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
    if (cur) {
      stage.dataset.cat = cur;
      const v = [0, 0, 0];
      base.forEach((p, i) => { if (cat[i] === cur) { const w = ap(p); v[0] += w[0]; v[1] += w[1]; v[2] += w[2]; } });
      toFront(v, 1000);
    } else {
      delete stage.dataset.cat;
      idleUntil = performance.now() + 800;
    }
    kick();
    if (reduce) draw(performance.now());
  }));

  /* ---------- start ---------- */
  stage.classList.add("gx-on");
  sec.querySelectorAll("[data-js]").forEach((el) => { el.hidden = false; });
  if (matchMedia("(pointer: coarse)").matches) { const h = $("[data-hint]"); if (h) h.textContent = "Swipe to spin · tap a service"; }
  measure();
  drawSky();
  draw(performance.now());
  new ResizeObserver(() => { measure(); draw(performance.now()); }).observe(stage);
  new ResizeObserver(drawSky).observe(sec);
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && burstT0 < 0 && en.intersectionRatio >= 0.25) burstT0 = performance.now();
    kick();
  }, { threshold: [0, 0.25, 0.5] }).observe(stage);
  document.addEventListener("visibilitychange", kick);
  reduceQ.addEventListener && reduceQ.addEventListener("change", (e) => { reduce = e.matches; draw(performance.now()); kick(); });
})();
