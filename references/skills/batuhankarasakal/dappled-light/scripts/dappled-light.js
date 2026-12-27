// dappled-light.js: sunlight through a window and leaves, falling across a card and moving slowly.
//   const light = dappledLight(card, { panes: [2, 3] }); light.cloud(); light.pause(); light.destroy();

const rand = seed => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 2 ** 32;
/** Slow wind, about -1 to 1. Three sines that all fit into `loop` seconds, so it never jumps. */
export const wind = (t, phase = 0, loop = 60) => [[9, .55], [5, .3], [2.9, .15]].reduce((s, [p, a], i) => s + a * Math.sin(2 * Math.PI * (Math.max(1, Math.round(loop / p)) * t / loop + phase * (i + 1))), 0);

// one silhouette, blurred: the shape is drawn off the canvas and only its shadow lands on it (works in every browser)
function soft(ctx, path, blur, color, rule = "nonzero") { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur * 2; ctx.shadowOffsetX = 9000; ctx.translate(-9000, 0); ctx.fill(path, rule); ctx.restore(); }

function branch(path, r, t, loop, u, { x, y, angle, length, leaves, size, bend, breeze }) {
  const phase = r(), a0 = angle + wind(t, phase, loop) * .05 * breeze; let px = x * u, py = y * u;
  for (let i = 0; i < leaves; i++) {
    const p = i / (leaves - 1), a = a0 + bend * p + wind(t, phase - p * .2, loop) * .06 * p * breeze, d = length * u / leaves, nx = px + Math.cos(a) * d, ny = py + Math.sin(a) * d, w = (1 - p * .6) * u * .0085;
    path.moveTo(px - Math.sin(a) * w, py + Math.cos(a) * w); path.lineTo(nx, ny); path.lineTo(px + Math.sin(a) * w, py - Math.cos(a) * w); path.closePath(); px = nx; py = ny;
    for (const side of i === leaves - 1 ? [0] : [i % 2 ? 1 : -1]) {
      // leaves face every way, so some are seen almost edge on; the light ones at the tip move most
      const turn = r(), l = size * u * (.62 + r() * .5) * (1 - .45 * p), b = a + side * (.5 + r() * .5) + wind(t, phase - p * .3 + r() * .25, loop) * (.08 + .14 * p) * breeze, wide = l * (.13 + .19 * turn), c = Math.cos(b), s = Math.sin(b), at = (f, k) => [px + c * l * f - s * wide * k, py + s * l * f + c * wide * k];
      path.moveTo(px, py); path.bezierCurveTo(...at(.22, 1.15), ...at(.7, .95), ...at(1, .1)); path.bezierCurveTo(...at(.75, -.7), ...at(.25, -1.05), px, py); path.closePath();
    }
  }
}

/** Paint the shade for time `t` (seconds). `cloud` 0 to 1 takes the sun away. Alpha is the shade, light is left clear. */
export function paintShade(ctx, w, h, t, { panes = [2, 3], seed = 7, loop = 60, cloud = 0, breeze = 1, color = "#7d808c" } = {}) {
  const u = Math.sqrt(w * h), r = rand(seed), dim = 1 + cloud * 1.6; ctx.clearRect(0, 0, w, h);
  if (panes) { // the window: everything outside the glass is shade; the sun comes from the top left, so the panes lean
    const [cols, rows] = panes, frame = new Path2D(), slow = wind(t, .3, loop) * .012 * u * breeze, pw = 1.04 * u / cols, ph = 1.12 * u / rows, gap = .042 * u, x0 = .16 * u + slow, y0 = -.14 * u;
    frame.rect(-u, -u, 4 * u, 4 * u);
    const at = (x, y) => [x0 + x + y * .34, y0 + y + x * .16];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * pw + gap / 2, b = (i + 1) * pw - gap / 2, c = j * ph + gap / 2, d = (j + 1) * ph - gap / 2; frame.moveTo(...at(a, c)); frame.lineTo(...at(b, c)); frame.lineTo(...at(b, d)); frame.lineTo(...at(a, d)); frame.closePath(); }
    soft(ctx, frame, .013 * u * dim, color, "evenodd");
  }
  // far leaves are pale and very soft, near ones darker with a firmer edge: that difference is what looks like a photo
  for (const [n, blur, alpha, size] of [[4, .03, .5, .26], [4, .0085, .9, .19]]) {
    const leaves = new Path2D(); for (let i = 0; i < n; i++) branch(leaves, r, t, loop, u, { x: 1.42 - i * .27 + r() * .1, y: -.16 - r() * .1, angle: 1.95 + r() * .45, length: 1.12 - i * .17 + r() * .2, leaves: 19 - 2 * i, size, bend: -.35 + r() * .5, breeze });
    ctx.globalAlpha = alpha; soft(ctx, leaves, blur * u * dim, color); ctx.globalAlpha = 1;
  }
  if (cloud) { ctx.globalAlpha = cloud * .72; ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
}

const lum = c => c.slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
/** The strongest shade (0 to `max`) that still leaves `ink` readable on `paper` in full shadow. Colors are [r, g, b]. */
export function safeStrength(ink, paper, shade, { min = 4.5, max = .5 } = {}) {
  for (let s = max; s > 0; s -= .01) { const k = c => lum(c.map((v, i) => v * (1 - s + s * shade[i] / 255))), a = k(ink), b = k(paper); if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= min) return +s.toFixed(2); }
  return 0;
}

export function dappledLight(host, { panes = [2, 3], seed = 7, strength = .5, breeze = 1, color = "#7d808c", fps = 30 } = {}) {
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)"); canvas.className = "dl-shade"; canvas.setAttribute("aria-hidden", "true"); host.classList.add("dl"); host.append(canvas);
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgb = c => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data]; };
  let raf = 0, t = 0, last = 0, seen = true, paused = false, from = -1e9, long = 1, w = 1, h = 1;
  const cover = () => { const p = (t - from) / long; return p > 0 && p < 1 ? Math.min(1, Math.sin(Math.PI * p) * 1.5) : 0; };
  const draw = () => paintShade(ctx, w, h, t, { panes, seed, color, breeze, cloud: cover() });
  const tick = now => { raf = requestAnimationFrame(tick); if (now - last < 1000 / fps - 2) return; t += Math.min(.1, (now - last) / 1000); last = now; draw(); };
  const run = () => { cancelAnimationFrame(raf); raf = 0; if (seen && !paused && !still.matches && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  /** Read the colors of the words under the light and keep the shade light enough for them. */
  const guard = () => { const paper = rgb(getComputedStyle(host).backgroundColor), words = [...host.querySelectorAll("*")].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())); canvas.style.opacity = Math.min(strength, ...words.map(e => safeStrength(rgb(getComputedStyle(e).color), paper[3] ? paper : [255, 255, 255], rgb(color), { max: strength }))); };
  // a third of the size is plenty for something this soft
  const ro = new ResizeObserver(() => { w = canvas.width = Math.max(1, Math.ceil(host.clientWidth / 3)); h = canvas.height = Math.max(1, Math.ceil(host.clientHeight / 3)); draw(); }), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
  ro.observe(host); io.observe(host); still.addEventListener("change", run); document.addEventListener("visibilitychange", run); guard();
  return { canvas, guard, get running() { return !!raf; }, cloud(seconds = 6) { from = t; long = seconds; }, pause() { paused = true; run(); }, play() { paused = false; run(); }, destroy() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); still.removeEventListener("change", run); document.removeEventListener("visibilitychange", run); canvas.remove(); host.classList.remove("dl"); } };
}
