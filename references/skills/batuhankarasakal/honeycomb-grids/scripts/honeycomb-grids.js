// honeycomb-grids.js: round items in a honeycomb that swell in the middle and shrink toward the edge.
//   <div class="hc" id="people"><ul class="hc-list"><li><button aria-label="Mina Okafor"><img src="…" alt=""></button></li> …</ul></div>
//   const h = honeycomb(people, { size: 84, gap: 8, onOpen(i) {} });

/** Places in a spiral: the first item is in the middle, the next six around it, then twelve. Units are one step. */
export function spiral(n) {
  const out = [[0, 0]], D = [[-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0], [0, 1]];
  for (let ring = 1; out.length < n; ring++) { let q = ring, r = 0; for (const [dq, dr] of D) for (let k = 0; k < ring && out.length < n; k++) { out.push([q, r]); q += dq; r += dr; } }
  return out.map(([q, r]) => ({ x: q + r / 2, y: r * Math.sqrt(3) / 2 }));
}
/** Size of an item `u` from the middle, where 1 is the edge of the view. Full size in the middle third, small past the edge. */
export const size = u => { const t = Math.min(1, Math.max(0, (u - .22) / 1.15)); return 1 - .8 * t * t * (3 - 2 * t); };
/** How far out that item is drawn. This is the running sum of the sizes, so small items sit closer.
    A little is added where they shrink fastest, or a big one would cover its small neighbor. */
const SUM = (() => { const a = [0]; for (let i = 1; i <= 600; i++) { const s = size((i - .5) / 100); a.push(a[i - 1] + (s + .5 * s * (1 - s)) / 100); }; return a; })();
export const reach = u => { const f = Math.min(5.99, u) * 100, i = Math.floor(f); return SUM[i] + (SUM[i + 1] - SUM[i]) * (f - i); };
/** Where an item at `x`, `y` from the middle appears in a view with half sizes `rx`, `ry`. */
export function fisheye(x, y, rx, ry) { const u = Math.hypot(x / rx, y / ry), k = u ? reach(u) / u : 1; return { x: x * k, y: y * k, s: size(u) }; }

export function honeycomb(root, { size: D = 84, gap = 8, ms = 480, glide = 260, onOpen } = {}) {
  const list = root.querySelector(".hc-list"), items = [...list.children], hits = items.map(el => el.querySelector("a, button") ?? el), still = matchMedia("(prefers-reduced-motion: reduce)"), w = 2 * Math.PI / ms, step = D + gap, P = spiral(items.length).map(p => ({ x: p.x * step, y: p.y * step }));
  const at = { x: 0, y: 0 }, v = { x: 0, y: 0 }; let rx = 1, ry = 1, to = null, raf = 0, last = 0, drag = null, current = 0, seen = [], moved = false, idle = 0;
  root.classList.add("hc"); root.style.setProperty("--hc-size", D + "px");
  const measure = () => { rx = root.clientWidth / 2; ry = root.clientHeight / 2; draw(); };
  function draw() { items.forEach((el, i) => { const p = fisheye(P[i].x + at.x, P[i].y + at.y, rx, ry); seen[i] = p; el.style.transform = `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px) scale(${p.s.toFixed(4)})`; }); }
  const nearest = (x, y) => P.reduce((b, p, i) => { const d = Math.hypot(p.x + x, p.y + y); return d < b.d ? { d, i } : b; }, { d: Infinity, i: 0 }).i;
  function tick(now) {
    const dt = Math.min(48, now - last); last = now;
    if (to) { for (let k = 0; k < 8; k++) for (const a of ["x", "y"]) { v[a] += ((to[a] - at[a]) * w * w - 2 * .86 * w * v[a]) * dt / 8; at[a] += v[a] * dt / 8; } if (Math.hypot(to.x - at.x, to.y - at.y) < .1 && Math.hypot(v.x, v.y) < .002) { Object.assign(at, to); v.x = v.y = 0; to = null; } }
    draw(); raf = to || drag ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function center(i, focus) { current = i; hits.forEach((h, k) => { h.tabIndex = k === i ? 0 : -1; }); if (focus) hits[i].focus({ preventScroll: true }); to = { x: -P[i].x, y: -P[i].y }; if (still.matches) { Object.assign(at, to); to = null; v.x = v.y = 0; } wake(); draw(); }
  // a tap goes to the closest item it could mean, so the small ones at the edge are as easy to hit as the big ones
  function under(x, y) { const o = root.getBoundingClientRect(), px = x - o.left - rx, py = y - o.top - ry; let b = -1, d = Infinity; seen.forEach((p, i) => { const e = Math.hypot(p.x - px, p.y - py) - p.s * D / 2; if (e < d) { d = e; b = i; } }); return d < 14 ? b : -1; }
  function end(e) { if (drag?.id !== e.pointerId) return; const stale = performance.now() - drag.t > 60; moved = drag.far > 6; drag = null; delete root.dataset.held; if (stale || still.matches) v.x = v.y = 0; if (moved) { center(nearest(at.x + v.x * glide, at.y + v.y * glide)); setTimeout(() => { moved = false; }); } else if (to) wake(); else if (Math.hypot(P[current].x + at.x, P[current].y + at.y) > .5) center(current); }
  const on = {
    pointerdown: e => { if (e.button || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0, was: !!to }; to = null; v.x = v.y = 0; root.dataset.held = ""; wake(); },
    pointermove: e => { if (drag?.id !== e.pointerId) return; const now = performance.now(), dt = Math.max(1, now - drag.t), dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.hypot(dx, dy); if (drag.far > 6 && !root.hasPointerCapture(e.pointerId)) root.setPointerCapture(e.pointerId); const n = P[nearest(at.x, at.y)], out = Math.hypot(n.x + at.x, n.y + at.y), soft = out > step * .6 ? 1 / (1 + (out - step * .6) / step * 2) : 1; at.x += dx * soft; at.y += dy * soft; v.x = v.x * .4 + dx / dt * .6; v.y = v.y * .4 + dy / dt * .6; drag.x = e.clientX; drag.y = e.clientY; drag.t = now; },
    pointerup: end, pointercancel: end,
    click: e => { if (moved) { e.preventDefault(); e.stopPropagation(); return; } const i = e.detail ? under(e.clientX, e.clientY) : hits.findIndex(h => h.contains(e.target)); if (i < 0) return; if (i === current && !to) onOpen?.(i); else { e.preventDefault(); center(i, true); } },
    keydown: e => { const a = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 }[e.key]; if (a === undefined && e.key !== "Home") return; e.preventDefault(); if (e.key === "Home") return center(0, true); const c = P[current], ux = [1, 0, -1, 0][a], uy = [0, 1, 0, -1][a]; let b = -1, d = Infinity; P.forEach((p, i) => { const x = p.x - c.x, y = p.y - c.y, along = x * ux + y * uy, side = Math.abs(x * uy) + Math.abs(y * ux); if (along < step * .3) return; const s = along + side * 1.6; if (s < d) { d = s; b = i; } }); if (b >= 0) center(b, true); },
    wheel: e => { e.preventDefault(); to = null; at.x -= e.deltaX; at.y -= e.deltaY; draw(); clearTimeout(idle); idle = setTimeout(() => { idle = 0; center(nearest(at.x, at.y)); }, 120); },
  };
  for (const k in on) root.addEventListener(k, on[k], k === "wheel" ? { passive: false } : undefined);
  hits.forEach((h, k) => { h.tabIndex = k ? -1 : 0; }); const ro = new ResizeObserver(measure); ro.observe(root); measure();
  return { center, get current() { return current; }, get moving() { return !!(raf || idle); }, destroy() { cancelAnimationFrame(raf); clearTimeout(idle); ro.disconnect(); for (const k in on) root.removeEventListener(k, on[k]); items.forEach(el => { el.style.transform = ""; }); hits.forEach(h => h.removeAttribute("tabindex")); root.classList.remove("hc"); } };
}
