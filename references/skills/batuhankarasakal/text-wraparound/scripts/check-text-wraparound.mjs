#!/usr/bin/env node
// check-text-wraparound.mjs: lists places worth a look. Zero dependencies.
//   node check-text-wraparound.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-text-wraparound.mjs --self-test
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
    note: "Words are measured while the shape moves, which lays the page out on every frame: measure the widths once and fill lines with arithmetic",
    find: s => all(/(?:mousemove|pointermove)[\s\S]{0,260}?\bwords?\b[\s\S]{0,160}?(?:getBoundingClientRect|offsetWidth|getClientRects)/, s),
    bad: "shape.addEventListener(\"pointermove\", e => { words.forEach(w => place(w, w.offsetWidth)); });",
    good: "shape.addEventListener(\"pointermove\", e => { place(layout(widths, at(e))); });",
  },
  {
    note: "shape-outside only works on a float: add float, or it does nothing",
    find: s => where(s, r => /shape-outside\s*:/.test(r.body) && !/float\s*:/.test(r.body)),
    bad: ".photo { shape-outside: circle(); }",
    good: ".photo { float: left; shape-outside: circle(); }",
  },
  {
    note: "shape-outside with no shape-margin: the text touches the picture",
    find: s => where(s, r => /shape-outside\s*:/.test(r.body) && !/shape-margin\s*:|margin(?:-\w+)*\s*:/.test(r.body)),
    bad: ".photo { float: left; shape-outside: circle(); }",
    good: ".photo { float: left; shape-outside: circle(); shape-margin: 24px; }",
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
  console.error("Usage: node check-text-wraparound.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
