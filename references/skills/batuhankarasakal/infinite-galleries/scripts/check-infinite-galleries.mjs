#!/usr/bin/env node
// check-infinite-galleries.mjs: lists places worth a look. Zero dependencies.
//   node check-infinite-galleries.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-infinite-galleries.mjs --self-test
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
    note: "A plain % gives negative results for negative positions, so pictures vanish on one side: use ((a % n) + n) % n",
    find: s => all(/=\s*\(?\s*(?:\w+\.)?(?:x|y|offset\w*|pos\w*)\s*[-+]\s*[\w.]+\s*\)?\s*%\s*[\w.]+\s*;/i, s),
    bad: "tile.x = (tile.x + offsetX) % wallWidth;",
    good: "tile.x = ((tile.x + offsetX) % wallWidth + wallWidth) % wallWidth;",
  },
  {
    note: "The list is appended to on every scroll and only grows: move the same tiles round",
    find: s => all(/(?:scroll|wheel|pointermove)["'][\s\S]{0,200}?append(?:Child)?\([^)]*cloneNode/, s),
    bad: "wall.addEventListener(\"scroll\", () => { wall.append(row.cloneNode(true)); });",
    good: "wall.addEventListener(\"wheel\", e => { offset += e.deltaY; draw(); });",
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
  console.error("Usage: node check-infinite-galleries.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
