// semantic-zoom.js: zooming in shows a thing in more detail, not only bigger. The thing under the fingers stays under them.
//   const zoom = semanticZoom(el, { keys: ["2026"], levels: ["year", "month", "week"], render: (level, key) => html });
//   Every layer marks what can be opened with data-key. Opening "2026-06" renders the next level for that key.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, p) => a + (b - a) * p, smooth = p => (p = clamp(p), p * p * (3 - 2 * p));
/** One movement for two layers: box A in the outer one and box B in the inner one are the same thing, and always coincide. */
export function pose(A, B, p) {
  const ratio = B.w / A.w, w = A.w * ratio ** p, q = Math.abs(ratio - 1) < .001 ? p : (w - A.w) / (B.w - A.w), x = mix(A.x, B.x, q), y = mix(A.y, B.y, q), so = w / A.w, si = w / B.w;
  return { x, y, w, out: { x: x - A.x * so, y: y - A.y * so, s: so }, in: { x: x - B.x * si, y: y - B.y * si, s: si } };
}
/** Who is visible `p` of the way: the neighbors leave first, then the thing itself changes, then its details arrive.
    The new drawing is up before the old one goes, so nothing blinks. */
export const fades = p => ({ rest: 1 - smooth(p / .42), self: 1 - smooth((p - .54) / .22), next: smooth((p - .38) / .2), detail: smooth((p - .62) / .38) });
/** Where to rest when the fingers let go. A third of the way is enough to change level, so it never flips back and forth in the middle. */
export function settle(z, base, speed, last, slack = .34) { const d = z + speed * .12 - base; return clamp(base + (Math.abs(d) < slack ? 0 : Math.sign(d) * Math.max(1, Math.round(Math.abs(d)))), 0, last); }
/** A box inside a layer, without the transforms of the moment. */
export function boxIn(el, layer) { let x = 0, y = 0; for (let e = el; e && e !== layer; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; }

/** Place two neighboring layers `p` of the way from the outer to the inner one. */
export function drawLayers(outer, inner, a, b, p) {
  const A = boxIn(a, outer), B = b === inner ? { x: 0, y: 0, w: inner.offsetWidth, h: inner.offsetHeight } : boxIn(b, inner), o = pose(A, B, p), f = fades(p), apart = Math.abs(B.w / A.w - 1) < .2 ? 140 * p : 0;
  for (const [el, t] of [[outer, o.out], [inner, o.in]]) { el.style.transformOrigin = "0 0"; el.style.transform = `translate(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px) scale(${t.s.toFixed(4)})`; }
  outer.style.setProperty("--sz-rest", f.rest); outer.style.setProperty("--sz-self", f.self); outer.style.setProperty("--sz-apart", apart + "px"); inner.style.setProperty("--sz-self", f.next); inner.style.setProperty("--sz-rest", b === inner ? 1 : f.detail); inner.style.setProperty("--sz-apart", "0px");
  outer.removeAttribute("data-whole");
  for (const e of outer.querySelectorAll("[data-key], [data-rest]")) { const me = e === a; e.toggleAttribute("data-self", me); if (!me) e.style.setProperty("--sz-side", boxIn(e, outer).y < A.y ? -1 : 1); }
  if (b !== inner) b.toggleAttribute("data-self", true); else inner.toggleAttribute("data-whole", true);
}

export function semanticZoom(root, { levels, keys, render, onLevel, duration = 420 } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), last = levels.length - 1, fingers = new Map(); let z = keys.length - 1, base = z, raf = 0, start = null, speed = 0, layers = [], wheel = 0; keys = [...keys]; root.classList.add("sz"); root.tabIndex = root.tabIndex < 0 ? 0 : root.tabIndex; const live = document.createElement("p"); live.className = "sz-live"; live.setAttribute("role", "status"); root.append(live);
  const layer = i => { const old = layers[i]; if (old?.key === keys[i]) return old.el; old?.el.remove(); if (keys[i] == null) return layers[i] = null; const el = document.createElement("div"), out = render(levels[i], keys[i]); el.className = "sz-layer"; el.dataset.level = levels[i]; typeof out === "string" ? el.innerHTML = out : el.append(out); root.append(el); layers[i] = { key: keys[i], el }; return el; };
  const find = (el, key) => [...el.querySelectorAll("[data-key]")].find(e => e.dataset.key === key);
  const draw = () => {
    const i = Math.min(Math.floor(z + 1e-6), last), p = z - i; layers.forEach((l, k) => { if (l) { const on = k === i || (k === i + 1 && p > .001); l.el.hidden = !on; l.el.inert = k !== base; } });
    const a = layer(i); a.hidden = false; a.inert = i !== base; if (p <= .001 || !keys[i + 1]) { for (const [k, v] of [["--sz-rest", 1], ["--sz-self", 1], ["--sz-apart", "0px"]]) a.style.setProperty(k, v); a.style.transform = ""; return; }
    const b = layer(i + 1); b.hidden = false; b.inert = i + 1 !== base; const cell = find(a, keys[i + 1]); if (cell) drawLayers(a, b, cell, find(b, keys[i + 1]) || b, p);
  };
  const arrive = (focus, from) => { const el = layer(base); draw(); live.textContent = el.querySelector("[data-title]")?.textContent || `${levels[base]} ${keys[base]}`; onLevel?.(levels[base], keys[base]); if (focus) (from != null && find(el, from) || el.querySelector("[data-key]") || root).focus?.({ preventScroll: true }); };
  const go = (to, focus) => { to = clamp(to, 0, last); while (keys[to] == null) to--; const from = z, prev = base, t0 = performance.now(), child = keys[to + 1]; base = to; cancelAnimationFrame(raf); if (still.matches || from === to) { z = to; draw(); if (prev !== to) arrive(focus, child); return; }
    const tick = now => { const p = clamp((now - t0) / (duration * Math.max(1, Math.abs(to - from) * .8))); z = mix(from, to, 1 - (1 - p) ** 3); if (p === 1) z = to; draw(); if (p < 1) raf = requestAnimationFrame(tick); else { raf = 0; if (prev !== to) arrive(focus, child); } }; raf = requestAnimationFrame(tick); };
  /** Choose what is opened: the nearest thing to this point, at the level we rest on. */
  const aim = (x, y) => { const el = layers[base]?.el; if (!el || base === last) return; const all = [...el.querySelectorAll("[data-key]")]; let best = null, near = 1e9; for (const e of all) { const r = e.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < near) { near = d; best = e; } } if (best) { keys[base + 1] = best.dataset.key; keys.length = base + 2; } };
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const move = to => { z = clamp(to, 0, keys.length - 1); draw(); };
  const on = {
    pointerdown: e => { if (e.pointerType === "mouse") return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { cancelAnimationFrame(raf); raf = 0; const s = spread(); if (z === base) aim(s.x, s.y); start = { d: s.d, z, t: performance.now(), last: z }; for (const id of fingers.keys()) root.setPointerCapture(id); } },
    pointermove: e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (start && fingers.size === 2) { const to = start.z + Math.log2(spread().d / start.d) / 1.25, now = performance.now(); speed = mix(speed, (to - start.last) / Math.max(8, now - start.t) * 1000, .4); start.t = now; start.last = to; move(to); } },
    pointerup: e => { fingers.delete(e.pointerId); if (start) { start = null; go(settle(z, base, speed, keys.length - 1)); speed = 0; } },
    click: e => { const cell = e.target.closest?.("[data-key]"); if (cell && layers[base]?.el.contains(cell) && base < last) { keys[base + 1] = cell.dataset.key; keys.length = base + 2; go(base + 1, e.detail === 0); } },
    // a trackpad pinch arrives as a wheel with ctrl held; a plain wheel still scrolls the page
    wheel: e => { if (!e.ctrlKey) return; e.preventDefault(); if (!wheel) { cancelAnimationFrame(raf); aim(e.clientX, e.clientY); } move(z - e.deltaY * (e.deltaMode ? 12 : 1) * .012); clearTimeout(wheel); wheel = setTimeout(() => { wheel = 0; go(settle(z, base, 0, keys.length - 1)); }, 140); },
    keydown: e => { const cell = document.activeElement.closest?.("[data-key]"); if (["+", "="].includes(e.key) && !e.metaKey && !e.ctrlKey && base < last) { e.preventDefault(); if (cell && root.contains(cell)) { keys[base + 1] = cell.dataset.key; keys.length = base + 2; } go(base + 1, true); } else if ((e.key === "-" && !e.metaKey && !e.ctrlKey || e.key === "Escape") && base > 0) { e.preventDefault(); go(base - 1, true); } },
  };
  on.pointercancel = on.pointerup; for (const k in on) root.addEventListener(k, on[k], k === "wheel" ? { passive: false } : undefined); draw(); const ro = new ResizeObserver(draw); ro.observe(root);
  return { get level() { return levels[base]; }, get key() { return keys[base]; }, get zoom() { return z; }, open(key) { keys[base + 1] = key; keys.length = base + 2; go(base + 1); }, out: () => go(base - 1), destroy() { cancelAnimationFrame(raf); clearTimeout(wheel); ro.disconnect(); for (const k in on) root.removeEventListener(k, on[k]); for (const l of layers) l?.el.remove(); live.remove(); root.classList.remove("sz"); } };
}
