// Writes catalog.json and each source's tsconfig.json from sources/*/source.json.
// --check leaves the files alone and exits 1 when any of them is stale.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"

import { buildCatalog, buildTsconfigPaths, loadSourceGraphs, toPosix } from "./source-graph.ts"

const repoRoot = resolve(import.meta.dirname, "..")
const checkOnly = process.argv.includes("--check")

const graphs = loadSourceGraphs(repoRoot)
const catalog = buildCatalog(repoRoot, graphs)

const outputs = new Map<string, string>([[join(repoRoot, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n"]])
for (const graph of graphs) {
  const tsconfig = {
    extends: "../../tsconfig.base.json",
    compilerOptions: { paths: buildTsconfigPaths(graph) },
    include: ["code"],
  }
  outputs.set(join(graph.dir, "tsconfig.json"), JSON.stringify(tsconfig, null, 2) + "\n")
}

const stale = [...outputs].filter(([path, content]) => !existsSync(path) || readFileSync(path, "utf8") !== content)
const label = (path: string) => toPosix(relative(repoRoot, path))

if (checkOnly) {
  if (stale.length > 0) {
    console.error(`stale: ${stale.map(([path]) => label(path)).join(", ")}\nrun: npm run catalog`)
    process.exit(1)
  }
  console.log(`catalog up to date: ${catalog.items.length} items from ${catalog.sources.length} source(s)`)
  process.exit(0)
}

for (const [path, content] of stale) writeFileSync(path, content)
console.log(`${catalog.items.length} items from ${catalog.sources.length} source(s); wrote ${stale.map(([path]) => label(path)).join(", ") || "nothing (up to date)"}`)
