// thumbnail-scrubs.js: move across a thumbnail to flick through what is inside, without opening it.
//   scrubThumb(link, { frames: ["a-small.jpg", …], label: "photo" });   link = <a href><img …></a>

/** Which of `n` frames sits under `x` on a thumbnail `width` px wide. `edge` px on each side still belong to the first and last. */
export const frameAt = (x, width, n, { rtl = false, edge = 12 } = {}) => { const p = Math.min(.9999, Math.max(0, (x - edge) / Math.max(1, width - edge * 2))); return Math.floor((rtl ? .9999 - p : p) * n); };
/** The best frame that has arrived: the one asked for, or its nearest neighbor. */
export const nearest = (i, ready) => { for (let d = 0; d < ready.length; d++) { if (ready[i - d]) return i - d; if (ready[i + d]) return i + d; } return -1; };

export function scrubThumb(link, { frames, label = "photo", wait = 80, slop = 8, onFrame } = {}) {
  const cover = link.querySelector("img"), n = frames.length, layer = document.createElement("span"), bar = document.createElement("span"), live = document.createElement("span"), imgs = [], ready = Array(n).fill(false);
  link.classList.add("ts"); link.draggable = cover.draggable = false; layer.className = "ts-frames"; bar.className = "ts-bar"; live.className = "ts-live"; live.setAttribute("role", "status"); for (const e of [layer, bar]) e.setAttribute("aria-hidden", "true"); bar.append(...frames.map(() => document.createElement("i"))); link.append(layer, bar, live);
  let index = -1, shown = -1, timer = 0, box = null, start = null, dragged = false;
  const paint = () => { const k = index < 0 ? -1 : nearest(index, ready); if (k !== shown) { imgs[shown]?.removeAttribute("data-on"); imgs[k]?.setAttribute("data-on", ""); shown = k; } [...bar.children].forEach((s, i) => s.toggleAttribute("data-on", i === index)); link.toggleAttribute("data-scrubbing", index >= 0); };
  // small frames, asked for only once somebody means it, the ones near the pointer first
  const load = () => { clearTimeout(timer); if (imgs.length) return; const from = Math.max(0, index); frames.forEach((src, i) => { imgs[i] = Object.assign(new Image(), { alt: "", decoding: "async", draggable: false }); }); layer.append(...imgs); [...imgs.keys()].sort((a, b) => Math.abs(a - from) - Math.abs(b - from)).forEach(i => { imgs[i].src = frames[i]; imgs[i].decode().then(() => { ready[i] = true; paint(); }, () => {}); }); };
  const to = i => { if (i === index) return; index = i; paint(); if (i >= 0) onFrame?.(i); };
  const measure = () => { box = link.getBoundingClientRect(); }, at = e => frameAt(e.clientX - box.left, box.width, n, { rtl: getComputedStyle(link).direction === "rtl" });
  const reset = () => { clearTimeout(timer); start = null; live.textContent = ""; to(-1); };
  const on = {
    // a pointer passing over on its way elsewhere loads nothing
    pointerenter: e => { measure(); if (e.pointerType === "mouse") { clearTimeout(timer); timer = setTimeout(load, wait); to(at(e)); } },
    pointerdown: e => { measure(); dragged = false; if (e.pointerType !== "mouse") { start = e; timer = setTimeout(load, wait); } },
    // the browser keeps vertical swipes for the page (touch-action: pan-y); sideways ones arrive here
    pointermove: e => { if (e.pointerType === "mouse") return to(at(e)); if (!start) return; if (!dragged && Math.abs(e.clientX - start.clientX) < slop) return; if (!dragged) { dragged = true; link.setPointerCapture(e.pointerId); load(); } to(at(e)); },
    pointerleave: e => { if (e.pointerType === "mouse") reset(); }, pointerup: e => { if (e.pointerType !== "mouse") reset(); }, pointercancel: reset, blur: reset,
    click: e => { if (dragged) { e.preventDefault(); dragged = false; } },
    keydown: e => { const rtl = getComputedStyle(link).direction === "rtl", d = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key]; if (d) { e.preventDefault(); to(Math.max(0, Math.min(n - 1, index < 0 ? (d > 0 ? 0 : n - 1) : index + d))); load(); live.textContent = `${label} ${index + 1} of ${n}`; } else if (e.key === "Escape" && index >= 0) { e.preventDefault(); reset(); } },
  };
  for (const k in on) link.addEventListener(k, on[k]); addEventListener("scroll", measure, { passive: true, capture: true });
  return { get index() { return index; }, get shown() { return shown; }, show: to, reset, destroy() { clearTimeout(timer); for (const k in on) link.removeEventListener(k, on[k]); removeEventListener("scroll", measure, { capture: true }); for (const e of [layer, bar, live]) e.remove(); link.classList.remove("ts"); link.removeAttribute("data-scrubbing"); } };
}
