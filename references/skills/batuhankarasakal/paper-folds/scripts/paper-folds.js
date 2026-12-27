// paper-folds.js: panels that unfold like a map, each hinged on the one before.
//   const map = paperFold(document.querySelector(".pf"), document.querySelector(".pf button"));   map.toggle();

/**
 * Where every panel is when the angles are `a` (radians, 0 flat, about 1.57 shut). The first panel never moves.
 * Folds alternate: one leans away from you, the next comes back. Returns y and z of its top edge, its turn, and the height it covers.
 */
export function pleats(heights, a) { let y = heights[0], z = 0; return heights.map((h, i) => { if (!i) return { y: 0, z: 0, turn: 0, h }; const t = a[i], s = i % 2 ? -1 : 1, p = { y, z, turn: s * t, h: h * Math.cos(t) }; y += p.h; z += s * h * Math.sin(t); return p; }); }
/** Paint for a panel: light comes from above, so the ones that lean away go dark and the ones that come back catch it. */
export function facet(turn) { const k = Math.min(1, Math.abs(turn) / 1.5); if (k < .002) return "none"; return turn < 0 ? `linear-gradient(rgb(20 18 30 / ${(.16 * k).toFixed(3)}), rgb(20 18 30 / ${(.58 * k ** .8).toFixed(3)}))` : `linear-gradient(rgb(20 18 30 / ${(.24 * k ** 1.2).toFixed(3)}), rgb(255 255 255 / ${(.12 * k).toFixed(3)}) 70%)`; }
/** Angle of panel `i` when the whole is `p` open: the top ones open first. */
export const angle = (p, i, n, stagger = .42) => { const s = stagger * (i - 1) / Math.max(1, n - 2), q = Math.min(1, Math.max(0, (p - s) / (1 - stagger))); return Math.PI / 2 * (1 - q); };

export function paperFold(root, button, { duration = 760, open = false, onToggle } = {}) {
  const panels = [...root.querySelectorAll(":scope > [data-panel]")], n = panels.length, still = matchMedia("(prefers-reduced-motion: reduce)"); let goal = +open, p = goal, v = 0, raf = 0, last = 0, H = null;
  const rest = () => { raf = 0; H = null; root.removeAttribute("data-moving"); root.toggleAttribute("data-closed", !goal); root.style.height = ""; root.style.setProperty("--pf-lip", goal ? "0px" : "var(--pf-radius, 16px)"); panels.forEach((e, i) => { e.style.transform = ""; e.style.removeProperty("--pf-shade"); if (i) e.inert = !goal; }); };
  // heights are read once per run, while everything lies flat
  const lift = () => { if (H) return; root.removeAttribute("data-closed"); root.removeAttribute("data-moving"); H = panels.map(e => e.offsetHeight); root.setAttribute("data-moving", ""); };
  const draw = () => { const P = pleats(H, H.map((_, i) => angle(p, i, n))); panels.forEach((e, i) => { if (!i) return; const q = P[i]; e.style.transform = `translate3d(0,${q.y.toFixed(2)}px,${q.z.toFixed(2)}px) rotateX(${q.turn.toFixed(4)}rad)`; e.style.setProperty("--pf-shade", facet(q.turn)); }); root.style.height = P.reduce((s, q) => s + q.h, 0).toFixed(2) + "px"; root.style.setProperty("--pf-lip", `calc(var(--pf-radius, 16px) * ${Math.max(0, 1 - p * 8).toFixed(3)})`); };
  const w = 2 * Math.PI / (duration / 1000), tick = now => { const dt = Math.min(.034, (now - last) / 1000); last = now; for (let t = dt; t > 0; t -= .004) { const h = Math.min(.004, t); v += (w * w * (goal - p) - 2 * w * v) * h; p += v * h; } if (Math.abs(goal - p) < .001 && Math.abs(v) < .02) { p = goal; v = 0; return rest(); } draw(); raf = requestAnimationFrame(tick); };
  const to = g => { g = +g; if (g === goal) return; goal = g; button?.setAttribute("aria-expanded", String(!!g)); if (!g && button && panels.some((e, i) => i && e.contains(document.activeElement))) button.focus({ preventScroll: true }); onToggle?.(!!g); if (still.matches) { p = g; v = 0; cancelAnimationFrame(raf); return rest(); } lift(); draw(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const click = () => to(!goal), key = e => { if (e.key === "Escape" && goal) { e.stopPropagation(); to(0); button?.focus(); } }; button?.addEventListener("click", click); root.addEventListener("keydown", key); button?.setAttribute("aria-expanded", String(!!goal)); rest();
  return { open: () => to(1), close: () => to(0), toggle: click, get isOpen() { return !!goal; }, get progress() { return p; }, destroy() { cancelAnimationFrame(raf); goal = 1; rest(); button?.removeEventListener("click", click); root.removeEventListener("keydown", key); button?.removeAttribute("aria-expanded"); } };
}
