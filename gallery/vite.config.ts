import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

import { findGraphForFile, loadSourceGraphs, resolveSpecifier } from "../scripts/source-graph.ts"

const repoRoot = fileURLToPath(new URL("..", import.meta.url))

/** Resolves each source's own alias (`@/lib/utils`) inside that source, so its files run unedited. */
function sourceAliases(): Plugin {
  const graphs = loadSourceGraphs(repoRoot)
  return {
    name: "design-system-source-aliases",
    enforce: "pre",
    resolveId(specifier, importer) {
      if (!importer) return null
      const importerPath = importer.split("?")[0]
      const graph = findGraphForFile(graphs, importerPath)
      return graph ? resolveSpecifier(graph, specifier, importerPath) : null
    },
  }
}

/** The repo's GitHub URL for the port prompt; a clone without an `origin` remote gets the local path only. */
function readRemoteUrl(): string | null {
  try {
    const url = execFileSync("git", ["remote", "get-url", "origin"], { cwd: repoRoot, encoding: "utf8" }).trim()
    return url.replace(/^git@github\.com:/, "https://github.com/").replace(/\.git$/, "")
  } catch {
    return null
  }
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [sourceAliases(), react(), tailwindcss()],
  define: {
    __DESIGN_SYSTEM_REPO__: JSON.stringify({ path: repoRoot.replace(/[\\/]$/, ""), remote: readRemoteUrl() }),
  },
  server: { fs: { allow: [repoRoot] } },
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1000 },
})
