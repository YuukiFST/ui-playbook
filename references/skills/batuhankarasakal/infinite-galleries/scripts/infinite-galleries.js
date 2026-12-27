// infinite-galleries.js: a wall of pictures you can throw in any direction. It never ends and always stops on a picture.
//   <div class="ig" id="wall"><ul class="ig-list"><li><button><img src="…" alt="…"></button></li> …</ul></div>
//   const g = infiniteGallery(wall, { cols: 6, width: 200, height: 260, gap: 16, onOpen(i) {} });

export const mod = (a, n) => ((a % n) + n) % n;
/** The wall: every other column sits half a picture lower. `cols` must be even, or the pattern breaks at the seam. */
export const grid = ({ cols, rows, width, height, gap }) => ({ cols, rows, sx: width + gap, sy: height + gap, w: cols * (width + gap), h: rows * (height + gap) });
export const home = (i, g) => { const c = i % g.cols; return { x: c * g.sx, y: Math.floor(i / g.cols) * g.sy + (c % 2 ? g.sy / 2 : 0) }; };
/** The copy of a picture closest to the middle, given where the wall is. */
export const place = (i, at, g) => { const p = home(i, g); return { x: mod(p.x + at.x + g.w / 2, g.w) - g.w / 2, y: mod(p.y + at.y + g.h / 2, g.h) - g.h / 2 }; };
/** Where the wall comes to rest: the picture nearest to where this speed (px/ms) would carry it. */
export function rest(at, v, g, glide = 320) {
  const x = at.x + v.x * glide, y = at.y + v.y * glide; let best = null, d = Infinity;
  for (let c = Math.floor(-x / g.sx) - 1; c <= Math.ceil(-x / g.sx) + 1; c++) { const off = mod(c, 2) ? g.sy / 2 : 0, r = Math.round((-y - off) / g.sy), px = -c * g.sx, py = -r * g.sy - off, e = Math.hypot(px - x, py - y); if (e < d) { d = e; best = { x: px, y: py }; } }
  return best;
}
/** Size of a picture `x`, `y` from the middle: largest there, smaller toward the edge and while the wall is moving. */
export const lens = (x, y, view, speed = 0) => { const d = Math.min(1, Math.hypot(x / view.w, y / view.h) / .62), k = Math.min(1, speed / 3); return (1.1 - .22 * d * d * (3 - 2 * d)) * (1 - .1 * k); };

export function infiniteGallery(root, { cols = 6, width = 200, height = 260, gap = 16, glide = 320, ms = 620, onOpen } = {}) {
  cols += cols % 2;
  const list = root.querySelector(".ig-list"), items = [...list.children], still = matchMedia("(prefers-reduced-motion: reduce)"), rows = Math.ceil(items.length / cols), g = grid({ cols, rows, width, height, gap }), w = 2 * Math.PI / ms;
  const at = { x: 0, y: 0 }, v = { x: 0, y: 0 }; let to = null, pace = 0, raf = 0, last = 0, drag = null, view = { w: 0, h: 0 }, tiles = [], current = 0;
  root.classList.add("ig"); root.style.setProperty("--ig-w", width + "px"); root.style.setProperty("--ig-h", height + "px");
  function build() {
    view = { w: root.clientWidth, h: root.clientHeight }; tiles.forEach(t => t.copy && t.el.remove()); tiles = [];
    // a short list on a big screen needs its pictures more than once; the extra ones are for the eye only
    const nx = Math.max(1, Math.ceil((view.w + width * 1.2) / g.w)), ny = Math.max(1, Math.ceil((view.h + height * 1.2) / g.h));
    for (let k = 0; k < nx * ny; k++) for (let i = 0; i < cols * rows; i++) { const s = i % items.length, own = k === 0 && i < items.length; let el = items[s]; if (!own) { el = items[s].cloneNode(true); el.setAttribute("aria-hidden", "true"); el.inert = true; list.append(el); } tiles.push({ el, i, s, copy: !own, ox: k % nx * g.w, oy: Math.floor(k / nx) * g.h }); }
    span = { w: g.w * nx, h: g.h * ny }; draw();
  }
  let span = { w: 1, h: 1 };
  function draw() {
    let near = Infinity;
    for (const t of tiles) {
      const h = home(t.i, g), x = mod(h.x + t.ox + at.x + span.w / 2, span.w) - span.w / 2, y = mod(h.y + t.oy + at.y + span.h / 2, span.h) - span.h / 2, off = Math.abs(x) > view.w / 2 + width || Math.abs(y) > view.h / 2 + height;
      const k = lens(x, y, view, still.matches ? 0 : pace), d = Math.hypot(x, y); if (d < near) { near = d; current = t.s; }
      // the lens also draws neighbors together, so gaps shrink with the pictures
      const pull = .9 + k * .1; t.x = x; t.y = y; t.el.style.visibility = off ? "hidden" : ""; if (!off) { t.el.style.transform = `translate(${(x * pull).toFixed(2)}px,${(y * pull).toFixed(2)}px) scale(${k.toFixed(4)})`; t.el.style.zIndex = Math.round(k * 100); }
    }
  }
  function tick(now) {
    const dt = Math.min(48, now - last); last = now;
    if (to) { for (let k = 0; k < 8; k++) for (const a of ["x", "y"]) { v[a] += ((to[a] - at[a]) * w * w - 2 * w * v[a]) * dt / 8; at[a] += v[a] * dt / 8; } if (Math.hypot(to.x - at.x, to.y - at.y) < .2 && Math.hypot(v.x, v.y) < .004) { Object.assign(at, to); v.x = v.y = 0; to = null; } }
    const s = Math.hypot(v.x, v.y); pace += (s - pace) * (1 - Math.exp(-dt / 90)); if (!to && !drag && pace < .003) pace = 0; draw();
    if (drag && now - drag.t > 60) v.x = v.y = 0;
    raf = to || drag || pace ? requestAnimationFrame(tick) : 0; if (!raf) items.forEach((el, i) => el.toggleAttribute("data-current", i === current));
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function go(x, y) { to = { x, y }; if (still.matches) { Object.assign(at, to); to = null; v.x = v.y = 0; draw(); } wake(); }
  function center(i) { const own = tiles.filter(t => t.s === i).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]; if (own) go(Math.round(at.x - own.x), at.y - own.y); }
  const on = {
    pointerdown: e => { if (e.button || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }; to = null; v.x = v.y = 0; root.dataset.held = ""; wake(); },
    pointermove: e => { if (drag?.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), dt = Math.max(1, now - drag.t); drag.far += Math.hypot(dx, dy); if (drag.far > 6 && !root.hasPointerCapture(e.pointerId)) root.setPointerCapture(e.pointerId); at.x += dx; at.y += dy; v.x = v.x * .4 + dx / dt * .6; v.y = v.y * .4 + dy / dt * .6; drag.x = e.clientX; drag.y = e.clientY; drag.t = now; },
    pointerup: end, pointercancel: end,
    click: e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; } const o = root.getBoundingClientRect(), x = e.clientX - o.left - o.width / 2, y = e.clientY - o.top - o.height / 2; let i = items.findIndex(el => el.contains(e.target)); if (i < 0) { const t = tiles.filter(t => Math.abs(t.x - x) < width / 2 && Math.abs(t.y - y) < height / 2)[0]; if (!t) return; i = t.s; } i === current && !to ? onOpen?.(i) : center(i); },
    wheel: e => { e.preventDefault(); at.x -= e.deltaX; at.y -= e.deltaY; to = null; clearTimeout(idle); idle = setTimeout(() => { idle = 0; const r = rest(at, { x: 0, y: 0 }, g); go(r.x, r.y); }, 140); draw(); },
    keydown: e => { const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); const from = to ?? rest(at, { x: 0, y: 0 }, g), c = Math.round(-from.x / g.sx); let y = from.y + d[1] * g.sy; if (d[0]) y += mod(c, 2) ? g.sy / 2 : -g.sy / 2; const x = from.x + d[0] * g.sx; go(x, y); const i = tiles.reduce((a, t) => { const q = Math.hypot(mod(t.x + x - at.x + span.w / 2, span.w) - span.w / 2, mod(t.y + y - at.y + span.h / 2, span.h) - span.h / 2); return q < a.q ? { q, s: t.s } : a; }, { q: Infinity }).s; keyed = true; items[i].querySelector("a, button")?.focus({ preventScroll: true }); keyed = false; },
    focusin: e => { root.scrollTop = root.scrollLeft = 0; if (keyed || drag) return; const i = items.findIndex(el => el.contains(e.target)); if (i >= 0 && e.target.matches(":focus-visible")) center(i); },
  };
  let moved = false, idle = 0, keyed = false;
  function end(e) { if (drag?.id !== e.pointerId) return; moved = drag.far > 6; const stale = performance.now() - drag.t > 60; if (stale) v.x = v.y = 0; drag = null; delete root.dataset.held; if (moved) { const r = rest(at, still.matches ? { x: 0, y: 0 } : v, g, glide); go(r.x, r.y); setTimeout(() => { moved = false; }); } else { const r = rest(at, { x: 0, y: 0 }, g); if (Math.hypot(r.x - at.x, r.y - at.y) > .5) go(r.x, r.y); } }
  for (const k in on) root.addEventListener(k, on[k], k === "wheel" ? { passive: false } : undefined);
  const ro = new ResizeObserver(build); ro.observe(root); build();
  return { center, get current() { return current; }, get offset() { return { ...at }; }, get moving() { return !!(raf || idle); }, destroy() { cancelAnimationFrame(raf); clearTimeout(idle); ro.disconnect(); for (const k in on) root.removeEventListener(k, on[k]); tiles.forEach(t => t.copy ? t.el.remove() : (t.el.style.transform = t.el.style.visibility = t.el.style.zIndex = "")); root.classList.remove("ig"); } };
}
