// Baixa os posts listados em posts.txt pela API pública do fxtwitter (o X exige login).
// Uso: node references/x/fetch.mjs [--videos] [--frames] [--refresh]
// Gera <autor>/<id>.md por post e as imagens em <autor>/media/; o índice INDEX.md sai de `npm run map`.
// Post já salvo é mantido; --refresh baixa todos de novo.
// Vídeos: por padrão só a miniatura e a URL do mp4; --videos baixa o mp4 também.
// --frames gera <id>-<n>-frames.jpg, uma folha 3x3 com 9 quadros espaçados do vídeo, para quem não assiste vídeo
// (precisa de ffmpeg no PATH, ou do caminho dele em FFMPEG).
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = dirname(fileURLToPath(import.meta.url));
const withVideos = process.argv.includes('--videos');
const withFrames = process.argv.includes('--frames');
const refresh = process.argv.includes('--refresh');
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const run = promisify(execFile);
const statusUrl = /^https:\/\/x\.com\/([^/]+)\/status\/(\d+)/;

async function download(url, path) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ao baixar ${url}`);
  await writeFile(path, Buffer.from(await res.arrayBuffer()));
}

async function frameSheet(videoUrl, durationSeconds, outPath) {
  const scratch = await mkdtemp(join(tmpdir(), 'x-video-'));
  try {
    const video = join(scratch, 'video.mp4');
    await download(videoUrl, video);
    const rate = 9 / Math.max(durationSeconds ?? 9, 1);
    await run(ffmpeg, ['-y', '-loglevel', 'error', '-i', video, '-vf', `fps=${rate},scale=640:-2,tile=3x3`, '-frames:v', '1', '-q:v', '5', outPath]);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

function quoteBlock(text) {
  return text.split('\n').map((line) => `> ${line}`).join('\n');
}

async function fetchPost(author, id) {
  const res = await fetch(`https://api.fxtwitter.com/${author}/status/${id}`);
  const body = await res.json();
  if (body.code !== 200) throw new Error(`fxtwitter ${body.code} ${body.message} para ${author}/${id}`);
  return body.tweet;
}

async function savePost(author, id) {
  const tweet = await fetchPost(author, id);
  const dir = join(root, author);
  await mkdir(join(dir, 'media'), { recursive: true });

  const mediaLines = [];
  for (const [index, media] of (tweet.media?.all ?? []).entries()) {
    const base = `${id}-${index + 1}`;
    if (media.type === 'photo') {
      await download(media.url, join(dir, 'media', `${base}.jpg`));
      mediaLines.push(`![imagem ${index + 1}](media/${base}.jpg)`);
      continue;
    }
    if (media.thumbnail_url) await download(media.thumbnail_url, join(dir, 'media', `${base}-thumb.jpg`));
    if (withVideos) await download(media.url, join(dir, 'media', `${base}.mp4`));
    const local = withVideos ? ` · [mp4 local](media/${base}.mp4)` : '';
    mediaLines.push(`![miniatura do vídeo ${index + 1}](media/${base}-thumb.jpg)`);
    mediaLines.push(`Vídeo ${index + 1}: ${media.duration ?? '?'} s · [mp4](${media.url})${local}`);
    if (withFrames) {
      await frameSheet(media.url, media.duration, join(dir, 'media', `${base}-frames.jpg`));
      mediaLines.push(`![9 quadros do vídeo ${index + 1}, em ordem, da esquerda para a direita e de cima para baixo](media/${base}-frames.jpg)`);
    }
  }

  const lines = [
    `# ${author} · ${id}`,
    '',
    `Fonte: https://x.com/${author}/status/${id} · ${tweet.created_at}`,
    '',
    quoteBlock(tweet.text),
  ];
  if (tweet.quote) {
    lines.push('', `Citando [${tweet.quote.author.screen_name}](${tweet.quote.url}):`, '', quoteBlock(tweet.quote.text));
  }
  if (mediaLines.length > 0) lines.push('', ...mediaLines);
  await writeFile(join(dir, `${id}.md`), `${lines.join('\n')}\n`);
}

const urls = (await readFile(join(root, 'posts.txt'), 'utf8')).split('\n').map((line) => line.trim()).filter(Boolean);
let saved = 0;
let kept = 0;
const failed = [];
for (const url of urls) {
  const match = url.match(statusUrl);
  if (!match) {
    failed.push(`${url}: não é uma URL de post`);
    continue;
  }
  const [, author, id] = match;
  if (!refresh && existsSync(join(root, author, `${id}.md`))) {
    kept += 1;
    continue;
  }
  try {
    await savePost(author, id);
    saved += 1;
  } catch (error) {
    failed.push(`${url}: ${error.message}`);
  }
}

console.log(JSON.stringify({ saved, kept, failed }));
if (failed.length > 0) process.exitCode = 1;
