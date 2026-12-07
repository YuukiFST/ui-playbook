// Downloads the posts listed in posts.txt through the public fxtwitter API (X requires login).
// Usage: node references/x/fetch.mjs [--videos] [--frames] [--refresh]
// Writes <author>/<id>.md per post and its images in <author>/media/; INDEX.md comes from `npm run map`.
// A saved post is kept; --refresh downloads all again.
// Videos: only the thumbnail and the mp4 URL by default; --videos downloads the mp4 too.
// --frames writes <id>-<n>-frames.jpg, a 3x3 sheet with 9 evenly spaced frames, for readers that cannot watch video
// (needs ffmpeg on the PATH, or its path in FFMPEG).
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
  if (!res.ok) throw new Error(`${res.status} downloading ${url}`);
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
  if (body.code !== 200) throw new Error(`fxtwitter ${body.code} ${body.message} for ${author}/${id}`);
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
      mediaLines.push(`![image ${index + 1}](media/${base}.jpg)`);
      continue;
    }
    if (media.thumbnail_url) await download(media.thumbnail_url, join(dir, 'media', `${base}-thumb.jpg`));
    if (withVideos) await download(media.url, join(dir, 'media', `${base}.mp4`));
    const local = withVideos ? ` · [local mp4](media/${base}.mp4)` : '';
    mediaLines.push(`![thumbnail of video ${index + 1}](media/${base}-thumb.jpg)`);
    mediaLines.push(`Video ${index + 1}: ${media.duration ?? '?'} s · [mp4](${media.url})${local}`);
    if (withFrames) {
      await frameSheet(media.url, media.duration, join(dir, 'media', `${base}-frames.jpg`));
      mediaLines.push(`![9 frames of video ${index + 1}, in order, left to right and top to bottom](media/${base}-frames.jpg)`);
    }
  }

  const lines = [
    `# ${author} · ${id}`,
    '',
    `Source: https://x.com/${author}/status/${id} · ${tweet.created_at}`,
    '',
    quoteBlock(tweet.text),
  ];
  if (tweet.quote) {
    lines.push('', `Quoting [${tweet.quote.author.screen_name}](${tweet.quote.url}):`, '', quoteBlock(tweet.quote.text));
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
    failed.push(`${url}: not a post URL`);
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
