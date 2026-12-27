#!/usr/bin/env node
// check-semantic-zoom.mjs: lists places worth a look. Zero dependencies.
//   node check-semantic-zoom.mjs <file-or-directory> […]     exits 1 when something is found
//   node check-semantic-zoom.mjs --self-test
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
    note: "Page zoom is switched off for everyone: keep it and handle two fingers on the element",
    find: s => all(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?![\d.])/, s),
    bad: "<meta name=\"viewport\" content=\"user-scalable=no\">",
    good: "<meta name=\"viewport\" content=\"width=device-width\">",
  },
  {
    note: "Every wheel event zooms, so the page can't scroll past: act only when ctrlKey is set, which is how a trackpad pinch arrives",
    find: s => /ctrlKey/.test(s) ? [] : all(/addEventListener\(\s*["']wheel["'][\s\S]{0,120}?(?:zoom|scale|level)/i, s),
    bad: "el.addEventListener(\"wheel\", e => { e.preventDefault(); zoom(e.deltaY); });",
    good: "el.addEventListener(\"wheel\", e => { if (!e.ctrlKey) return; zoom(e.deltaY); });",
  },
  {
    note: "One threshold in both directions flips back and forth at the border: leave a gap between going in and going out",
    find: s => all(/(?:level|view)\s*=\s*(?:zoom|scale)\s*[<>]=?\s*[\d.]+\s*\?/i, s),
    bad: "const level = scale > 1.5 ? \"month\" : \"year\";",
    good: "const level = settle(z, base, speed, last);",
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
  console.error("Usage: node check-semantic-zoom.mjs <file-or-directory> […]"); process.exitCode = 2;
} else {
  let n = 0;
  for (const f of new Set(args.flatMap(a => [...files(a)]))) for (const h of inspect(readFileSync(f, "utf8"))) { console.log(`${f}:${h.line}  ${h.note}\n    ${h.sample}`); n++; }
  console.log(`${n} to review`); process.exitCode = n ? 1 : 0;
}
