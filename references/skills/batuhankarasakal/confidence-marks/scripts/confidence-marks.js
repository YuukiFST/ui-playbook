// confidence-marks.js: marks the words a model wasn't sure of, and lets people settle them in two taps.
//   <span data-confidence=".58" data-options='["4th","14th"]' data-why="Noisy at 0:42">14th</span>
//   const marks = confidenceMarks(transcript, { onResolve(el, value, was) {} });

/** Three levels, no numbers: most words are "sure" and get nothing. */
export const levelOf = (p, { sure = .85, likely = .6 } = {}) => p >= sure ? "sure" : p >= likely ? "likely" : "unsure";
/** Turns [{ text, confidence, options, why }] into text and marks. Everything is set as text, never as HTML. */
export function render(words, limits) { const f = document.createDocumentFragment(); words.forEach((w, i) => { if (i && !/^[.,;:!?)]/.test(w.text)) f.append(" "); if (w.confidence == null || levelOf(w.confidence, limits) === "sure") return f.append(w.text); const s = document.createElement("span"); s.textContent = w.text; s.dataset.confidence = w.confidence; if (w.options) s.dataset.options = JSON.stringify(w.options); if (w.why) s.dataset.why = w.why; f.append(s); }); f.normalize(); return f; }
/** The card opens towards the nearer edge of the text, so it covers as little of the sentence as possible. */
export function place(mark, box, text, view, gap = 8, edge = 8) {
  const above = mark.y - gap - box.h >= edge, below = mark.y + mark.h + gap + box.h <= view.h - edge, up = (mark.y - text.y <= text.y + text.h - mark.y - mark.h ? above : above && !below);
  return { x: Math.max(edge, Math.min(view.w - box.w - edge, mark.x + mark.w / 2 - box.w / 2)), y: up ? mark.y - gap - box.h : mark.y + mark.h + gap, side: up ? "above" : "below" };
}

export function confidenceMarks(root, { limits, labels = { unsure: "not sure", likely: "check this" }, keep = "Keep", onResolve } = {}) {
  const card = document.createElement("div"), live = document.createElement("div"); card.className = "cm-card"; card.setAttribute("popover", "auto"); card.setAttribute("role", "dialog"); live.className = "cm-live"; live.setAttribute("role", "status"); document.body.append(card, live);
  let open = null, timers = new Set(); const all = () => [...root.querySelectorAll("[data-level]")];
  function scan() { root.querySelectorAll("[data-confidence]:not([data-level])").forEach(el => { const l = levelOf(+el.dataset.confidence, limits); if (l === "sure") return; el.dataset.level = l; el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-haspopup", "dialog"); el.setAttribute("aria-label", `${el.textContent}, ${labels[l]}`); }); }
  function show(el) {
    const now = el.textContent, opts = [...new Set([now, ...JSON.parse(el.dataset.options || "[]")])]; card.replaceChildren(); card.setAttribute("aria-label", `“${now}”, ${labels[el.dataset.level]}`);
    opts.forEach((o, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = o; if (!i) b.setAttribute("aria-label", `${keep} ${o}`); b.toggleAttribute("data-now", !i); b.onclick = () => resolve(el, o); card.append(b); });
    if (el.dataset.why) { const p = document.createElement("p"); p.textContent = el.dataset.why; card.append(p); }
    open = el; el.setAttribute("aria-expanded", "true"); card.showPopover(); put(); card.firstChild.focus({ preventScroll: true });
  }
  // a mark can wrap onto two lines: the card belongs to the line where it starts
  const put = () => { if (!open) return; const m = open.getClientRects()[0], t = root.getBoundingClientRect(); if (!m) return; const p = place({ x: m.x, y: m.y, w: m.width, h: m.height }, { w: card.offsetWidth, h: card.offsetHeight }, { y: t.y, h: t.height }, { w: innerWidth, h: innerHeight }); card.style.left = p.x + "px"; card.style.top = p.y + "px"; card.dataset.side = p.side; };
  function resolve(el, value) {
    const was = el.textContent; if (!el.dataset.level) return; el.textContent = value; for (const a of ["role", "tabindex", "aria-haspopup", "aria-expanded", "aria-label", "data-confidence"]) el.removeAttribute(a); delete el.dataset.level; el.dataset.settled = "";
    const t = setTimeout(() => { el.removeAttribute("data-settled"); timers.delete(t); }, 700); timers.add(t); const left = all(); open = null; if (card.matches(":popover-open")) card.hidePopover();
    live.textContent = `${value === was ? "Kept" : "Changed to"} ${value}. ${left.length ? `${left.length} left to check` : "Nothing left to check"}.`; next(el)?.focus(); onResolve?.(el, value, was);
  }
  const next = from => { const l = all(); return l.find(e => !from || from.compareDocumentPosition(e) & 4) || l[0]; };
  const click = e => { const el = e.target.closest?.("[data-level]"); if (el && root.contains(el)) { e.preventDefault(); show(el); } }, key = e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset?.level) { e.preventDefault(); show(e.target); } };
  const arrows = e => { const b = [...card.querySelectorAll("button")], i = b.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && i >= 0) { e.preventDefault(); b[(i + d + b.length) % b.length].focus(); } };
  const toggle = e => { if (e.newState === "closed" && open) { open.setAttribute("aria-expanded", "false"); open.focus({ preventScroll: true }); open = null; } };
  root.addEventListener("click", click); root.addEventListener("keydown", key); card.addEventListener("keydown", arrows); card.addEventListener("toggle", toggle); addEventListener("scroll", put, true); addEventListener("resize", put); scan();
  return { scan, get left() { return all().length; }, next: () => { const n = next(document.activeElement); n?.focus(); return n; }, accept: (el, value = el.textContent) => resolve(el, value), acceptAll: () => all().forEach(el => resolve(el, el.textContent)), destroy() { timers.forEach(clearTimeout); root.removeEventListener("click", click); root.removeEventListener("keydown", key); removeEventListener("scroll", put, true); removeEventListener("resize", put); all().forEach(el => { ["role", "tabindex", "aria-haspopup", "aria-expanded", "aria-label", "data-level"].forEach(a => el.removeAttribute(a)); }); card.remove(); live.remove(); } };
}
