// Extracts the mebius.design free charts catalog + AI prompts, and downloads the
// chart source when MEBIUS_TOKEN is set (free account token from /settings/tokens).
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const ORIGIN = "https://www.mebius.design";
const OUT = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const token = process.env.MEBIUS_TOKEN;

const html = await (await fetch(`${ORIGIN}/freebies/charts`)).text();
const rsc = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
  .map((m) => {
    try { return JSON.parse(m[1]); } catch { return ""; }
  })
  .join("");
const charts = [...rsc.matchAll(
  /\{"name":"(charts-[^"]+)","title":"([^"]+)","exportName":"([^"]+)","file":"([^"]+)","demo":"([^"]*)"/g,
)].map((m) => ({ name: m[1], title: m[2], exportName: m[3], file: m[4], demo: m[5] }));

if (charts.length !== 62) throw new Error(`expected 62 charts, got ${charts.length}`);

const promptFor = ({ name, title, exportName, file }) => `Add the ${title} from mebius.design to this project. It's a free chart card (React 19, TypeScript, Tailwind CSS v4, animated with anime.js), item "${name}" in the mebius shadcn registry.

1. If the mebius MCP server isn't connected yet, connect it (it signs in with my mebius account): claude mcp add --transport http mebius ${ORIGIN}/api/mcp
   Other clients and access tokens: ${ORIGIN}/settings/tokens
2. Call the mebius tool get_install_instructions for "${name}" and follow it: it adds the @mebius registry to components.json, then installs @mebius/charts-theme and @mebius/${name} with the shadcn CLI.
3. Render <${exportName} /> from components/${file} where it fits, and swap its sample data for this app's data (its props are typed and documented in the file).`;

const items = charts.map((c) => ({ ...c, prompt: promptFor(c) }));
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "charts.json"), JSON.stringify(items, null, 2));
await writeFile(
  join(OUT, "prompts.md"),
  `# mebius.design free charts: AI prompts\n\n${items.length} charts, extracted ${new Date().toISOString().slice(0, 10)}.\n\n` +
    items.map((c) => `## ${c.title}\n\nItem: \`${c.name}\` · Export: \`<${c.exportName} />\` · File: \`components/${c.file}\`\n\n\`\`\`text\n${c.prompt}\n\`\`\`\n`).join("\n"),
);
console.log(`wrote ${items.length} prompts to ${join(OUT, "prompts.md")}`);

if (!token) {
  console.log("no MEBIUS_TOKEN: skipped source download");
  process.exit(0);
}

const codeDir = join(OUT, "code");
await mkdir(codeDir, { recursive: true });
const failures = [];

const toCss = (json) => {
  const decls = (entries, indent = "  ") => entries.map(([k, v]) => `${indent}${k}: ${v};`).join("\n");
  const theme = Object.entries(json.cssVars?.theme ?? {});
  const vars = Object.entries(json.css?.[":where(:root), [data-charts]"] ?? {});
  const utilities = Object.entries(json.css ?? {}).filter(([k]) => k.startsWith("@utility "));
  return [
    "/* Generated from charts-theme.json. Tailwind CSS v4. */",
    "",
    theme.length ? `@theme inline {\n${theme.map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}` : "",
    vars.length ? `:where(:root), [data-charts] {\n${decls(vars)}\n}` : "",
    utilities.map(([k, v]) => `${k} {\n${decls(Object.entries(v))}\n}`).join("\n\n"),
    "",
  ].filter((s) => s !== "").join("\n");
};

const download = async (item, dir) => {
  const res = await fetch(`${ORIGIN}/r/${item}.json`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) { failures.push(`${item}: HTTP ${res.status}`); return []; }
  const json = await res.json();
  const files = json.files ?? [];
  await mkdir(dir, { recursive: true });
  if (!files.length) {
    // CSS-only items (the theme) ship variables instead of files.
    await writeFile(join(dir, `${item}.json`), JSON.stringify(json, null, 2));
    if (json.css || json.cssVars) await writeFile(join(dir, `${item}.css`), toCss(json));
    return json.registryDependencies ?? [];
  }
  for (const f of files) {
    const rel = (f.path ?? f.name ?? "component.tsx").split(/[\\/]/).pop();
    await writeFile(join(dir, rel), f.content ?? "");
  }
  return json.registryDependencies ?? [];
};

// Charts first.
const shared = new Set();
for (const c of items) {
  const deps = await download(c.name, join(codeDir, c.name));
  deps.filter((d) => d.startsWith("@mebius/")).forEach((d) => shared.add(d.slice("@mebius/".length)));
  console.log(`ok ${c.name}`);
}

// Shared components the charts import, fetched recursively.
const seen = new Set();
const queue = [...shared];
while (queue.length) {
  const dep = queue.shift();
  if (seen.has(dep)) continue;
  seen.add(dep);
  const deps = await download(dep, join(codeDir, "_shared", dep));
  deps.filter((d) => d.startsWith("@mebius/") && !seen.has(d.slice("@mebius/".length)))
    .forEach((d) => queue.push(d.slice("@mebius/".length)));
  console.log(`ok _shared/${dep}`);
}
console.log(failures.length ? `failures:\n${failures.join("\n")}` : `all charts downloaded (${seen.size} shared items)`);
