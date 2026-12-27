#!/usr/bin/env node
import assert from 'node:assert/strict';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

const extensions = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.html', '.css', '.vue', '.svelte']);
const ignored = new Set(['node_modules', 'dist', 'build', 'coverage', '.git']);
const signals = [
  ['button', 'native trigger and expanded state', /<(?:button)\b/i, /aria-expanded/i],
  ['dialog', 'labelled reader markup', /role\s*=\s*["']dialog["']/i, /aria-label(?:ledby)?\s*=/i],
  ['hover', 'pointer events and a cancellable dwell', /pointerenter/i, /pointerleave/i, /setTimeout\s*\(/, /clearTimeout\s*\(/],
  ['close', 'Escape and focus restoration code', /(?:'|")Escape(?:'|")/, /\.focus\s*\(/, /preventScroll/],
  ['viewport', 'measurement and viewport constraints', /getBoundingClientRect\s*\(/, /(?:visualViewport|innerWidth)/, /(?:maxHeight|max-height)/],
  ['motion', 'reduced-motion branch and animation capability guard', /prefers-reduced-motion/, /typeof\s+\S+\.animate\s*!?==?\s*['"]function['"]/],
  ['native', 'Document PiP method, secure-context guard, activation signal and error handling', /documentPictureInPicture\?*\.?\.requestWindow/, /isSecureContext/, /userActivation/, /\bcatch\b/],
];

const reviews = [
  'Use real mouse input to verify dwell cancellation, crossing between surfaces, and dismissal.',
  'Use Tab, Enter, Space, Escape and touch to verify control names, focus order, restoration and persistence.',
  'Compare source bounds, flip/clamp results, scroll behavior and clipping at viewport edges and zoom.',
  'Check continuity during reversal and the settled layout under reduced motion.',
  'If native Document PiP ships, verify trusted activation, actual window behavior and a rejected request in the target browser.',
];

export function inspectSource(source) {
  return signals
    .filter(([, , ...patterns]) => patterns.every((pattern) => pattern.test(source)))
    .map(([id, label]) => ({ id, label }));
}

async function* sourceFiles(path) {
  const stat = await lstat(path);
  if (stat.isDirectory()) {
    for (const entry of (await readdir(path)).sort()) {
      if (!ignored.has(entry) && !entry.startsWith('.')) yield* sourceFiles(join(path, entry));
    }
  } else if (stat.isFile() && extensions.has(extname(path))
    && !/^(?:test-|check-)|\.(?:test|spec|min)\./.test(path.split(/[/\\]/).at(-1))) {
    yield path;
  }
}

function selfTest() {
  const implementation = [
    '<button aria-expanded="false"></button>',
    '<section role="dialog" aria-labelledby="title"></section>',
    "on('pointerenter', () => setTimeout(open)); on('pointerleave', () => clearTimeout(timer));",
    "if (event.key === 'Escape') trigger.focus({preventScroll: true});",
    'const rect = button.getBoundingClientRect(); const viewport = window.visualViewport; panel.style.maxHeight = available;',
    "if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof panel.animate !== 'function') return;",
    'if (window.isSecureContext && navigator.userActivation.isActive) { try { await window.documentPictureInPicture.requestWindow(); } catch {} }',
  ].join('\n');
  const partial = "<button>Preview</button><p>Escape</p><div role=\"dialog\"></div><video></video>";
  assert.deepEqual(inspectSource(implementation).map(({ id }) => id), signals.map(([id]) => id));
  assert.deepEqual(inspectSource(partial), []);
  assert.deepEqual(inspectSource('video.requestPictureInPicture();'), []);
  assert.deepEqual(inspectSource("addEventListener('pointerenter', () => setTimeout(open));"), []);
  assert.deepEqual(inspectSource('<button aria-expanded="false">Open</button>').map(({ id }) => id), ['button']);
  console.log('Five source checker fixture assertions passed.');
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--self-test') {
  selfTest();
} else if (!args.length || args.some((arg) => arg.startsWith('--'))) {
  console.error('Usage: check-hover-picture-in-picture.mjs <dir-or-file> [more paths] | --self-test');
  process.exitCode = 2;
} else {
  const files = new Set();
  for (const arg of args) {
    for await (const path of sourceFiles(arg)) files.add(path);
  }

  const found = new Set();
  console.log('Source evidence (same-file signals; inspect the cited implementation):');
  for (const file of files) {
    const hits = inspectSource(await readFile(file, 'utf8'));
    for (const { id, label } of hits) {
      found.add(id);
      console.log('  ' + (relative(process.cwd(), file) || file) + ' — ' + label);
    }
  }
  if (!found.size) console.log('  No complete signals found for these paths.');
  const missing = signals.filter(([id]) => !found.has(id)).map(([, label]) => label);
  if (missing.length) console.log('Check manually if relevant: ' + missing.join('; ') + '.');
  console.log('Browser review required (' + files.size + ' source files scanned):');
  for (const review of reviews) console.log('  ' + review);
}
