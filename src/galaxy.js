// Tuljabhavani Enterprises: the 3D service galaxy, the first thing on the home page.
// Progressive enhancement only: without this file the section is a grid of links. No libraries and no
// innerHTML (Trusted Types): the markup comes from build.mjs; this file positions it, draws the planet and fills the panel.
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
  const core = $(".gx-core", stage);
  const playBtn = $("[data-play]");
  const RGB = { cert: "255,154,77", biz: "95,211,138", legal: "143,182,255", id: "196,161,255", other: "90,209,220" };
  const hue = (c, a) => `rgba(${RGB[c] || "255,255,255"},${a})`;
  const TRI = ["255,153,51", "236,242,255", "70,205,105"]; // saffron, white, green: the planet's bands and its three orbits
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  /* ---------- rotation maths: 3x3 matrices (row-major). M is the spin; V adds the lean toward the pointer ---------- */
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1], V = M;
  const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return r; };
  const rot = (x, y, z, t) => { const c = Math.cos(t), s = Math.sin(t), C = 1 - c; return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const apply = (A, p) => [A[0] * p[0] + A[1] * p[1] + A[2] * p[2], A[3] * p[0] + A[4] * p[1] + A[5] * p[2], A[6] * p[0] + A[7] * p[1] + A[8] * p[2]];
  const ap = (p) => apply(M, p); // where a point is on the globe (used to turn things to the front)
  const vp = (p) => apply(V, p); // where it is drawn
  let yaw = 0, pitch = 0, turns = 0;
  const turn = (x, y, z, t) => {
    if (!t) return;
    M = mul(rot(x, y, z, t), M);
    yaw += y * t; pitch += x * t;
    if (++turns % 240 === 0) { // re-orthonormalise so thousands of small turns never skew the globe
      const a = unit(M.slice(0, 3)), b0 = M.slice(3, 6), d = dot(a, b0), b = unit([b0[0] - d * a[0], b0[1] - d * a[1], b0[2] - d * a[2]]);
      M = [...a, ...b, ...cross(a, b)];
    }
  };

  /* ---------- places: a Fibonacci sphere, each category gathered into its own patch ---------- */
  const fibo = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) * 2) / n, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [Math.cos(t) * r, y, Math.sin(t) * r]; });
  const fib = fibo(N);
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
  // three tilted orbits around the planet, each with a comet riding it
  const ORBITS = [
    { n: [0.3, 1, 0.1], r: 1.12, w: 0.00055, ph: 0.4, c: 0 },
    { n: [-0.6, 0.85, -0.35], r: 1.2, w: -0.00042, ph: 2.6, c: 1 },
    { n: [0.15, 0.5, -1], r: 1.06, w: 0.00047, ph: 4.4, c: 2 },
  ].map((o) => {
    const n = unit(o.n), u = unit(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), v = cross(n, u);
    const at = (t) => { const c = Math.cos(t) * o.r, s = Math.sin(t) * o.r; return [c * u[0] + s * v[0], c * u[1] + s * v[1], c * u[2] + s * v[2]]; };
    return { ...o, at, ring: Array.from({ length: 97 }, (_, k) => at((k / 96) * TAU)) };
  });

  /* ---------- layout ---------- */
  const F = 2.6, PMIN = F / (F + 1), PMAX = F / (F - 1), DOT_R = 0.8;
  let W = 0, H = 0, RX = 1, RY = 1, RU = 1, coreR = 40, dpr = 1, dots = [], stars = [];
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
    const css = getComputedStyle(sec), cw = parseFloat(css.getPropertyValue("--cw")) || 150;
    coreR = (parseFloat(css.getPropertyValue("--core")) || 80) / 2;
    RY = Math.max(60, (H / 2 - 30) / 1.085);
    RX = Math.max(60, Math.min((W / 2 - cw * 0.4 - 6) / 1.085, RY * 1.45));
    RU = Math.min(RX * 1.05, RY); // the planet and its orbits stay round; the cards spread wider
    dpr = Math.min(2, window.devicePixelRatio || 1);
    lines.width = Math.round(W * dpr); lines.height = Math.round(H * dpr);
    const n = W < 600 ? 320 : W < 960 ? 440 : 580;
    if (dots.length !== n) dots = fibo(n).map((p) => [...p, p[1] > 0.36 ? 0 : p[1] < -0.36 ? 2 : 1]); // tricolour bands
    let seed = 1947;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    stars = Array.from({ length: Math.round(clamp((W * H) / 14000, 14, 40)) }, () => [rnd() * W - W / 2, rnd() * H - H / 2, 0.6 + rnd() * 1.3, rnd() * TAU, 0.0006 + rnd() * 0.0016, rnd() < 0.2 ? "255,214,170" : "235,242,255"]);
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
      if (s > 1.2) { x.fillStyle = `rgba(${rgb},${a * 0.18})`; x.beginPath(); x.arc(px, py, s * 3.2, 0, TAU); x.fill(); }
      x.fillStyle = `rgba(${rgb},${a})`; x.beginPath(); x.arc(px, py, s, 0, TAU); x.fill();
    }
  };
  const proj = (v, k) => { const p = F / (F - v[2] * k); return [v[0] * RX * k * p, -v[1] * RY * k * p, p]; }; // cards
  const projU = (v, k) => { const p = F / (F - v[2] * k); return [v[0] * RU * k * p, -v[1] * RU * k * p, p]; }; // planet, orbits

  /* ---------- state ---------- */
  // About 30 s per turn on a slightly tilted axis. With reduced motion it still turns, but slower and without the
  // burst, shockwaves, lean, shooting stars and scroll push; Pause stops everything.
  const SPIN = 0.00021, AXIS = unit([0.14, 1, 0]);
  const BURST = 1250, STAGGER = 24, IMPLODE = 320;
  let paused = false, clock = 0, spinDir = -1, spinK = 0, vx = 0, vy = 0, tw = null, boostAt = 0;
  let burstT0 = -1, implodeT0 = -1, hover = -1, focusIn = false, cur = "", openI = -1;
  let tiltX = 0, tiltY = 0, tgtX = 0, tgtY = 0, settling = false;
  let dragging = false, moved = false, pid = null, downX = 0, downY = 0, lastX = 0, lastY = 0, lastT = 0;
  const X = new Float32Array(N), Y = new Float32Array(N), T = new Float32Array(N), pop = new Float32Array(N);
  const last = items.map(() => ({ pe: "" }));
  const pulses = [], shooters = [], shocks = [];
  let nextPulse = 900, nextShoot = 2600, nextPing = 3400;
  const backOut = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const order = cat.map((_, i) => (i * 11) % N); // burst order, scattered across the categories
  const imploding = (now) => burstT0 >= 0 && now < burstT0;
  const burstAt = (i, now) => {
    if (reduce) return 1;
    if (burstT0 < 0) return 0;
    if (imploding(now)) return 1 - Math.min(1, (now - implodeT0) / IMPLODE) ** 3; // pulled back into the core
    const x = (now - burstT0 - order[i] * STAGGER) / BURST;
    return x <= 0 ? 0 : x >= 1 ? 1 : backOut(x);
  };
  const burstAll = (now) => {
    if (reduce) return 1;
    if (burstT0 < 0) return 0;
    if (imploding(now)) return 1 - Math.min(1, (now - implodeT0) / IMPLODE) ** 2;
    return Math.min(1, 1 - (1 - (now - burstT0) / (BURST + 200)) ** 3);
  };
  const bursting = (now) => !reduce && burstT0 >= 0 && now - burstT0 < BURST + N * STAGGER + 120;

  // bring a direction on the globe to the front (0,0,1), eased
  const toFront = (v, dur) => {
    v = unit(v);
    let ax = [v[1], -v[0], 0];
    const l = Math.hypot(ax[0], ax[1]), ang = Math.acos(clamp(v[2], -1, 1));
    if (ang < 0.01) return;
    ax = l < 1e-6 ? [0, 1, 0] : [ax[0] / l, ax[1] / l, 0];
    vx = vy = 0;
    if (reduce) { turn(ax[0], ax[1], ax[2], ang); draw(performance.now()); return; }
    tw = { ax, ang, t0: performance.now(), dur, done: 0 };
    kick();
  };

  /* ---------- decorations: they run on their own clock, so Pause freezes them too ---------- */
  const spawnPulse = () => {
    if (pulses.length >= 8 || openI >= 0) return;
    const ok = [];
    edges.forEach(([i, j], n) => { if (T[i] > 0.5 && T[j] > 0.5 && (!cur || (cat[i] === cur && cat[j] === cur))) ok.push(n); });
    if (ok.length) pulses.push({ e: ok[(Math.random() * ok.length) | 0], t: 0, dur: 700 + Math.random() * 700, rev: Math.random() < 0.5 });
  };
  const spawnShooter = () => {
    const left = Math.random() < 0.5, a = (0.16 + Math.random() * 0.2) * Math.PI;
    shooters.push({ x: (left ? -1 : 1) * W * (0.2 + Math.random() * 0.3), y: -H / 2 + Math.random() * H * 0.3, dx: (left ? 1 : -1) * Math.cos(a), dy: Math.sin(a), len: 90 + Math.random() * 110, v: 0.45 + Math.random() * 0.3, t: 0, dur: 900 + Math.random() * 400 });
  };
  const ping = (now) => { // the service nearest the front sends out a ring
    if (hover >= 0 || dragging || openI >= 0 || bursting(now)) return;
    let best = -1;
    for (let i = 0; i < N; i++) if ((!cur || cat[i] === cur) && T[i] > 0.82 && (best < 0 || T[i] > T[best])) best = i;
    if (best < 0) return;
    const a = cards[best];
    a.classList.remove("gx-ping");
    void a.offsetWidth; // restart the animation
    a.classList.add("gx-ping");
  };

  const step = (dt, now) => {
    const run = !paused;
    if (run) clock += dt;
    // the spin never stops on its own: it only slows down while you point at, read or drag something
    const want = !run || dragging || tw ? 0 : hover >= 0 ? 0.15 : openI >= 0 ? 0.3 : focusIn ? 0.12 : 1;
    spinK += (want - spinK) * Math.min(1, dt / (want > spinK ? 900 : 140));
    if (Math.abs(want - spinK) < 0.001) spinK = want;
    if (spinK > 0.001) turn(AXIS[0], AXIS[1], AXIS[2], SPIN * (reduce ? 0.55 : 1) * spinDir * spinK * dt);
    if (boostAt && now >= boostAt) { boostAt = 0; vx += spinDir * 0.0024; } // the burst flings the globe round
    if (!dragging && (vx || vy)) {
      turn(0, 1, 0, vx * dt); turn(1, 0, 0, vy * dt);
      const d = Math.exp(-dt / 480); vx *= d; vy *= d;
      if (Math.abs(vx) + Math.abs(vy) < 2e-6) vx = vy = 0;
    }
    if (tw) {
      const p = Math.min(1, (now - tw.t0) / tw.dur), e = inOut(p);
      turn(tw.ax[0], tw.ax[1], tw.ax[2], (e - tw.done) * tw.ang);
      tw.done = e;
      if (p >= 1) tw = null;
    }
    // lean toward the pointer
    const tk = Math.min(1, dt / 420);
    tiltX += (tgtX - tiltX) * tk; tiltY += (tgtY - tiltY) * tk;
    if (Math.abs(tgtX - tiltX) + Math.abs(tgtY - tiltY) < 1e-4) { tiltX = tgtX; tiltY = tgtY; }
    let still = spinK === want && tiltX === tgtX && tiltY === tgtY;
    for (let i = 0; i < N; i++) {
      const goal = i === hover ? 1 : 0;
      if (pop[i] === goal) continue;
      pop[i] += (goal - pop[i]) * Math.min(1, dt / 120);
      if (Math.abs(goal - pop[i]) < 0.003) pop[i] = goal; else still = false;
    }
    settling = !still;
    if (!run) return;
    for (let i = pulses.length - 1; i >= 0; i--) if ((pulses[i].t += dt / pulses[i].dur) >= 1) pulses.splice(i, 1);
    if (clock >= nextPulse) { nextPulse = clock + 220 + Math.random() * 380; spawnPulse(); }
    for (let i = shooters.length - 1; i >= 0; i--) if ((shooters[i].t += dt / shooters[i].dur) >= 1) shooters.splice(i, 1);
    if (clock >= nextShoot) { nextShoot = clock + 3800 + Math.random() * 5200; if (!reduce) spawnShooter(); }
    if (clock >= nextPing) { nextPing = clock + 5200; ping(now); }
  };

  const draw = (now) => {
    V = tiltX || tiltY ? mul(mul(rot(0, 1, 0, tiltX), rot(1, 0, 0, tiltY)), M) : M;
    for (let i = 0; i < N; i++) {
      const v = vp(base[i]), b = burstAt(i, now), [x, y, p] = proj(v, b), t = (v[2] + 1) / 2, h = pop[i], seen = Math.min(1, b * 2.5);
      const s = (0.5 + (0.5 * (p - PMIN)) / (PMAX - PMIN)) * (0.35 + 0.65 * Math.min(1, b)) * (1 + 0.16 * h);
      let o = (0.12 + 0.88 * t ** 1.6) * seen;
      o += (seen - o) * h;
      if (cur && cat[i] !== cur) o *= 0.3;
      X[i] = x; Y[i] = y; T[i] = t;
      const st = items[i].style;
      st.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      st.opacity = o.toFixed(3);
      st.zIndex = String(h > 0.01 ? 110 : 1 + Math.round(t * 98));
      const pe = t < 0.3 || b < 0.6 ? "none" : "";
      if (pe !== last[i].pe) { st.pointerEvents = pe; last[i].pe = pe; }
    }
    sky.style.transform = `translate3d(${(Math.sin(yaw * 0.5) * 24 + tiltX * 60).toFixed(1)}px,${(clamp(pitch * 14, -24, 24) + tiltY * 50).toFixed(1)}px,0)`;
    paint(now);
  };

  /* ---------- the canvas: twinkles, shooting stars, the dotted planet, orbits, lines, pulses, shockwaves ---------- */
  const paint = (now) => {
    const k = burstAll(now);
    g.setTransform(dpr, 0, 0, dpr, (W / 2) * dpr, (H / 2) * dpr);
    g.clearRect(-W / 2, -H / 2, W, H);
    for (const [sx, sy, sr, ph, sp, rgb] of stars) {
      const tw2 = (0.5 + 0.5 * Math.sin(clock * sp + ph)) ** 3, a = 0.12 + 0.8 * tw2;
      g.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
      g.beginPath(); g.arc(sx, sy, sr * (0.7 + 0.5 * tw2), 0, TAU); g.fill();
      if (tw2 > 0.55) { // a four-point glint at its brightest
        const L = sr * 5 * tw2;
        g.strokeStyle = `rgba(${rgb},${(a * 0.55).toFixed(3)})`; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(sx - L, sy); g.lineTo(sx + L, sy); g.moveTo(sx, sy - L); g.lineTo(sx, sy + L); g.stroke();
      }
    }
    for (const s of shooters) {
      const d = s.v * s.t * s.dur, hx = s.x + s.dx * d, hy = s.y + s.dy * d, L = s.len * Math.min(1, s.t * 4), fade = s.t > 0.7 ? (1 - s.t) / 0.3 : 1;
      const gr = g.createLinearGradient(hx, hy, hx - s.dx * L, hy - s.dy * L);
      gr.addColorStop(0, `rgba(255,255,255,${(0.9 * fade).toFixed(3)})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.strokeStyle = gr; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - s.dx * L, hy - s.dy * L); g.stroke();
    }
    if (k > 0.01) { planet(k); links(k); }
    for (let n = shocks.length - 1; n >= 0; n--) { // the burst's shockwave: three rings, one per tricolour band
      const p = (now - shocks[n]) / 950;
      if (p >= 1) { shocks.splice(n, 1); continue; }
      for (let c = 0; c < 3; c++) {
        const q = p - c * 0.09;
        if (q <= 0) continue;
        const r = coreR + (Math.max(RX, RY) * 1.3 - coreR) * (1 - (1 - q) ** 3);
        g.strokeStyle = `rgba(${TRI[c]},${(0.75 * (1 - q) ** 1.5).toFixed(3)})`; g.lineWidth = 3.4 * (1 - q) + 0.4;
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
      }
    }
  };
  const planet = (k) => {
    const rho = DOT_R * k, R = (RU * rho * F) / Math.sqrt(F * F - rho * rho); // the sphere's outline under perspective
    const atm = g.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.35);
    atm.addColorStop(0, "rgba(80,120,255,.14)"); atm.addColorStop(0.72, "rgba(70,110,240,.07)"); atm.addColorStop(1, "rgba(70,110,240,0)");
    g.fillStyle = atm; g.beginPath(); g.arc(0, 0, R * 1.35, 0, TAU); g.fill();
    // orbits: each ring split into the half behind the planet and the half in front
    const rings = ORBITS.map((o) => {
      const front = new Path2D(), back = new Path2D();
      let px = 0, py = 0, pz = 0;
      o.ring.forEach((pt, n) => {
        const v = vp(pt), [x, y] = projU(v, k);
        if (n) { const path = pz + v[2] > 0 ? front : back; path.moveTo(px, py); path.lineTo(x, y); }
        px = x; py = y; pz = v[2];
      });
      const th = o.ph + o.w * clock;
      return { o, front, back, th, z: vp(o.at(th))[2] };
    });
    const comet = ({ o, th }) => {
      const dir = Math.sign(o.w), n = 18;
      let px = 0, py = 0;
      for (let s = 0; s <= n; s++) {
        const v = vp(o.at(th - dir * s * 0.05)), [x, y] = projU(v, k), depth = (v[2] > 0 ? 1 : 0.35) * k;
        if (!s) {
          const hg = g.createRadialGradient(x, y, 0, x, y, 10);
          hg.addColorStop(0, `rgba(255,255,255,${(0.95 * depth).toFixed(3)})`); hg.addColorStop(0.3, `rgba(${TRI[o.c]},${(0.6 * depth).toFixed(3)})`); hg.addColorStop(1, `rgba(${TRI[o.c]},0)`);
          g.fillStyle = hg; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.fill();
        } else {
          g.strokeStyle = `rgba(${TRI[o.c]},${((1 - s / n) * 0.8 * depth).toFixed(3)})`; g.lineWidth = 2.6 * (1 - s / n) + 0.4;
          g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke();
        }
        px = x; py = y;
      }
    };
    g.lineWidth = 1;
    for (const r of rings) { g.strokeStyle = `rgba(${TRI[r.o.c]},${(0.09 * k).toFixed(3)})`; g.stroke(r.back); }
    for (const r of rings) if (r.z <= 0) comet(r);
    // the dotted planet: saffron north, white middle, green south; dots grouped by depth so it takes 12 fills
    const buckets = Array.from({ length: 12 }, () => new Path2D()), ds = clamp(RU / 240, 0.65, 1.15);
    for (const d of dots) {
      const v = vp(d), [x, y, p] = projU(v, rho), z = v[2], r = (z > 0 ? 0.95 + z : 0.75) * ds * p;
      const path = buckets[d[3] * 4 + (z < -0.25 ? 0 : z < 0.15 ? 1 : z < 0.55 ? 2 : 3)];
      path.moveTo(x + r, y); path.arc(x, y, r, 0, TAU);
    }
    const DA = [0.07, 0.17, 0.42, 0.78];
    buckets.forEach((path, n) => { g.fillStyle = `rgba(${TRI[(n / 4) | 0]},${(DA[n % 4] * k).toFixed(3)})`; g.fill(path); });
    g.strokeStyle = `rgba(170,195,255,${(0.2 * k).toFixed(3)})`; g.lineWidth = 1.2;
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
    g.lineWidth = 1.2;
    for (const r of rings) { g.strokeStyle = `rgba(${TRI[r.o.c]},${(0.4 * k).toFixed(3)})`; g.stroke(r.front); }
    for (const r of rings) if (r.z > 0) comet(r);
  };
  const links = (k) => {
    for (const [i, j] of edges) {
      const a = Math.min(T[i], T[j]), lit = hover === i || hover === j;
      if (a < 0.4 && !lit) continue;
      let alpha = lit ? 0.9 * k : ((a - 0.4) / 0.6) * 0.5 * k;
      if (cur && (cat[i] !== cur || cat[j] !== cur)) alpha *= 0.2;
      g.lineWidth = lit ? 2 : 1.3;
      g.strokeStyle = cat[i] === cat[j] ? hue(cat[i], alpha) : `rgba(255,255,255,${alpha * 0.5})`;
      g.beginPath(); g.moveTo(X[i], Y[i]); g.lineTo(X[j], Y[j]); g.stroke();
    }
    for (const q of pulses) { // sparks of light running between neighbouring services
      const [i, j] = edges[q.e], a = q.rev ? j : i, b = q.rev ? i : j, e = q.t * q.t * (3 - 2 * q.t);
      const x = X[a] + (X[b] - X[a]) * e, y = Y[a] + (Y[b] - Y[a]) * e;
      const al = Math.sin(Math.PI * q.t) * clamp((Math.min(T[i], T[j]) - 0.4) / 0.4, 0, 1) * k;
      if (al < 0.02) continue;
      g.fillStyle = hue(cat[a], (0.3 * al).toFixed(3)); g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill();
      g.fillStyle = `rgba(255,255,255,${(0.95 * al).toFixed(3)})`; g.beginPath(); g.arc(x, y, 1.9, 0, TAU); g.fill();
    }
    if (hover >= 0 && openI < 0) { // a beam from the core to the service under the pointer
      const gr = g.createLinearGradient(0, 0, X[hover], Y[hover]);
      gr.addColorStop(0, "rgba(255,220,180,0)"); gr.addColorStop(1, hue(cat[hover], 0.95));
      g.strokeStyle = gr; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(X[hover], Y[hover]); g.stroke();
    }
  };

  /* ---------- the loop runs while the globe is on screen; paused, it stops once everything has settled ---------- */
  let raf = 0, prev = 0, visible = false;
  const active = () => visible && !document.hidden;
  const busy = (now) => !paused || dragging || tw || vx || vy || boostAt || settling || shocks.length || bursting(now);
  const frame = (now) => {
    raf = 0;
    const dt = prev ? Math.min(48, now - prev) : 16;
    prev = now;
    step(dt, now);
    draw(now);
    if (active() && busy(now)) raf = requestAnimationFrame(frame); else prev = 0;
  };
  function kick() { if (!raf && active()) raf = requestAnimationFrame(frame); }

  // tap the core: the services fall back into it and burst out again, with a shockwave and a fling
  const supernova = () => {
    const now = performance.now();
    if (reduce || openI >= 0 || bursting(now)) return;
    implodeT0 = now; burstT0 = now + IMPLODE; boostAt = burstT0;
    shocks.push(burstT0);
    core.classList.remove("gx-boom");
    void core.offsetWidth;
    core.classList.add("gx-boom");
    kick();
  };

  /* ---------- pause / play: stops the spin and every decoration ---------- */
  const setPaused = (p) => {
    paused = p;
    stage.classList.toggle("gx-paused", p);
    if (playBtn) {
      playBtn.toggleAttribute("data-paused", p);
      $("[data-play-t]", playBtn).textContent = p ? "Play" : "Pause";
      playBtn.setAttribute("aria-label", p ? "Play the spinning globe" : "Pause the spinning globe");
    }
    kick();
  };
  if (playBtn) playBtn.addEventListener("click", () => setPaused(!paused));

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
    a.addEventListener("pointerleave", () => { if (hover === i) { hover = -1; kick(); } });
    a.addEventListener("focus", () => { if (openI < 0 && a.matches(":focus-visible")) toFront(ap(base[i]), 650); });
    a.addEventListener("animationend", () => a.classList.remove("gx-ping"));
  });
  stage.addEventListener("focusin", (e) => { focusIn = e.target !== stage && e.target.matches(":focus-visible"); kick(); });
  stage.addEventListener("focusout", (e) => { if (!stage.contains(e.relatedTarget)) { focusIn = false; kick(); } });
  core.addEventListener("click", (e) => { if (moved && e.detail) { moved = false; return; } supernova(); });
  core.addEventListener("animationend", () => core.classList.remove("gx-boom"));

  /* ---------- drag / swipe to spin (vertical swipes still scroll the page); a flick sets the spin's direction ---------- */
  stage.addEventListener("pointerdown", (e) => {
    if (openI >= 0) { if (!panel.contains(e.target)) { close(); moved = true; } return; }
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
    else if (Math.abs(vx) > 0.00012) spinDir = Math.sign(vx); // keep turning the way it was flicked
    vx = clamp(vx, -0.006, 0.006); vy = clamp(vy, -0.004, 0.004);
    kick();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  // the globe leans toward the mouse, and the sky drifts the other way
  sec.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || dragging || reduce) return;
    const r = stage.getBoundingClientRect();
    tgtX = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1) * 0.2;
    tgtY = clamp((e.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1) * 0.14;
    kick();
  });
  sec.addEventListener("pointerleave", () => { tgtX = tgtY = 0; kick(); });

  // scrolling the page gives the globe a little push
  let scrollPrev = window.scrollY;
  window.addEventListener("scroll", () => {
    const d = window.scrollY - scrollPrev;
    scrollPrev = window.scrollY;
    if (!visible || paused || reduce || dragging || openI >= 0) return;
    vx = clamp(vx + spinDir * Math.min(60, Math.abs(d)) * 0.000014, -0.003, 0.003);
    kick();
  }, { passive: true });

  /* ---------- keyboard: arrows spin the globe (and set its direction); Tab walks the services ---------- */
  stage.tabIndex = 0;
  stage.setAttribute("role", "group");
  stage.setAttribute("aria-roledescription", "3D globe");
  stage.setAttribute("aria-label", `Globe of ${N} services. Arrow keys spin it. Tab moves through the services; Enter opens one.`);
  stage.addEventListener("keydown", (e) => {
    if (e.target !== stage || openI >= 0) return;
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    if (d[1]) spinDir = d[1];
    if (reduce) { turn(0, 1, 0, d[1] * 0.4); turn(1, 0, 0, d[0] * 0.4); draw(performance.now()); return; }
    vx += d[1] * 0.0013; vy += d[0] * 0.0013;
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
    }
    kick();
    if (reduce) draw(performance.now());
  }));

  /* ---------- start ---------- */
  stage.classList.add("gx-on");
  if (matchMedia("(pointer: coarse)").matches) { const h = $("[data-hint]"); if (h) h.textContent = "Swipe to spin · tap a service"; }
  if (!reduce) core.title = "Tap to burst the services out again";
  setPaused(false);
  measure();
  drawSky();
  draw(performance.now());
  new ResizeObserver(() => { measure(); draw(performance.now()); }).observe(stage);
  new ResizeObserver(drawSky).observe(sec);
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && burstT0 < 0 && en.intersectionRatio >= 0.25) {
      burstT0 = performance.now();
      if (!reduce) shocks.push(burstT0 + 60);
    }
    kick();
  }, { threshold: [0, 0.25, 0.5] }).observe(stage);
  document.addEventListener("visibilitychange", kick);
  if (reduceQ.addEventListener) reduceQ.addEventListener("change", (e) => { reduce = e.matches; tgtX = tgtY = 0; draw(performance.now()); kick(); });
})();
