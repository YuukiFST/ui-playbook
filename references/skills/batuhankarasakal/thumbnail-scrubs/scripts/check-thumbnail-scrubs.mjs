#!/usr/bin/env node
// check-thumbnail-scrubs.mjs: lists places worth a look. Zero dependencies.
//   node check-thumbnail-scrubs.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-thumbnail-scrubs.mjs --self-test
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";

const TYPES = new Set([".css", ".scss", ".pcss", ".html", ".js", ".mjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".astro"]);
const SKIP = new Set([".git", "node_modules", "dist", "build", ".next", "coverage"]);

const all = (re, s) => [...s.matchAll(new RegExp(re.source, [...new Set(re.flags + "g")].join("")))].map(m => m.index);
/** Innermost CSS rules as { selector, body, index }. */
const rules = s => [...s.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(m => ({ selector: m[1].trim(), body: m[2], index: m.index + m[1].search(/\S/) }));
const where = (s, test) => rules(s).filter(test).map(r => r.index);

const CHECKS = [
  {
    note: "touch-action: none on a thumbnail stops the page from scrolling: use pan-y",
    find: s => where(s, r => /(?:thumb|preview|album|tile)/i.test(r.selector) && /touch-action\s*:\s*none/.test(r.body)),
    bad: ".thumb { touch-action: none; }",
    good: ".thumb { touch-action: pan-y; }",
  },
  {
    note: "Every frame is fetched before anybody shows interest: create the images on the first real hover",
    find: s => all(/(?:frames|previews|thumbs)\.(?:forEach|map)\([^)]*=>\s*\{?\s*(?:const \w+ = )?new Image\(\)/, s.replace(/(?:pointerenter|mouseenter|load)[\s\S]*/, "")),
    bad: "frames.forEach(src => { const i = new Image(); i.src = src; });",
    good: "el.addEventListener(\"pointerenter\", () => frames.forEach(src => { const i = new Image(); i.src = src; }));",
  },
  {
    note: "A fade between frames shows two pictures at once while scrubbing: change them in one step",
    find: s => where(s, r => /(?:scrub|frame)[^,{]*img/i.test(r.selector) && /transition\s*:[^;]*opacity/.test(r.body)),
    bad: ".scrub-frames img { transition: opacity .3s; }",
    good: ".scrub-frames img { opacity: 0; }",
  },
];

export function inspect(source) {
  // comments are blanked, not removed, so line numbers stay right
  const s = source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/[^\n]*/g, c => c.replace(/[^\n]/g, " "));
  return CHECKS.flatMap(c => c.find(s).map(i => ({ line: s.slice(0, i).split("\n").length, note: c.note, sample: s.slice(i, i + 90).split("\n")[0].trim() }))).sort((a, b) => a.line - b.line);
}

function* files(path) {
  if (statSync(path).isFile()) { if (TYPES.has(extname(path))) yield path; return; }
  for (const e of readdirSync(path, { withFileTypes: true })) if (!e.isSymbolicLink() && !SKIP.has(e.name)) yield* files(join(path, e.name));
}

const args = process.argv.slice(2);
if (args[0] === "--self-test") {
  let failed = 0;
  CHECKS.forEach((c, i) => {
    const hit = src => inspect(src).some(h => h.note === c.note);
    if (!hit(c.bad)) { failed++; console.error(`check ${i + 1} misses its bad example`); }
    if (hit(c.good)) { failed++; console.error(`check ${i + 1} flags its good example`); }
  });
  console.log(failed ? `${failed} failed` : `${CHECKS.length * 2} examples passed`);
  process.exitCode = failed ? 1 : 0;
} else if (!args.length) {
  console.error("Usage: node check-thumbnail-scrubs.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
