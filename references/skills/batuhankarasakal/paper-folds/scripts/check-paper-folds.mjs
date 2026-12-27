#!/usr/bin/env node
// check-paper-folds.mjs: lists places worth a look. Zero dependencies.
//   node check-paper-folds.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-paper-folds.mjs --self-test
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
    note: "Panels tilt without perspective in this file, so they only get shorter",
    find: s => /perspective/.test(s) ? [] : where(s, r => /(?:fold|panel|pleat)/i.test(r.selector) && /rotateX\(/.test(r.body)).slice(0, 1),
    bad: ".fold-panel { transform: rotateX(-60deg); }",
    good: ".fold { perspective: 1100px; } .fold-panel { transform: rotateX(-60deg); }",
  },
  {
    note: "Every panel turns around its middle, so the paper comes apart at the creases: hinge it on its top edge",
    find: s => /transform-origin|transformOrigin/.test(s) ? [] : all(/panels?\w*[\s\S]{0,120}?style\.transform\s*=\s*`rotateX\(/i, s),
    bad: "panels.forEach(p => { p.style.transform = `rotateX(${a}deg)`; });",
    good: "panels.forEach(p => { p.style.transformOrigin = \"50% 0\"; p.style.transform = `rotateX(${a}deg)`; });",
  },
  {
    note: "A spring that overshoots folds flat paper the wrong way: let it stop without a bounce",
    find: s => where(s, r => /(?:fold|pleat|crease)/i.test(r.selector) && /transition\s*:[^;]*cubic-bezier\([^)]*,\s*1\.\d/.test(r.body)),
    bad: ".fold { transition: transform .5s cubic-bezier(.3, 1.6, .5, 1); }",
    good: ".fold { transition: transform .5s cubic-bezier(.3, .7, .2, 1); }",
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
  console.error("Usage: node check-paper-folds.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
