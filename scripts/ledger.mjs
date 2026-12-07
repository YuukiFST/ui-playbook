// node scripts/ledger.mjs <file>: writes a ledger with one line per topic, source and rule, for workflows/improve-app.md.
// node scripts/ledger.mjs --verify <file>: fails while any of those lines has no verdict.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { root, readTopics } from './rules.mjs';

const RULE_VERDICTS = ['fixed', 'ok', 'n/a', 'kept', 'open'];
const SOURCE_VERDICTS = ['read', 'n/a'];
const NEEDS_NOTE = new Set(['fixed', 'ok', 'n/a', 'kept', 'open', 'no']);

const verify = process.argv.includes('--verify');
const file = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('usage: node scripts/ledger.mjs [--verify] <ledger file>');
  process.exit(2);
}
const topics = readTopics();
const total = (field) => topics.reduce((sum, topic) => sum + topic[field].length, 0);

function playbookCommit() {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function blankLedger() {
  const lines = [
    '# UI playbook ledger',
    '',
    `Playbook ${playbookCommit()}: ${topics.length} topics, ${total('rules')} rules, ${total('sources')} sources. Paths are relative to the playbook.`,
    '',
    'Replace every `[ ]` with a verdict, then `: ` and a note.',
    '',
    '- Applies: `[yes]`, or `[no]: why the app has no surface for this topic`, which settles every line under it.',
    '- Source: `[read]`, or `[n/a]: why it cannot apply to this app`.',
    '- Rule: `[fixed]: what changed and where`, `[ok]: where you saw it already holds`, `[n/a]: why`, `[kept]: the project decision that outranks it`, `[open]: what is still wrong or could not be verified here`.',
  ];
  for (const topic of topics) {
    lines.push('', `## ${topic.name}`, '', `Applies: [ ] ${topic.path}`);
    if (topic.sources.length > 0) lines.push('', '### Sources', '', ...topic.sources.map((source) => `- [ ] ${source}`));
    lines.push('', '### Rules', '', ...topic.rules.map((rule) => `- [ ] ${rule}`));
  }
  return `${lines.join('\n')}\n`;
}

// A filled line is `<prefix>[verdict] <item>` or `<prefix>[verdict] <item>: note`.
function verdictOf(lines, prefix, item) {
  for (const line of lines) {
    const match = line.match(/^(- |Applies: )\[([^\]]*)\] (.*)$/);
    if (!match || match[1] !== prefix || !match[3].startsWith(item)) continue;
    const rest = match[3].slice(item.length);
    if (rest !== '' && !rest.startsWith(':')) continue;
    return { verdict: match[2].trim(), note: rest.slice(1).trim() };
  }
  return undefined;
}

function problemWith(found, allowed, label) {
  if (!found) return `${label}: line missing from the ledger`;
  if (found.verdict === '') return `${label}: no verdict yet`;
  if (!allowed.includes(found.verdict)) return `${label}: [${found.verdict}] is not one of ${allowed.join(', ')}`;
  if (NEEDS_NOTE.has(found.verdict) && found.note === '') return `${label}: [${found.verdict}] needs a note after ": "`;
  return undefined;
}

function verifyLedger() {
  const text = readFileSync(file, 'utf8');
  const problems = [];
  const counts = Object.fromEntries(RULE_VERDICTS.map((verdict) => [verdict, 0]));
  const skipped = [];
  for (const topic of topics) {
    const start = text.search(new RegExp(`^## ${topic.name}$`, 'm'));
    if (start < 0) {
      problems.push(`${topic.name}: topic missing from the ledger`);
      continue;
    }
    const lines = text.slice(start).split(/\r?\n/).slice(1);
    const end = lines.findIndex((line) => line.startsWith('## '));
    const body = end < 0 ? lines : lines.slice(0, end);
    const applies = verdictOf(body, 'Applies: ', topic.path);
    const appliesProblem = problemWith(applies, ['yes', 'no'], `${topic.name}: Applies`);
    if (appliesProblem) problems.push(appliesProblem);
    if (applies?.verdict === 'no') {
      if (!appliesProblem) skipped.push(topic.name);
      continue;
    }
    for (const source of topic.sources) {
      const problem = problemWith(verdictOf(body, '- ', source), SOURCE_VERDICTS, `${topic.name}: ${source}`);
      if (problem) problems.push(problem);
    }
    for (const rule of topic.rules) {
      const found = verdictOf(body, '- ', rule);
      const problem = problemWith(found, RULE_VERDICTS, `${topic.name}: ${rule}`);
      if (problem) problems.push(problem);
      else counts[found.verdict] += 1;
    }
  }
  for (const problem of problems) console.error(problem);
  console.log(`rules: ${RULE_VERDICTS.map((verdict) => `${counts[verdict]} ${verdict}`).join(', ')}`);
  console.log(`topics that do not apply: ${skipped.join(', ') || 'none'}`);
  console.log(`${problems.length} lines still to settle`);
  if (problems.length > 0) process.exitCode = 1;
}

if (verify) verifyLedger();
else if (existsSync(file)) {
  console.error(`${file} already exists; continue it, or pick another path`);
  process.exitCode = 1;
} else {
  writeFileSync(file, blankLedger());
  console.log(`${file}: ${topics.length} topics, ${total('rules')} rules, ${total('sources')} sources to settle`);
}
