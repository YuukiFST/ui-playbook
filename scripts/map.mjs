// npm run map: gera references/x/INDEX.md (posts) e references/skills/INDEX.md (skills e artigos), com os tópicos que usam cada um.
// npm run check: falha se o índice estiver velho, se um link local quebrar ou se algum material ficar sem rota até um agente.
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const slashes = (path) => path.split(sep).join('/');
const read = (path) => readFileSync(join(root, path), 'utf8');
const list = (pattern) => globSync(pattern, { cwd: root }).map(slashes).sort();
const problems = [];

function localLinks(doc) {
  return [...read(doc).matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1].split('#')[0])
    .filter((target) => target && !/^[a-z]+:/i.test(target))
    .map((target) => slashes(relative(root, resolve(root, dirname(doc), target))));
}

const guidelines = list('guidelines/*.md');
const workflows = list('workflows/*.md');
const ownDocs = ['AGENTS.md', 'README.md', 'references/README.md', ...workflows, ...guidelines];
const linksByDoc = new Map(ownDocs.map((doc) => [doc, localLinks(doc)]));

for (const [doc, links] of linksByDoc) {
  for (const link of links) if (!existsSync(join(root, link))) problems.push(`${doc}: link quebrado para ${link}`);
}
for (const doc of [...workflows, ...guidelines]) {
  if (!linksByDoc.get('AGENTS.md').includes(doc)) problems.push(`${doc}: sem link no AGENTS.md`);
}

const linkTo = (doc) => `[${basename(doc, '.md')}](../../${doc})`;
const usedBy = (path) => ['AGENTS.md', ...workflows, ...guidelines].filter((doc) => linksByDoc.get(doc).includes(path));
for (const path of list('references/vercel/*.md')) if (usedBy(path).length === 0) problems.push(`${path}: nenhum tópico aponta para ele`);

function summary(path) {
  const text = read(path).split('\r').join('');
  const description = text.match(/^description:[ ]*(?:[>|][+-]?\n)?((?:.+)(?:\n[ ]+.+)*)/m)?.[1] ?? '';
  const flat = description.replace(/\s+/g, ' ').trim().replace(/^["']|["']$/g, '').replaceAll('|', String.raw`\|`);
  return flat.length > 220 ? `${flat.slice(0, 220).replace(/ \S*$/, '')}…` : flat;
}

const skills = [...list('references/skills/**/SKILL.md'), ...list('references/skills/craft/articles/**/*.mdx')];
const withoutTopic = skills.filter((path) => usedBy(path).length === 0);
const skillRows = skills.map((path) => {
  const local = path.slice('references/skills/'.length);
  return `| [${local.replace(/(\/SKILL\.md|\.mdx)$/, '')}](${local}) | ${summary(path)} | ${usedBy(path).map(linkTo).join(', ') || '**sem tópico**'} |`;
});
const skillIndex = [
  '# Skills e artigos',
  '',
  'Gerado por `npm run map`; não edite à mão.',
  '',
  '| Skill | Para quê | Usada em |',
  '| --- | --- | --- |',
  ...skillRows,
  '',
].join('\n');

const topicsByPost = new Map();
for (const guideline of guidelines) {
  for (const [, id] of read(guideline).matchAll(/x\.com\/\w+\/status\/(\d+)/g)) {
    topicsByPost.set(id, (topicsByPost.get(id) ?? new Set()).add(guideline));
  }
}
const notDistilled = new Map([...read('references/x/not-distilled.txt').matchAll(/^(\d+) (.+)$/gm)].map(([, id, reason]) => [id, reason]));
const requested = new Map([...read('references/x/posts.txt').matchAll(/https:\/\/x\.com\/\w+\/status\/(\d+)/g)].map(([url, id]) => [id, url]));
for (const id of topicsByPost.keys()) {
  if (!requested.has(id)) problems.push(`post ${id}: citado em guidelines/ mas fora de references/x/posts.txt`);
}

const rows = [];
const lost = new Map(requested);
for (const path of list('references/x/*/*.md')) {
  const [author, file] = path.split('/').slice(2);
  const id = file.replace('.md', '');
  lost.delete(id);
  const topics = [...(topicsByPost.get(id) ?? [])].map(linkTo);
  if (topics.length === 0 && !notDistilled.has(id)) problems.push(`${path}: não citado em guidelines/ nem listado em not-distilled.txt`);
  const firstLine = read(path).match(/^> (.*)$/m)?.[1].replaceAll('|', String.raw`\|`) ?? '';
  rows.push(`| [${author}/${id}](${author}/${file}) | ${firstLine} | ${topics.join(', ') || notDistilled.get(id)} |`);
}

const postIndex = [
  '# Posts do X',
  '',
  'Gerado por `npm run map`; não edite à mão.',
  '',
  '| Post | Primeira linha | Virou regra em |',
  '| --- | --- | --- |',
  ...rows,
  ...(lost.size > 0 ? ['', '## Sem cópia local', '', ...[...lost.values()].map((url) => `- ${url}`)] : []),
  '',
].join('\n');

for (const [path, content] of [['references/x/INDEX.md', postIndex], ['references/skills/INDEX.md', skillIndex]]) {
  if (!process.argv.includes('--check')) writeFileSync(join(root, path), content);
  else if (!existsSync(join(root, path)) || read(path) !== content) problems.push(`${path}: desatualizado, rode npm run map`);
}

for (const path of withoutTopic) console.warn(`aviso: ${path} ainda não tem tópico`);
for (const problem of problems) console.error(problem);
console.log(`${guidelines.length} tópicos, ${skills.length} skills e artigos, ${rows.length} posts salvos, ${lost.size} sem cópia, ${problems.length} problemas`);
if (problems.length > 0) process.exitCode = 1;
