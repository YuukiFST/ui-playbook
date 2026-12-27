#!/usr/bin/env node
// check-dappled-light.mjs: lists places worth a look. Zero dependencies.
//   node check-dappled-light.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-dappled-light.mjs --self-test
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
    note: "A shade that never stops: hold one still frame for reduced motion in this file",
    find: s => /prefers-reduced-motion/.test(s) ? [] : where(s, r => /(?:leaf|leaves|shade|shadow|blind|sunlight|dapple)/i.test(r.selector) && /animation\s*:[^;]*infinite/.test(r.body)),
    bad: ".leaves { animation: sway 9s infinite; }",
    good: ".leaves { animation: sway 9s infinite; } @media (prefers-reduced-motion: reduce) { .leaves { animation: none; } }",
  },
  {
    note: "The shade layer catches clicks meant for the card: add pointer-events: none",
    find: s => where(s, r => /(?:leaf|leaves|shade|sunlight|dapple)/i.test(r.selector) && /mix-blend-mode/.test(r.body) && /position\s*:\s*absolute/.test(r.body) && !/pointer-events\s*:\s*none/.test(r.body)),
    bad: ".leaf-shade { position: absolute; mix-blend-mode: multiply; }",
    good: ".leaf-shade { position: absolute; mix-blend-mode: multiply; pointer-events: none; }",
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
  console.error("Usage: node check-dappled-light.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
