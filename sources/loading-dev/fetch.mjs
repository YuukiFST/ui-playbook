// Downloads the loading.dev spinners (github.com/jakubkrehel/loading, MIT) at a pinned tag:
// every file under src/ plus LICENSE.md into code/, and spinners.json from the SPINNERS map.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const REPO = "jakubkrehel/loading";
const TAG = process.env.LOADING_TAG ?? "v0.3.8";
const OUT = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const raw = (path) => `https://raw.githubusercontent.com/${REPO}/${TAG}/${path}`;

const getText = async (url) => {
  const res = await fetch(url, { headers: { "user-agent": "design-system-fetch" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
};

const tree = JSON.parse(await getText(`https://api.github.com/repos/${REPO}/git/trees/${TAG}?recursive=1`));
const srcFiles = tree.tree
  .filter((entry) => entry.type === "blob" && /^src\/[^/]+\.tsx?$/.test(entry.path))
  .map((entry) => entry.path);
if (srcFiles.length === 0) throw new Error(`no files under src/ at ${TAG}`);

const codeDir = join(OUT, "code");
await mkdir(codeDir, { recursive: true });
const contents = new Map();
for (const path of [...srcFiles, "LICENSE.md"]) {
  const text = await getText(raw(path));
  contents.set(path, text);
  await writeFile(join(codeDir, path.split("/").pop()), text);
  console.log(`ok ${path}`);
}

// `name: Export,` or `"kebab-name": Export,` inside `export const SPINNERS = { ... }`.
const map = contents.get("src/spinners.ts")?.match(/export const SPINNERS = \{([\s\S]*?)\}/)?.[1];
if (!map) throw new Error("src/spinners.ts: SPINNERS map not found");
const spinners = [...map.matchAll(/^\s*"?([\w-]+)"?:\s*(\w+),/gm)].map(([, name, exportName]) => ({
  name,
  title: exportName.replace(/([a-z0-9])([A-Z])/g, "$1 $2"),
  exportName,
  file: `${name}.tsx`,
}));
for (const s of spinners) if (!contents.has(`src/${s.file}`)) throw new Error(`${s.name}: src/${s.file} not downloaded`);

await writeFile(join(OUT, "spinners.json"), `${JSON.stringify(spinners, null, 2)}\n`);
console.log(`${TAG}: ${srcFiles.length} source files, ${spinners.length} spinners`);
