// Reads guidelines/*.md as topics: the rules an app is checked against and the reference files each topic sends its reader to.
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

export const root = resolve(import.meta.dirname, '..');
const slashes = (path) => path.split(sep).join('/');
const FIRST_TOPIC = 'user-preferences';

function readTopic(path) {
  const rules = [];
  const sources = new Set();
  const problems = [];
  let section = '';
  for (const [index, line] of readFileSync(join(root, path), 'utf8').split(/\r?\n/).entries()) {
    for (const [, target] of line.matchAll(/\]\(([^)\s#]+)/g)) {
      if (/^[a-z]+:/i.test(target)) continue;
      const local = slashes(relative(root, resolve(root, dirname(path), target)));
      if (local.startsWith('references/') && !local.startsWith('references/x/')) sources.add(local);
    }
    const heading = line.match(/^## (.+)$/);
    if (heading) section = heading[1];
    if (section === 'Go deeper' || !/^(- |\d+\. )/.test(line)) continue;
    const title = line.match(/^- \*\*(.+?)\*\*/)?.[1].replace(/[:,.]$/, '');
    if (!title) {
      problems.push(`${path}:${index + 1}: top-level list item without a bold rule name, so no ledger can track it`);
      continue;
    }
    const key = section ? `${section} › ${title}` : title;
    if (rules.includes(key)) problems.push(`${path}:${index + 1}: second rule named "${key}"`);
    rules.push(key);
  }
  return { name: basename(path, '.md'), path, rules, sources: [...sources], problems };
}

export function readTopics() {
  const rank = (topic) => (topic.name === FIRST_TOPIC ? 0 : 1);
  return globSync('guidelines/*.md', { cwd: root })
    .map(slashes)
    .sort()
    .map(readTopic)
    .sort((a, b) => rank(a) - rank(b));
}
