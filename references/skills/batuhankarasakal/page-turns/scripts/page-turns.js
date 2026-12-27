// page-turns.js: a magazine whose pages curl over as you drag them.
//   const mag = pageTurns(document.querySelector(".pt"), { onTurn(spread) {} });   mag.next();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Paper can't stretch: keeps the held corner within reach of both ends of the spine. The spine is x = 0, the page runs to x = w. */
export function reach(p, c, w, h) { let { x, y } = p; for (let k = 0; k < 6; k++) for (const sy of [0, h]) { const r = Math.hypot(c.x, c.y - sy), d = Math.hypot(x, y - sy); if (d > r) { x *= r / d; y = sy + (y - sy) * r / d; } } return { x, y }; }
/**
 * The leaf with its corner `c` pulled to `p`: it runs flat, goes over a roll of radius R, and comes back flat with its other side up.
 * s is the distance along the paper from where the roll starts, in the direction n.
 */
export function curl(p, c, w, h, { radius = 42 } = {}) {
  const d = Math.hypot(c.x - p.x, c.y - p.y), D = Math.max(.01, d), n = d < .01 ? { x: 1, y: 0 } : { x: (c.x - p.x) / D, y: (c.y - p.y) / D }, spine = Math.min(...[0, h].map(y => n.x * c.x + n.y * (c.y - y)));
  // a small pull makes a small roll, and it flattens as the page comes to rest on the other side
  const R = Math.max(.01, Math.min(radius, D / Math.PI / 1.02, (2 * spine - D) / Math.PI)), at = (D + Math.PI * R) / 2, s = q => (q.x - c.x) * n.x + (q.y - c.y) * n.y + at;
  return { n, R, s, flat: v => v <= 0 ? v : v < Math.PI * R ? R * Math.sin(v / R) : Math.PI * R - v };
}
/** The part of the page between s = a and s = b, as [x, y] points. */
export function band(k, w, h, a, b) { let P = [[0, 0], [w, 0], [w, h], [0, h]]; for (const [v, sign] of [[a, 1], [b, -1]]) { const out = []; P.forEach((q, i) => { const r = P[(i + 1) % P.length], d = (k.s({ x: q[0], y: q[1] }) - v) * sign, e = (k.s({ x: r[0], y: r[1] }) - v) * sign; if (d >= 0) out.push(q); if (d * e < 0) { const t = d / (d - e); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } }); P = out; if (!P.length) break; } return P; }
/** Matrix that lays the part of the paper from s = a to s = b where the roll puts it. */
export function lay(k, a, b) { const g = (k.flat(b) - k.flat(a)) / (b - a), { x: X, y: Y } = k.n, q = k.flat(a) - g * a + (g - 1) * k.s({ x: 0, y: 0 }); return [1 + (g - 1) * X * X, (g - 1) * X * Y, (g - 1) * X * Y, 1 + (g - 1) * Y * Y, q * X, q * Y]; }
/** A gradient across the page whose stops are given as [s, color]. */
const wash = (k, w, h, stops, flip) => { const dx = flip ? -k.n.x : k.n.x, dy = k.n.y, L = Math.abs(w * dx) + Math.abs(h * dy), mid = k.s({ x: w / 2, y: h / 2 }); return `linear-gradient(${(Math.atan2(dx, -dy) * 180 / Math.PI).toFixed(3)}deg, ${stops.map(([s, c]) => `${c} ${(s - mid + L / 2).toFixed(2)}px`).join(", ")})`; };
const dark = a => `rgb(0 0 0 / ${a})`, light = a => `rgb(255 255 255 / ${a})`;

/** Builds the leaf from copies of its two sides. draw(p, c) poses it, in coordinates with the spine at 0,0. `mirror` turns from left to right. */
export function leaf(front, back, w, h, { mirror = false, steps = 7, ...shape } = {}) {
  const el = document.createElement("div"), under = document.createElement("div"), over = document.createElement("div"), M = mirror ? "scaleX(-1) " : ""; el.className = "pt-leaf"; el.setAttribute("aria-hidden", "true"); el.inert = true; under.className = "pt-under"; over.className = "pt-back"; el.append(under);
  const copy = (page, cls) => { const c = page.cloneNode(true); c.removeAttribute("id"); c.removeAttribute("data-lifted"); c.querySelectorAll("[id]").forEach(e => e.removeAttribute("id")); if (cls) c.classList.add(cls); return c; };
  const piece = isBack => { const d = document.createElement("div"), s = document.createElement("i"); d.className = "pt-piece"; s.className = "pt-shade"; d.append(copy(isBack ? back : front)); if (isBack) d.append(copy(front, "pt-ghost")); d.append(s); (isBack ? over : el).append(d); return { d, s, isBack }; };
  const F = Array.from({ length: steps + 1 }, () => piece(false)); el.append(over); const B = Array.from({ length: steps + 1 }, () => piece(true));
  const put = (q, k, a, b, bg) => {
    const P = band(k, w, h, a - .6, b + .6), flip = q.isBack !== mirror; q.d.style.visibility = P.length > 2 ? "" : "hidden"; if (P.length < 3) return;
    // the copies keep their own left and right: `flip` reads the paper from their side, `mirror` puts the result left of the spine
    let [m0, m1, m2, m3, m4, m5] = lay(k, a, b); if (flip) { m4 += m0 * w; m5 += m1 * w; m0 = -m0; m1 = -m1; } if (mirror) { m0 = -m0; m2 = -m2; m4 = -m4; }
    q.d.style.clipPath = `polygon(${P.map(([x, y]) => `${(flip ? w - x : x).toFixed(2)}px ${y.toFixed(2)}px`).join()})`; q.d.style.transform = `matrix(${[m0, m1, m2, m3, m4, m5].map(v => v.toFixed(5)).join()})`; q.s.style.background = bg;
  };
  return { el, draw(p, c) {
    const P = reach(p, c, w, h), k = curl(P, c, w, h, shape), r = k.R, q = Math.PI * r / 2, st = steps, flatten = Math.min(1, r / 14);
    const g1 = wash(k, w, h, [[-r * 1.6, dark(0)], [0, dark(.05 * flatten)], [q * .55, dark(.1 * flatten)], [q, dark(.3 * flatten)]], mirror), g2 = wash(k, w, h, [[q, dark(.34 * flatten)], [q * 1.3, dark(.1 * flatten)], [q * 1.5, light(.3 * flatten)], [q * 1.75, dark(.03)], [q * 2 + r * 1.2, dark(.05 * flatten)], [q * 2 + r * 5, dark(.015)]], !mirror);
    put(F[0], k, -4e3, 0, g1); for (let i = 0; i < st; i++) { put(F[i + 1], k, q * i / st, q * (i + 1) / st, g1); put(B[i], k, q + q * i / st, q + q * (i + 1) / st, g2); } put(B[st], k, q * 2, q * 2 + 4e3, g2);
    over.style.setProperty("--pt-air", flatten.toFixed(3)); under.style.left = mirror ? -w + "px" : 0; under.style.background = wash(k, w, h, [[r * .15, dark(0)], [r * .4, dark(.34)], [r + 10, dark(.2 * Math.min(1, r / 10))], [r + 34 + r * .6, dark(.06)], [r + 90 + r, dark(0)]], mirror); return P;
  } };
}

export function pageTurns(root, { onTurn, duration = 620, labels = ["Previous pages", "Next pages"], ...shape } = {}) {
  const pages = [...root.querySelectorAll(":scope > [data-page]")], still = matchMedia("(prefers-reduced-motion: reduce)"), rtl = getComputedStyle(root).direction === "rtl", last = Math.ceil(pages.length / 2) - 1; let at = 0, job = null, raf = 0, drag = null;
  const edges = ["left", "right"].map(to => { const b = document.createElement("button"); b.type = "button"; b.className = "pt-edge"; b.dataset.to = to; b.setAttribute("aria-label", labels[+((to === "right") !== rtl)]); root.append(b); return b; });
  const show = () => { pages.forEach((p, i) => { const k = i - at * 2; p.removeAttribute("data-lifted"); if (k === 0 || k === 1) p.dataset.side = (k === 1) !== rtl ? "right" : "left"; else delete p.dataset.side; }); edges.forEach((b, i) => { b.disabled = (i === 1) !== rtl ? at === last : at === 0; }); };
  const start = dir => { if (at + dir < 0 || at + dir > last) return null; const w = root.clientWidth / 2, h = root.clientHeight, mirror = (dir > 0) === rtl, f = at * 2 + (dir > 0 ? 1 : 0), front = pages[f], back = pages[f + dir], next = pages[f + 2 * dir], A = mirror ? "left" : "right", Z = mirror ? "right" : "left"; if (!front || !back) return null; back.dataset.side = Z; const L = leaf(front, back, w, h, { mirror, ...shape }); delete back.dataset.side; if (next) next.dataset.side = A; front.setAttribute("data-lifted", ""); root.append(L.el); return { L, w, h, dir, mirror, p: { x: w, y: h }, c: { x: w, y: h } }; };
  const finish = done => { cancelAnimationFrame(raf); raf = 0; job.L.el.remove(); const dir = job.dir, foc = edges.includes(document.activeElement); job = null; if (done) at += dir; show(); if (foc && document.activeElement?.disabled !== false) edges.find(b => !b.disabled)?.focus({ preventScroll: true }); if (done) onTurn?.(at); };
  const fly = (done, ms, thrown) => { const a = { ...job.p }, b = done ? { x: -job.w, y: job.c.y } : { ...job.c }, t0 = performance.now(), far = Math.hypot(b.x - a.x, b.y - a.y) / (2 * job.w), T = Math.max(180, ms * Math.sqrt(far)), lift = (job.c.y > job.h / 2 ? -1 : 1) * job.h * .16 * far * (done ? 1 : 0); job.done = done; if (far < .002) return finish(done); const f = now => { const q = Math.min(1, (now - t0) / T), e = thrown || !done ? 1 - (1 - q) ** 3 : q < .5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2; job.p = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e + lift * Math.sin(Math.PI * e) }; job.L.draw(job.p, job.c); if (q < 1) raf = requestAnimationFrame(f); else finish(done); }; raf = requestAnimationFrame(f); };
  const turn = dir => { if (job) { if (drag) return; finish(job.done); } if (still.matches) { const t = clamp(at + dir, 0, last); if (t !== at) { at = t; show(); onTurn?.(at); } return; } job = start(dir); if (job) { drag = null; job.L.draw(job.p, job.c); fly(true, duration * 1.4); } };
  const pos = e => { const r = root.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2; return { x: job.mirror ? -x : x, y: e.clientY - r.top }; };
  const L = {
    pointerdown: e => { const b = e.target.closest?.(".pt-edge"); if (!b || e.button || !e.isPrimary || still.matches) return; cancelAnimationFrame(raf); raf = 0; const flying = !!job; job ||= start((b.dataset.to === "right") !== rtl ? 1 : -1); if (!job) return; b.setPointerCapture(e.pointerId); const p = pos(e), h = job.h;
      // a leaf that is still falling is caught where it is
      if (!flying) { job.c = { x: job.w, y: p.y < h * .3 ? 0 : p.y > h * .7 ? h : p.y }; job.p = { ...job.c }; } job.L.draw(job.p, job.c); drag = { dx: job.p.x - p.x, dy: job.p.y - p.y, x: p.x, t: e.timeStamp, v: 0, moved: flying ? 9 : 0 }; },
    pointermove: e => { if (!drag || !job) return; const p = pos(e), dt = e.timeStamp - drag.t; if (dt > 4) { drag.v = .6 * drag.v + .4 * (p.x - drag.x) / dt; drag.x = p.x; drag.t = e.timeStamp; } job.p = { x: p.x + drag.dx, y: p.y + drag.dy }; drag.moved = Math.max(drag.moved, Math.hypot(job.p.x - job.c.x, job.p.y - job.c.y)); job.p = reach(job.p, job.c, job.w, job.h); raf ||= requestAnimationFrame(() => { raf = 0; if (job) job.L.draw(job.p, job.c); }); },
    // it falls to the side it is nearer to, or the way it was thrown
    pointerup: e => { if (!drag || !job) return; cancelAnimationFrame(raf); raf = 0; const { moved } = drag, v = e.timeStamp - drag.t > 80 ? 0 : drag.v; if (moved < 5) { drag = null; return finish(false); } drag = null; fly(Math.abs(v) > .5 ? v < 0 : job.p.x < 0, duration, true); root.dataset.dragged = ""; setTimeout(() => delete root.dataset.dragged); }, pointercancel: () => { if (drag && job) { drag = null; fly(false, duration); } },
    click: e => { const b = e.target.closest?.(".pt-edge"); if (b && !("dragged" in root.dataset)) turn((b.dataset.to === "right") !== rtl ? 1 : -1); },
    keydown: e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); turn(rtl ? -d : d); } },
  };
  for (const k in L) root.addEventListener(k, L[k]); const ro = new ResizeObserver(() => { root.style.setProperty("--pt-w", root.clientWidth / 2 + "px"); if (job && !drag) finish(job.done); }); ro.observe(root); show();
  return { next: () => turn(1), prev: () => turn(-1), get spread() { return at; }, get turning() { return !!job; }, destroy() { cancelAnimationFrame(raf); job?.L.el.remove(); ro.disconnect(); for (const k in L) root.removeEventListener(k, L[k]); edges.forEach(b => b.remove()); } };
}
