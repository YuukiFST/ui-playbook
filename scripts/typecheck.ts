// Type-checks the gallery, the scripts and every source with its own alias map.
import { spawnSync } from "node:child_process"
import { join, relative, resolve } from "node:path"

import { loadSourceGraphs, toPosix } from "./source-graph.ts"

const repoRoot = resolve(import.meta.dirname, "..")
// typescript@7 keeps bin/ out of its package "exports", so require.resolve cannot reach it.
const tsc = join(repoRoot, "node_modules", "typescript", "bin", "tsc")
const projects = ["gallery/tsconfig.json", "scripts/tsconfig.json", ...loadSourceGraphs(repoRoot).map((graph) => toPosix(relative(repoRoot, join(graph.dir, "tsconfig.json"))))]

const failed = projects.filter((project) => {
  console.log(`tsc -p ${project}`)
  return spawnSync(process.execPath, [tsc, "-p", project, "--noEmit"], { cwd: repoRoot, stdio: "inherit" }).status !== 0
})

if (failed.length > 0) {
  console.error(`type errors in: ${failed.join(", ")}`)
  process.exit(1)
}
