// text-wraparound.js: a paragraph that parts around a shape while you drag it.
//   const w = textWraparound(paragraph, shape, { gap: 24 });   w.move(320, 80); w.refresh(); w.destroy();

/** Left and right edge of a shape on each of `n` rows, from 0 to 1. Rows with nothing in them are null. */
export const disc = (n = 48) => Array.from({ length: n }, (_, i) => { const h = Math.sqrt(1 - ((i + .5) / n * 2 - 1) ** 2) / 2; return [.5 - h, .5 + h]; });
export const slab = (n = 1) => Array.from({ length: n }, () => [0, 1]);
export function silhouette(img, n = 64, alpha = 90) {
  const c = document.createElement("canvas"), w = c.width = 96; c.height = n;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, n);
  const d = g.getImageData(0, 0, w, n).data;
  return Array.from({ length: n }, (_, y) => { let l = -1, r = -1; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > alpha) { if (l < 0) l = x; r = x + 1; } return l < 0 ? null : [l / w, r / w]; });
}

/** What the shape covers between two heights: [left, right] in px, or null. `s` is { x, y, w, h, rows }. */
export function covered(s, top, bottom, gap = 0) {
  const n = s.rows.length, a = Math.max(0, Math.floor((top - gap * .6 - s.y) / s.h * n)), b = Math.min(n - 1, Math.floor((bottom + gap * .6 - s.y) / s.h * n));
  let l = Infinity, r = -Infinity;
  for (let i = a; i <= b; i++) if (s.rows[i]) { l = Math.min(l, s.rows[i][0]); r = Math.max(r, s.rows[i][1]); }
  return r < l ? null : [s.x + l * s.w - gap, s.x + r * s.w + gap];
}

/** Fill the lines. Plain numbers in and out, so it can run on every frame. */
export function layout(widths, shape, { width, line, space, gap = 24, min = 4 * line, justify = true }) {
  const at = []; let i = 0, row = 0;
  for (; i < widths.length && row < 2000; row++) {
    const y = row * line, c = shape && covered(shape, y + line * .22, y + line * .82, gap);
    const spans = c ? [[0, Math.min(width, c[0])], [Math.max(0, c[1]), width]].filter(([a, b]) => b - a >= min) : [[0, width]];
    for (const [a, b] of spans) {
      const from = i; let used = 0;
      while (i < widths.length && (used + widths[i] <= b - a || (i === from && spans.length === 1 && b - a === width))) used += widths[i++] + space;
      const n = i - from, left = b - a - used + space;
      // stretch the spaces to meet the edge, up to one extra space; beyond that a ragged edge reads better
      const add = justify && n > 1 && i < widths.length && left / (n - 1) < space ? left / (n - 1) : 0;
      for (let k = from, x = a; k < i; k++) { at.push({ x, y, slot: row * 2 + (a > 0 ? 1 : 0), lo: a, hi: b }); x += widths[k] + space + add; }
    }
  }
  return { at, height: row * line };
}

/** Move the words `k` of the way (0 to 1) to where they belong. A word that changes line joins the end of the row it
    enters and rides in with it, so words never cross or cover each other. Returns true while anything moves. */
export function glide(now, at, widths, space, k) {
  const fresh = at.map((to, i) => !now[i] || now[i].slot !== to.slot); let moving = false;
  at.forEach((to, i) => {
    if (!fresh[i]) return;
    let x = to.x, j = i;
    if (i && at[i - 1].slot === to.slot && (!fresh[i - 1] || now[i - 1]?.joined)) x = now[i - 1].x + widths[i - 1] + space;
    else { let w = 0; while (at[j]?.slot === to.slot && fresh[j]) w += widths[j++] + space; if (at[j]?.slot === to.slot) x = now[j].x - w; }
    now[i] = { x, y: to.y, slot: to.slot, o: now[i] ? 0 : 1, joined: true };
  });
  at.forEach((to, i) => {
    const c = now[i]; c.joined = false; c.x += (to.x - c.x) * k; c.o += (1 - c.o) * k; c.y = to.y;
    if (Math.abs(to.x - c.x) > .1 || c.o < .99) moving = true; else { c.x = to.x; c.o = 1; }
    // dim whatever is still outside its part of the line, so nothing shows through the shape or past the margin
    c.show = c.o * Math.max(0, Math.min(1, 1.2 - Math.max(to.lo - c.x, c.x + widths[i] - to.hi) / 40));
  });
  return moving;
}

export function textWraparound(p, shape, { gap = 24, justify = true, ms = 60, step = 16, onMove } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), keep = p.innerHTML, words = [], walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) { const f = document.createDocumentFragment(); for (const t of n.data.split(/(\s+)/)) { if (!t.trim()) { f.append(t); continue; } const s = document.createElement("span"); s.className = "tw-w"; s.textContent = t; words.push(s); f.append(s); } n.replaceWith(f); }
  let W = 0, line = 0, space = 0, widths = [], rtl = false, now = [], raf = 0, last = 0, drag = null, dead = false;
  const s = { x: shape.offsetLeft, y: shape.offsetTop, w: 0, h: 0, rows: slab() };
  function measure() {
    if (dead) return;
    // every read happens here, once; dragging only writes
    const cs = getComputedStyle(p); W = p.clientWidth; rtl = cs.direction === "rtl"; line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5;
    widths = words.map(w => w.getBoundingClientRect().width);
    const g = document.createElement("canvas").getContext("2d"); g.font = cs.font; space = g.measureText(" ").width;
    s.w = shape.offsetWidth; s.h = shape.offsetHeight;
    s.rows = shape.tagName === "IMG" && shape.naturalWidth && !shape.dataset.box ? silhouette(shape) : getComputedStyle(shape).borderTopLeftRadius === "50%" ? disc() : slab();
    move(s.x, s.y, true);
  }
  function draw(t, snap) {
    raf = 0; const dt = Math.min(50, t - last || 16); last = t;
    const { at, height } = layout(widths, rtl ? { ...s, x: W - s.x - s.w, rows: s.rows.map(r => r && [1 - r[1], 1 - r[0]]) } : s, { width: W, line, space, gap, justify });
    const moving = glide(now, at, widths, space, snap || still.matches ? 1 : 1 - Math.exp(-dt / ms));
    now.forEach((c, i) => { words[i].style.transform = `translate(${(rtl ? W - c.x - widths[i] : c.x).toFixed(2)}px,${c.y}px)`; words[i].style.opacity = c.show.toFixed(3); });
    p.style.height = Math.max(height, s.y + s.h) + "px"; shape.style.transform = `translate(${s.x}px,${s.y}px)`;
    if (moving) raf = requestAnimationFrame(draw);
  }
  function move(x, y, snap = false) { s.x = Math.max(0, Math.min(W - s.w, x)); s.y = Math.max(0, y); if (snap) { cancelAnimationFrame(raf); draw(performance.now(), true); } else raf ||= requestAnimationFrame(draw); }
  const on = {
    pointerdown: e => { if (e.button) return; drag = { id: e.pointerId, x: e.clientX - s.x, y: e.clientY - s.y }; shape.setPointerCapture(e.pointerId); shape.dataset.held = ""; },
    pointermove: e => { if (drag?.id === e.pointerId) move(e.clientX - drag.x, e.clientY - drag.y); },
    pointerup: end, pointercancel: end, dragstart: e => e.preventDefault(),
    keydown: e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const n = step * (e.shiftKey ? 4 : 1); move(s.x + d[0] * n, s.y + d[1] * n); onMove?.(s.x, s.y); },
  };
  function end(e) { if (drag?.id !== e.pointerId) return; drag = null; delete shape.dataset.held; onMove?.(s.x, s.y); }
  p.classList.add("tw"); shape.classList.add("tw-shape"); shape.style.left = shape.style.top = 0; if (shape.tabIndex < 0) shape.tabIndex = 0;
  for (const k in on) shape.addEventListener(k, on[k]);
  let seen = 0; const ro = new ResizeObserver(() => { if (p.clientWidth !== seen) { seen = p.clientWidth; measure(); } }); ro.observe(p);
  document.fonts?.ready.then(measure); if (shape.tagName === "IMG" && !shape.complete) shape.addEventListener("load", measure, { once: true });
  measure();
  return { move, refresh: measure, get x() { return s.x; }, get y() { return s.y; }, destroy() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); for (const k in on) shape.removeEventListener(k, on[k]); p.innerHTML = keep; p.classList.remove("tw"); p.style.height = ""; shape.classList.remove("tw-shape"); } };
}
