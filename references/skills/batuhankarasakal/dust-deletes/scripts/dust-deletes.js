// dust-deletes.js: a deleted row turns to dust while the list closes over it. Undo gathers the dust again.
//   const gone = dustDelete(row, { from: event });   gone.undo(); await gone.finished;

const clamp = v => Math.min(1, Math.max(0, v)), smooth = v => (v = clamp(v), v * v * (3 - 2 * v));
const hash = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32; };

/** Cut a picture into grains of `cell` px: where each one was, its color, and how the wind will treat it.
    Loose grains are a little darker than the surface they came from, or white paper would vanish on a white page. */
export function grind(canvas, cell = 3) {
  const { width: w, height: h } = canvas, px = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data, out = [];
  for (let y = cell >> 1; y < h; y += cell) for (let x = cell >> 1; x < w; x += cell) { const i = (y * w + x) * 4; if (px[i + 3] < 12) continue; const n = y * w + x; const shade = .78 + .2 * hash(n + 31); out.push({ x, y, c: `rgb(${px[i] * shade | 0} ${px[i + 1] * shade | 0} ${px[i + 2] * shade + 4 | 0})`, a: px[i + 3] / 255, r: hash(n), q: hash(n + 7919), k: hash(n + 104729) }); }
  return out;
}
/** When a grain lets go, 0 to 1: a wave that leaves from where the row was pressed, with a ragged edge. */
export const letGo = (g, w, from = 0) => Math.abs(g.x / w - from) / Math.max(from, 1 - from) * .5 + g.r * .09;
/** Where a grain is once it has been loose for `s` (0 to 1): pushed along, lifted, and curled by the air. */
export function drift(g, s, { wind = 150, lift = 110, dir = 1 } = {}) {
  const e = s * s * (1.6 - .6 * s), curl = Math.sin(g.x * .013 + g.y * .021 + s * 5.2 + g.q) * 26 * s;
  return { x: g.x + dir * wind * e * (.25 + 1.4 * g.q) + curl * .6, y: g.y - lift * e * (1.5 * g.k - .1) + curl + 10 * Math.sin(s * 9 + g.r * 40) * s, a: g.a * (1 - smooth((s - .25 - g.k * .25) / .5)), size: 1 - .55 * s };
}
/** Draw the row `p` of the way gone. What has not let go yet is the picture itself, still sharp. */
export function paintDust(ctx, picture, grains, p, { from = 0, cell = 3, x = 0, y = 0, ...air } = {}) {
  const { width: w, height: h } = picture, far = Math.max(from, 1 - from), edge = p / .5 * far, left = Math.floor(Math.max(0, from - edge) * w), right = Math.ceil(Math.min(1, from + edge) * w), half = cell >> 1; ctx.save(); ctx.translate(x, y);
  // the wave has not been here yet: one copy instead of thousands
  if (left > 0) ctx.drawImage(picture, 0, 0, left, h, 0, 0, left, h); if (right < w) ctx.drawImage(picture, right, 0, w - right, h, right, 0, w - right, h);
  for (const g of grains) {
    if (g.x < left - half || g.x > right + half) continue; const s = (p - letGo(g, w, from)) / .41;
    if (s <= 0) { const a = Math.max(left, g.x - half), b = Math.min(right, g.x - half + cell); if (b > a) ctx.drawImage(picture, a, g.y - half, b - a, cell, a, g.y - half, b - a, cell); continue; }
    if (s >= 1) continue; const d = drift(g, s, air); if (d.a < .02) continue; const z = cell * d.size; ctx.globalAlpha = d.a; ctx.fillStyle = g.c; ctx.fillRect(d.x - z / 2, d.y - z / 2, z, z); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** A picture of an element, drawn at once: boxes, words, images and line icons. The dust forgives the rest. */
export function snapshot(el, scale = 1) {
  const b = el.getBoundingClientRect(), c = Object.assign(document.createElement("canvas"), { width: Math.ceil(b.width * scale), height: Math.ceil(b.height * scale) }), k = c.getContext("2d", { willReadFrequently: true }); k.scale(scale, scale); k.translate(-b.left, -b.top);
  const walk = n => {
    if (n.nodeType === 3) { if (!n.data.trim()) return; const st = getComputedStyle(n.parentElement); k.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; k.letterSpacing = st.letterSpacing === "normal" ? "0px" : st.letterSpacing; k.fillStyle = st.color; k.textBaseline = "alphabetic"; k.direction = st.direction; k.textAlign = "left"; const r = document.createRange();
      for (const m of n.data.matchAll(/\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const q = r.getBoundingClientRect(), t = k.measureText(m[0]); k.fillText(m[0], q.left, q.top + (q.height + t.fontBoundingBoxAscent - t.fontBoundingBoxDescent) / 2); } return; }
    if (n.nodeType !== 1) return; const st = getComputedStyle(n), q = n.getBoundingClientRect(); if (st.display === "none" || st.visibility === "hidden" || +st.opacity === 0) return; k.save(); k.globalAlpha *= +st.opacity;
    const radius = Math.min(parseFloat(st.borderTopLeftRadius) || 0, q.width / 2, q.height / 2), round = () => { k.beginPath(); k.roundRect(q.left, q.top, q.width, q.height, radius); };
    if (n instanceof SVGGeometryElement) { const m = n.getScreenCTM(); k.transform(m.a, m.b, m.c, m.d, m.e, m.f); const d = n.getAttribute("d") || (n.tagName === "circle" ? `M${n.cx.baseVal.value - n.r.baseVal.value} ${n.cy.baseVal.value}a${n.r.baseVal.value} ${n.r.baseVal.value} 0 1 0 ${n.r.baseVal.value * 2} 0a${n.r.baseVal.value} ${n.r.baseVal.value} 0 1 0 ${-n.r.baseVal.value * 2} 0` : ""), path = new Path2D(d); if (st.fill !== "none") { k.fillStyle = st.fill; k.fill(path); } if (st.stroke !== "none") { k.strokeStyle = st.stroke; k.lineWidth = parseFloat(st.strokeWidth); k.lineCap = st.strokeLinecap; k.lineJoin = st.strokeLinejoin; k.stroke(path); } }
    else { if (!/^rgba\(.*, 0\)$|transparent/.test(st.backgroundColor)) { k.fillStyle = st.backgroundColor; round(); k.fill(); }
      if (n.tagName === "IMG" && n.complete && n.naturalWidth && new URL(n.currentSrc || n.src, location.href).origin === location.origin) { const f = Math.max(q.width / n.naturalWidth, q.height / n.naturalHeight), sw = q.width / f, sh = q.height / f; round(); k.clip(); k.drawImage(n, (n.naturalWidth - sw) / 2, (n.naturalHeight - sh) / 2, sw, sh, q.left, q.top, q.width, q.height); } }
    n.childNodes.forEach(walk); k.restore();
  };
  walk(el); return c;
}

export function dustDelete(row, { from, duration = 900, gap = 320, wait = duration * .6, remove = () => row.remove(), restore, onDone } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, list = row.parentNode, next = row.nextSibling, peers = () => [...list.children].filter(e => e !== row), b = row.getBoundingClientRect(), pad = 170, d = still ? 1 : Math.min(2, devicePixelRatio || 1);
  const rtl = getComputedStyle(row).direction === "rtl", end0 = rtl ? 0 : 1, at = from == null ? end0 : typeof from === "number" ? from : from.detail ? clamp((from.clientX - b.left) / b.width) : end0, picture = still ? null : snapshot(row, d), cell = Math.max(2, Math.round(1.6 * d)), grains = still ? [] : grind(picture, cell);
  let back = false;
  // the list closes once the dust has thinned, and neighbors slide from where they are on screen, so a second delete in the middle of the first one never jumps
  const slide = change => { const before = new Map(peers().map(e => [e, e.getBoundingClientRect().top])); change(); if (!still) for (const [e, y] of before) { const dy = y - e.getBoundingClientRect().top; if (Math.abs(dy) > .5) e.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: gap, delay: back ? 0 : wait, fill: "backwards", easing: "cubic-bezier(.3,0,.1,1)" }); } };
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"); let p = 0, raf = 0, last = 0, done; const finished = new Promise(r => done = r), held = row.contains(document.activeElement);
  const end = () => { canvas.remove(); if (back) row.style.visibility = ""; onDone?.(back); done(back ? "restored" : "deleted"); };
  const tick = now => { const dt = Math.min(48, now - last); last = now; p = clamp(p + (back ? -dt / duration * 1.35 : dt / duration)); ctx.clearRect(0, 0, canvas.width, canvas.height); paintDust(ctx, picture, grains, p, { from: at, cell, x: pad * d, y: pad * d, wind: 150 * d, lift: 110 * d, dir: rtl ? -1 : 1 }); if (p === (back ? 0 : 1)) { raf = 0; end(); } else raf = requestAnimationFrame(tick); };
  const run = () => { if (still) return queueMicrotask(end); last = performance.now(); if (!canvas.isConnected) document.body.append(canvas); cancelAnimationFrame(raf); tick(last); };
  if (!still) { canvas.className = "dd-dust"; canvas.setAttribute("aria-hidden", "true"); canvas.width = (b.width + pad * 2) * d; canvas.height = (b.height + pad * 2) * d; canvas.style.cssText = `left:${b.left + scrollX - pad}px;top:${b.top + scrollY - pad}px;width:${b.width + pad * 2}px;height:${b.height + pad * 2}px`; }
  // the row leaves the document now; everything after this line is only a picture
  slide(remove); run(); if (held) (peers().find(e => e === next) || peers().at(-1) || list).querySelector?.("button, a[href], [tabindex]")?.focus();
  return { finished, get progress() { return p; }, undo() { if (back) return; back = true; slide(() => restore ? restore(row) : list.insertBefore(row, next?.parentNode === list ? next : null)); if (!still) row.style.visibility = "hidden"; run(); } };
}
