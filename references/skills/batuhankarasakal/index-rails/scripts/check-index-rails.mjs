#!/usr/bin/env node
// check-index-rails.mjs: lists places worth a look. Zero dependencies.
//   node check-index-rails.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-index-rails.mjs --self-test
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
    note: "All 26 letters are typed out, so some lead nowhere and other alphabets are missing: take them from the list",
    find: s => all(/["'\u0060]ABCDEFGHIJKLMNOPQRSTUVWXYZ["'\u0060]|\[\s*["']A["']\s*,\s*["']B["']\s*,\s*["']C["']\s*,\s*["']D["']/, s),
    bad: "const letters = \"ABCDEFGHIJKLMNOPQRSTUVWXYZ\".split(\"\");",
    good: "const letters = sections.map(s => s.dataset.letter);",
  },
  {
    note: "The rail scrolls smoothly to each letter, so it falls behind the finger: jump, or follow within 150 ms",
    find: s => all(/(?:letter|alphabet|index)\w*[\s\S]{0,120}?scrollIntoView\(\s*\{[^}]*behavior\s*:\s*["']smooth["']/i, s),
    bad: "onLetter(l => section(l).scrollIntoView({ behavior: \"smooth\" }));",
    good: "onLetter(l => list.scrollTop = tops[l]);",
  },
  {
    note: "The page scrolls while a finger is on the rail: set touch-action: none on it",
    find: s => where(s, r => /(?:alphabet(?:-\w+)?|index-?(?:rail|bar|strip)|letter-?(?:rail|bar|nav))$/i.test(r.selector) && /position\s*:\s*(?:absolute|fixed|sticky)/.test(r.body) && !/touch-action/.test(r.body)),
    bad: ".alphabet-rail { position: absolute; right: 0; }",
    good: ".alphabet-rail { position: absolute; right: 0; touch-action: none; }",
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
  console.error("Usage: node check-index-rails.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
