// npm run map: gera references/x/INDEX.md, que liga cada post do X aos tópicos de guidelines/ que o citam.
// npm run check: falha se o índice estiver velho, se um link local quebrar ou se algum material ficar sem rota até um agente.
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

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
const dashboards = 'references/dashboards/README.md';
const ownDocs = ['AGENTS.md', 'README.md', 'references/README.md', dashboards, ...list('references/components/*/SOURCE.md'), ...guidelines];
const linksByDoc = new Map(ownDocs.map((doc) => [doc, localLinks(doc)]));

for (const [doc, links] of linksByDoc) {
  for (const link of links) if (!existsSync(join(root, link))) problems.push(`${doc}: link quebrado para ${link}`);
}
for (const guideline of guidelines) {
  if (!linksByDoc.get('AGENTS.md').includes(guideline)) problems.push(`${guideline}: sem link no AGENTS.md`);
}

const routed = new Set(['AGENTS.md', ...guidelines].flatMap((doc) => linksByDoc.get(doc)));
const material = [
  ...list('references/skills/**/SKILL.md'),
  ...list('references/skills/craft/articles/**/*.mdx'),
  ...list('references/vercel/*.md'),
  ...list('references/vercel/geist/*.md'),
  ...list('references/components/*/SOURCE.md'),
];
for (const path of material) if (!routed.has(path)) problems.push(`${path}: nenhum tópico aponta para ele`);
for (const image of list('references/dashboards/**/*.{png,jpg}')) {
  if (!linksByDoc.get(dashboards).includes(image)) problems.push(`${image}: falta em ${dashboards}`);
}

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
  const topics = [...(topicsByPost.get(id) ?? [])].map((topic) => `[${topic.slice('guidelines/'.length, -'.md'.length)}](../../${topic})`);
  if (topics.length === 0 && !notDistilled.has(id)) problems.push(`${path}: não citado em guidelines/ nem listado em not-distilled.txt`);
  const firstLine = read(path).match(/^> (.*)$/m)?.[1].replaceAll('|', String.raw`\|`) ?? '';
  rows.push(`| [${author}/${id}](${author}/${file}) | ${firstLine} | ${topics.join(', ') || notDistilled.get(id)} |`);
}

const index = [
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

const indexPath = 'references/x/INDEX.md';
if (!process.argv.includes('--check')) writeFileSync(join(root, indexPath), index);
else if (read(indexPath) !== index) problems.push(`${indexPath}: desatualizado, rode npm run map`);

for (const problem of problems) console.error(problem);
console.log(`${guidelines.length} tópicos, ${material.length} referências, ${rows.length} posts salvos, ${lost.size} sem cópia, ${problems.length} problemas`);
if (problems.length > 0) process.exitCode = 1;
