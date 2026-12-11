// npm run check:enforce: every check in enforce/ must fire on the bad fixture and stay silent on the good one.
// Needs ESLint (`npm install --no-save eslint`) and a Chrome or Chromium: its path in CHROME, or `google-chrome` on the PATH.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ESLint } from 'eslint';
import plugin, { checks } from '../enforce/eslint-plugin.mjs';
import { root } from './rules.mjs';

const fixtures = join(root, 'enforce/fixtures');

async function lintedRules(file) {
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [{ files: ['**/*.jsx'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, ...plugin.configs.recommended }],
  });
  const [{ messages }] = await eslint.lintFiles([join(fixtures, file)]);
  return messages.map(({ ruleId, message, line }) => ({ check: ruleId?.replace('ui-playbook/', '') ?? 'parse error', where: `${file}:${line} ${message}` }));
}

// Two widths: some checks only apply to a phone, others only to a desktop.
const WIDTHS = [600, 1200];

function pageFindings(file, width) {
  const profile = mkdtempSync(join(tmpdir(), 'page-check-'));
  try {
    const dom = execFileSync(process.env.CHROME ?? 'google-chrome', [
      '--headless', '--no-sandbox', '--disable-gpu', `--window-size=${width},900`, `--user-data-dir=${profile}`, '--dump-dom', pathToFileURL(join(fixtures, file)).href,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const result = dom.match(/<pre id="result">(.*?)<\/pre>/s)?.[1];
    if (!result) throw new Error(`${file}: the page printed no result`);
    return JSON.parse(result.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')).map(({ check, element, problem }) => ({ check, where: `${file} at ${width}px: ${element}: ${problem}` }));
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

await import('../enforce/page-check.js');
const problems = [];
for (const [names, bad, good] of [
  [Object.keys(checks), await lintedRules('bad.jsx'), await lintedRules('good.jsx')],
  [Object.keys(globalThis.uiPlaybookCheck.rules), WIDTHS.flatMap((width) => pageFindings('page-bad.html', width)), WIDTHS.flatMap((width) => pageFindings('page-good.html', width))],
]) {
  const fired = new Set(bad.map(({ check }) => check));
  for (const name of names) if (!fired.has(name)) problems.push(`${name}: did not fire on the bad fixture`);
  for (const { check, where } of good) problems.push(`${check}: fired on the good fixture, ${where}`);
  console.log(`${names.length} checks, ${bad.length} findings on the bad fixture, ${good.length} on the good one`);
}
for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
