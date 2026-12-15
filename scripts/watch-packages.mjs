// Compares the npm packages this playbook recommends (references/packages.json) with their latest release.
// npm run watch: prints what changed since the reviewed version.
// --publish (GitHub Actions only): opens an issue for the owner, or comments on the one still open, once per release.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const publish = process.argv.includes('--publish');
if (publish && !process.env.GITHUB_ACTIONS) throw new Error('--publish writes issues and runs only on GitHub Actions');

const MAX_CHANGELOG = 20_000;
const gh = (...args) => execFileSync('gh', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

// The changelog from the latest release down to the reviewed one, which stays out; empty when it does not name both.
function changesBetween(changelog, latest, reviewed) {
  const sections = changelog.split(/^(?=## )/m);
  const indexOf = (version) => sections.findIndex((section) => section.split('\n')[0].trim().replace(/^## \[?v?/, '').split(/[\]\s]/)[0] === version);
  const [start, end] = [indexOf(latest), indexOf(reviewed)];
  return start === -1 || end === -1 ? '' : sections.slice(start, end).join('').trim();
}

function issueBody({ name, repo, reviewed, usedIn }, latest, changes) {
  // A bare @name in someone else's changelog would notify that person.
  const quoted = changes.slice(0, MAX_CHANGELOG).replaceAll('@', '@​');
  return [
    `\`${name}\` ${latest} is out; the playbook was reviewed against ${reviewed}.`,
    '',
    `What changed upstream: https://github.com/${repo}/compare/v${reviewed}...v${latest}`,
    '',
    `Ask an agent in this repository: "review ${name} ${latest}". It reads the changes, updates \`${usedIn}\` (rule names, presets, what overlaps with our plugin), runs its configuration on a real app, sets \`reviewed\` in \`references/packages.json\` to ${latest} and closes this issue.`,
    '',
    '## Changelog',
    '',
    quoted || `The changelog does not name both versions: https://github.com/${repo}/blob/HEAD/CHANGELOG.md`,
    ...(changes.length > MAX_CHANGELOG ? ['', '(cut here; the rest is in the link above)'] : []),
  ].join('\n');
}

function notify({ name }, latest, body) {
  const title = `Package to review: ${name}`;
  const open = JSON.parse(gh('issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,body,comments')).find((issue) => issue.title === title);
  if (!open) {
    gh('issue', 'create', '--title', title, '--body', body, '--assignee', process.env.GITHUB_REPOSITORY_OWNER);
    return;
  }
  const announced = [open.body, ...open.comments.map((comment) => comment.body)].some((text) => text.startsWith(`\`${name}\` ${latest} is out`));
  if (!announced) gh('issue', 'comment', String(open.number), '--body', body);
}

const failures = [];
for (const entry of JSON.parse(readFileSync(join(root, 'references/packages.json'), 'utf8'))) {
  try {
    const { version: latest } = await (await download(`https://registry.npmjs.org/${entry.name}/latest`)).json();
    if (latest === entry.reviewed) {
      console.log(`${entry.name}: ${latest}, already reviewed`);
      continue;
    }
    const changelog = await (await download(`https://raw.githubusercontent.com/${entry.repo}/HEAD/CHANGELOG.md`)).text();
    const body = issueBody(entry, latest, changesBetween(changelog, latest, entry.reviewed));
    console.log(`${entry.name}: ${entry.reviewed} -> ${latest}`);
    if (publish) notify(entry, latest, body);
    else console.log(`\n${body}`);
  } catch (error) {
    failures.push(`${entry.name}: ${error.message}`);
  }
}
for (const failure of failures) console.error(failure);
if (failures.length > 0) process.exitCode = 1;
