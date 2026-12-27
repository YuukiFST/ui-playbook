// index-rails.js: the A to Z strip beside a long list. Letters bend away from the finger and the list keeps up.
//   indexRail(scroller);   // scroller holds sections marked [data-letter="A"], in order

/** Pose of a letter `d` rows from the finger: how far it leans out (0 to 1), its size, and how many rows it makes way. */
export function wave(d, { size = 2.6, reach = 2.5, spread = .7 } = {}) {
  const lean = Math.exp(-((d / reach) ** 2)), near = Math.exp(-((d / 1.15) ** 2));
  return { lean, scale: 1 + (size - 1) * near, shift: spread * d * Math.exp(-((d / 2.6) ** 2)) };
}
/** Which letter a point on the rail means. The ends reach past the rail, so the first and last are easy to hit. */
export const letterAt = (y, height, count) => Math.max(0, Math.min(count - 1, Math.floor(y / height * count)));

export function indexRail(scroller, { label = "Jump to letter", onLetter } = {}) {
  const sections = [...scroller.querySelectorAll("[data-letter]")], names = sections.map(s => s.dataset.letter), n = names.length, still = matchMedia("(prefers-reduced-motion: reduce)");
  const rail = document.createElement("div"); rail.className = "ir"; rail.tabIndex = 0;
  Object.entries({ role: "slider", "aria-orientation": "vertical", "aria-label": label, "aria-valuemin": 1, "aria-valuemax": n }).forEach(([k, v]) => rail.setAttribute(k, v));
  rail.innerHTML = names.map(() => "<span aria-hidden=true></span>").join(""); const cells = [...rail.children]; cells.forEach((c, i) => c.textContent = names[i]);
  scroller.after(rail);
  let height = 1, tops = [], index = 0, y = 0, amount = 0, held = false, keys = false, raf = 0, last = 0, goal = null, pos = 0, box = null;
  const rtl = () => getComputedStyle(rail).direction === "rtl";

  /** Draws the wave for a finger at `at` (px down the rail), opened by `open` (0 to 1). */
  function show(at, open, on = letterAt(at, height, n)) {
    const row = height / n, f = at / row - .5, side = rtl() ? 1 : -1;
    cells.forEach((c, i) => { const w = wave(i - f), far = open < .001; c.style.transform = far ? "" : `translate(calc(var(--ir-push) * ${(side * w.lean * open).toFixed(4)}), ${(w.shift * row * open).toFixed(2)}px) scale(${(1 + (w.scale - 1) * open).toFixed(4)})`; c.toggleAttribute("data-on", i === on); });
    rail.toggleAttribute("data-open", open > .02);
  }
  const mark = i => { index = i; rail.setAttribute("aria-valuenow", i + 1); rail.setAttribute("aria-valuetext", names[i]); };
  const tick = now => {
    const dt = Math.min(48, now - last), to = held || keys ? 1 : 0; last = now;
    amount = still.matches ? 0 : to + (amount - to) * Math.exp(-dt / (to ? 55 : 90)); if (Math.abs(to - amount) < .004) amount = still.matches ? 0 : to;
    if (goal !== null) { pos += (goal - pos) * (1 - Math.exp(-dt / 40)); if (Math.abs(goal - pos) < .6 || still.matches) { pos = goal; goal = null; } scroller.scrollTop = pos; }
    show(y, amount, index); raf = goal !== null || (amount !== to && !still.matches) ? requestAnimationFrame(tick) : 0;
  };
  const go = () => { last = performance.now(); raf ||= requestAnimationFrame(tick); };
  function jump(i, moved = true) { if (i !== index && moved) { navigator.vibrate?.(3); onLetter?.(names[i], sections[i]); } mark(i); if (goal === null) pos = scroller.scrollTop; goal = Math.min(tops[i], scroller.scrollHeight - scroller.clientHeight); go(); }
  const measure = () => { height = rail.clientHeight || 1; const s = scroller.getBoundingClientRect().top - scroller.scrollTop; tops = sections.map(e => e.getBoundingClientRect().top - s); rail.toggleAttribute("data-tight", height / n < 12); follow(); };
  // scrolling the list by hand moves the marked letter along
  const follow = () => { if (held || goal !== null) return; let i = tops.findLastIndex(t => t <= scroller.scrollTop + 2); i = Math.max(0, i); if (i !== index || !rail.hasAttribute("aria-valuenow")) mark(i); show(y, amount, index); };
  const at = e => { y = Math.max(0, Math.min(height, e.clientY - box.top)); jump(letterAt(y, height, n)); };
  const on = {
    pointerdown: e => { if (e.button || !e.isPrimary) return; measure(); box = rail.getBoundingClientRect(); held = true; keys = false; rail.setPointerCapture(e.pointerId); at(e); },
    pointermove: e => { if (held) at(e); },
    pointerup: () => { held = false; go(); }, pointercancel: () => { held = false; go(); },
    keydown: e => { let i = { ArrowDown: index + 1, ArrowUp: index - 1, ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: n - 1, PageDown: index + 5, PageUp: index - 5 }[e.key]; if (i === undefined && e.key.length === 1 && !e.metaKey && !e.ctrlKey) { const k = e.key.toLocaleUpperCase(); i = names.indexOf(k); if (i < 0) return; } if (i === undefined) return; e.preventDefault(); i = Math.max(0, Math.min(n - 1, i)); keys = true; y = (i + .5) / n * height; jump(i); },
    blur: () => { keys = false; go(); },
  };
  for (const k in on) rail.addEventListener(k, on[k]); scroller.addEventListener("scroll", follow, { passive: true });
  const ro = new ResizeObserver(measure); ro.observe(scroller); ro.observe(rail); measure();
  return { rail, show, measure, jump: name => { const i = names.indexOf(name); if (i >= 0) jump(i); }, get letter() { return names[index]; }, get tops() { return tops; }, destroy() { cancelAnimationFrame(raf); ro.disconnect(); scroller.removeEventListener("scroll", follow); rail.remove(); } };
}
