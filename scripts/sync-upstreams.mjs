// Traz para references/ a versão atual das skills listadas em references/upstreams.json.
// npm run sync: atualiza só os arquivos locais, para revisar com git diff.
// --publish (só no GitHub Actions): mudança só de texto que passa no check vai direto para a main;
// código novo, licença alterada ou link quebrado vai para a branch skills/<id>. Nos dois casos abre uma issue para o dono.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const manifestPath = join(root, 'references/upstreams.json');
const publish = process.argv.includes('--publish');
if (publish && !process.env.GITHUB_ACTIONS) throw new Error('--publish descarta mudanças locais e só roda no GitHub Actions');

const textFile = /\.(md|mdx|ya?ml)$/;
const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const git = (...args) => run('git', args);
const succeeds = (command, args) => spawnSync(command, args, { cwd: root, stdio: 'inherit' }).status === 0;

function cloneUpstream({ repo, copy }, dir) {
  run('git', ['clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', '-c', 'core.autocrlf=false', `https://github.com/${repo}.git`, dir]);
  run('git', ['sparse-checkout', 'set', '--no-cone', ...copy.map(({ from }) => `/${from}`)], dir);
  run('git', ['checkout', '--quiet'], dir);
  return run('git', ['rev-parse', '--short=7', 'HEAD'], dir);
}

function copyUpstream({ dest, copy }, dir) {
  const target = join(root, dest);
  rmSync(target, { recursive: true, force: true });
  for (const { from, to, exclude = [] } of copy) {
    const source = join(dir, from);
    const excluded = exclude.map((path) => join(source, path));
    mkdirSync(dirname(join(target, to)), { recursive: true });
    cpSync(source, join(target, to), {
      recursive: true,
      filter: (path) => !lstatSync(path).isSymbolicLink() && !excluded.includes(path),
    });
  }
}

function stagedChanges(dest) {
  git('add', '-A', '--', dest);
  const output = git('diff', '--cached', '--name-status', '--no-renames', 'HEAD', '--', dest);
  return output.split('\n').filter(Boolean).map((line) => {
    const [status, path] = line.split('\t');
    return { status, path };
  });
}

function saveSha(id, sha) {
  const manifest = readFileSync(manifestPath, 'utf8');
  const start = manifest.indexOf(`"id": "${id}"`);
  writeFileSync(manifestPath, manifest.slice(0, start) + manifest.slice(start).replace(/"sha": "\w+"/, `"sha": "${sha}"`));
}

function samePendingBranch(branch, dest) {
  if (!git('ls-remote', '--heads', 'origin', `refs/heads/${branch}`)) return false;
  git('fetch', '--quiet', '--depth', '1', 'origin', `refs/heads/${branch}`);
  return git('diff', '--cached', '--name-only', 'FETCH_HEAD', '--', dest) === '';
}

function issueBody({ upstream, sha, changes, newMaterial, pending }) {
  const verb = { A: 'novo', M: 'mudou', D: 'removido' };
  const lines = [
    `O que mudou na origem: https://github.com/${upstream.repo}/compare/${upstream.sha}...${sha}`,
    '',
    ...changes.slice(0, 60).map(({ status, path }) => `- ${verb[status] ?? status}: \`${path}\``),
    ...(changes.length > 60 ? [`- e mais ${changes.length - 60} arquivos`] : []),
    '',
  ];
  if (pending) {
    lines.push(
      `**Precisa de revisão, ainda não está na main.** Motivo: ${pending}.`,
      '',
      `Peça a um agente neste repositório: "revise e aplique a branch \`skills/${upstream.id}\`".`,
    );
  } else {
    lines.push('Já está na main.');
  }
  if (newMaterial.length > 0) {
    lines.push(
      '',
      `**Skill ou artigo novo, ainda sem tópico:** ${newMaterial.map((path) => `\`${path}\``).join(', ')}.`,
      'Peça a um agente neste repositório para ligar a um tópico, ou para excluir em `references/upstreams.json` se não for de design.',
    );
  }
  return lines.join('\n');
}

function notify(result) {
  const title = result.pending ? `Skills para revisar: ${result.upstream.id}` : `Skills atualizadas: ${result.upstream.id}`;
  const body = issueBody(result);
  const open = JSON.parse(run('gh', ['issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title'])).find((issue) => issue.title === title);
  if (open) {
    run('gh', ['issue', 'comment', String(open.number), '--body', body]);
    return;
  }
  const url = run('gh', ['issue', 'create', '--title', title, '--body', body, '--assignee', process.env.GITHUB_REPOSITORY_OWNER]);
  if (!result.pending && result.newMaterial.length === 0) run('gh', ['issue', 'close', url]);
}

function syncUpstream(upstream, scratch) {
  const dir = join(scratch, upstream.id);
  const sha = cloneUpstream(upstream, dir);
  copyUpstream(upstream, dir);
  const changes = stagedChanges(upstream.dest);
  if (changes.length === 0) return null;

  saveSha(upstream.id, sha);
  succeeds('node', ['scripts/map.mjs']);
  const checked = succeeds('node', ['scripts/map.mjs', '--check']);
  const unsafe = changes.filter(({ path }) => !textFile.test(path)).map(({ path }) => path);
  const reasons = [];
  if (!checked) reasons.push('o `npm run check` falhou (veja o log do workflow)');
  if (unsafe.length > 0) reasons.push(`arquivo que não é texto simples: ${unsafe.map((path) => `\`${path}\``).join(', ')}`);
  const newMaterial = changes.filter(({ status, path }) => status === 'A' && /(\/SKILL\.md|\.mdx)$/.test(path)).map(({ path }) => path);
  return { upstream, sha, changes, newMaterial, pending: reasons.join('; ') };
}

// Deixa o commit na main local, ou na branch de revisão com a main de volta em `base`. Devolve false se a revisão já estava pendente.
function commitResult({ upstream, sha, pending }, base) {
  const branch = `skills/${upstream.id}`;
  git('add', '-A');
  const alreadyPending = pending && samePendingBranch(branch, upstream.dest);
  if (!alreadyPending) git('commit', '--quiet', '-m', `chore(references): update ${upstream.id} to ${sha}`);
  if (pending && !alreadyPending) git('push', '--quiet', '--force', 'origin', `HEAD:refs/heads/${branch}`);
  if (pending) git('reset', '--quiet', '--hard', base);
  return !alreadyPending;
}

const results = [];
const failures = [];
const scratch = mkdtempSync(join(tmpdir(), 'upstreams-'));
try {
  for (const upstream of JSON.parse(readFileSync(manifestPath, 'utf8'))) {
    const base = git('rev-parse', 'HEAD');
    try {
      const result = syncUpstream(upstream, scratch);
      console.log(`${upstream.id}: ${result ? `${result.changes.length} arquivos, ${result.pending || 'ok'}` : 'sem mudança'}`);
      if (result && publish && commitResult(result, base)) results.push(result);
    } catch (error) {
      failures.push(`${upstream.id}: ${error.message}`);
      if (publish) git('reset', '--quiet', '--hard', base);
      else git('restore', '--staged', '--worktree', '--source=HEAD', '--', upstream.dest);
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (results.some((result) => !result.pending)) git('push', '--quiet', 'origin', 'HEAD:main');
results.forEach(notify);
for (const failure of failures) console.error(failure);
if (failures.length > 0) process.exitCode = 1;
