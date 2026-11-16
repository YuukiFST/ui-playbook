import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path"

/** `sources/<id>/source.json`: where a source came from and how its files are wired. */
export type SourceManifest = {
  id: string
  title: string
  origin: string
  license: { url: string; summary: string }
  fetchedAt: string
  kind: string
  stack: string[]
  /** Imports starting with `prefix` resolve by file name to a module under `sharedDir`. */
  alias: { prefix: string; sharedDir: string }
  /** Stylesheets every item of the source needs (tokens, utilities), relative to the source dir. */
  styles: string[]
  /** `from` is a JSON array in the source dir; `entry` is a path template filled from each record's fields. */
  items: { from: string; entry: string }
}

/** A module the item needs besides its entry, with the alias specifier that names its destination in the target app. */
export type CatalogFile = { path: string; importPath: string | null }

export type CatalogItem = {
  id: string
  source: string
  name: string
  title: string
  kind: string
  exportName: string
  propsType: string | null
  entry: string
  files: CatalogFile[]
  packages: string[]
  styles: string[]
  lines: number
}

/** The manifest minus its item wiring, with paths made repo-relative. */
export type CatalogSource = Omit<SourceManifest, "items" | "styles"> & { dir: string; styles: string[]; itemCount: number }

export type Catalog = { sources: CatalogSource[]; items: CatalogItem[] }

export type SourceGraph = {
  manifest: SourceManifest
  /** Absolute path of `sources/<id>`. */
  dir: string
  /** Module file name without extension (`chart-card`) to its absolute path. */
  sharedModules: Map<string, string>
}

const MODULE_EXTENSIONS = [".tsx", ".ts"]
const IMPORT_PATTERNS = [/\bfrom\s+["']([^"'\n]+)["']/g, /\bimport\s+["']([^"'\n]+)["']/g, /\bimport\(\s*["']([^"'\n]+)["']\s*\)/g]

export const toPosix = (path: string) => path.split(sep).join("/")

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"))
}

function requireString(record: Record<string, unknown>, key: string, where: string): string {
  const value = record[key]
  if (typeof value !== "string" || value === "") throw new Error(`${where}: "${key}" must be a non-empty string`)
  return value
}

function requireRecord(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${where}: expected an object`)
  return Object.fromEntries(Object.entries(value))
}

function requireStringArray(value: unknown, where: string): string[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) throw new Error(`${where}: expected an array of strings`)
  return value
}

export function parseManifest(raw: unknown, where: string): SourceManifest {
  const record = requireRecord(raw, where)
  const license = requireRecord(record.license, `${where} license`)
  const alias = requireRecord(record.alias, `${where} alias`)
  const items = requireRecord(record.items, `${where} items`)
  return {
    id: requireString(record, "id", where),
    title: requireString(record, "title", where),
    origin: requireString(record, "origin", where),
    license: { url: requireString(license, "url", `${where} license`), summary: requireString(license, "summary", `${where} license`) },
    fetchedAt: requireString(record, "fetchedAt", where),
    kind: requireString(record, "kind", where),
    stack: requireStringArray(record.stack, `${where} stack`),
    alias: { prefix: requireString(alias, "prefix", `${where} alias`), sharedDir: requireString(alias, "sharedDir", `${where} alias`) },
    styles: requireStringArray(record.styles, `${where} styles`),
    items: { from: requireString(items, "from", `${where} items`), entry: requireString(items, "entry", `${where} items`) },
  }
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  })
}

function indexSharedModules(sharedDir: string): Map<string, string> {
  const modules = new Map<string, string>()
  for (const path of listFiles(sharedDir)) {
    if (!MODULE_EXTENSIONS.includes(extname(path))) continue
    const name = basename(path, extname(path))
    const existing = modules.get(name)
    if (existing) throw new Error(`two shared modules named "${name}": ${existing} and ${path}`)
    modules.set(name, path)
  }
  return modules
}

export function loadSourceGraphs(repoRoot: string): SourceGraph[] {
  const sourcesDir = join(repoRoot, "sources")
  return readdirSync(sourcesDir)
    .filter((id) => existsSync(join(sourcesDir, id, "source.json")))
    .sort()
    .map((id) => {
      const dir = join(sourcesDir, id)
      const manifest = parseManifest(readJson(join(dir, "source.json")), `sources/${id}/source.json`)
      if (manifest.id !== id) throw new Error(`sources/${id}/source.json: id "${manifest.id}" must match its directory`)
      return { manifest, dir, sharedModules: indexSharedModules(join(dir, manifest.alias.sharedDir)) }
    })
}

export function findGraphForFile(graphs: SourceGraph[], file: string): SourceGraph | undefined {
  const normalized = resolve(file)
  return graphs.find((graph) => normalized.startsWith(graph.dir + sep))
}

function resolveRelative(importer: string, specifier: string): string {
  const base = resolve(dirname(importer), specifier)
  const candidates = [base, ...MODULE_EXTENSIONS.map((ext) => base + ext), ...MODULE_EXTENSIONS.map((ext) => join(base, `index${ext}`))]
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile())
  if (!found) throw new Error(`${importer}: cannot resolve "${specifier}"`)
  return found
}

/** Absolute path of a local module, or null when the specifier names an npm package. */
export function resolveSpecifier(graph: SourceGraph, specifier: string, importer: string): string | null {
  if (specifier.startsWith(".")) return resolveRelative(importer, specifier)
  if (!specifier.startsWith(graph.manifest.alias.prefix)) return null
  const name = specifier.split("/").at(-1) ?? ""
  const path = graph.sharedModules.get(name)
  if (!path) throw new Error(`${importer}: "${specifier}" has no module named "${name}" in ${graph.manifest.alias.sharedDir}`)
  return path
}

export function readImportSpecifiers(source: string): string[] {
  const specifiers = new Set<string>()
  for (const pattern of IMPORT_PATTERNS) for (const match of source.matchAll(pattern)) specifiers.add(match[1])
  return [...specifiers]
}

function packageName(specifier: string): string | null {
  if (specifier.startsWith("node:")) return null
  const parts = specifier.split("/")
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]
}

type ImportClosure = { files: Map<string, string | null>; packages: Set<string> }

/** Every local module and package reachable from `entry`. */
export function collectImportClosure(graph: SourceGraph, entry: string): ImportClosure {
  const closure: ImportClosure = { files: new Map(), packages: new Set() }
  const queue = [entry]
  const seen = new Set<string>()
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    if (seen.has(file)) continue
    seen.add(file)
    for (const specifier of readImportSpecifiers(readFileSync(file, "utf8"))) {
      const local = resolveSpecifier(graph, specifier, file)
      if (local === null) {
        const name = packageName(specifier)
        if (name) closure.packages.add(name)
        continue
      }
      const importPath = specifier.startsWith(graph.manifest.alias.prefix) ? specifier : null
      if (local !== entry && !closure.files.has(local)) closure.files.set(local, importPath)
      queue.push(local)
    }
  }
  return closure
}

function fillTemplate(template: string, record: Record<string, unknown>, where: string): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => requireString(record, key, where))
}

export function buildCatalog(repoRoot: string, graphs: SourceGraph[]): Catalog {
  const repoPath = (path: string) => toPosix(relative(repoRoot, path))
  const sources: CatalogSource[] = []
  const items: CatalogItem[] = []
  for (const graph of graphs) {
    const { manifest, dir } = graph
    const itemsFile = join(dir, manifest.items.from)
    const records = readJson(itemsFile)
    if (!Array.isArray(records)) throw new Error(`${repoPath(itemsFile)}: expected an array`)
    const styles = manifest.styles.map((style) => repoPath(join(dir, style)))
    records.forEach((raw: unknown, index) => {
      const where = `${repoPath(itemsFile)}[${index}]`
      const record = requireRecord(raw, where)
      const entry = join(dir, fillTemplate(manifest.items.entry, record, where))
      const exportName = requireString(record, "exportName", where)
      const name = requireString(record, "name", where)
      const entrySource = readFileSync(entry, "utf8")
      const closure = collectImportClosure(graph, entry)
      const propsType = `${exportName}Props`
      items.push({
        id: `${manifest.id}/${name}`,
        source: manifest.id,
        name,
        title: requireString(record, "title", where),
        kind: manifest.kind,
        exportName,
        propsType: new RegExp(`\\b(type|interface) ${propsType}\\b`).test(entrySource) ? propsType : null,
        entry: repoPath(entry),
        files: [...closure.files]
          .map(([path, importPath]) => ({ path: repoPath(path), importPath }))
          .sort((a, b) => a.path.localeCompare(b.path)),
        packages: [...closure.packages].sort(),
        styles,
        lines: entrySource.split("\n").length,
      })
    })
    const { id, title, origin, license, fetchedAt, kind, stack, alias } = manifest
    sources.push({ id, title, origin, license, fetchedAt, kind, stack, alias, dir: repoPath(dir), styles, itemCount: records.length })
  }
  return { sources, items }
}

/** `paths` for a source's tsconfig: every alias specifier its files use, mapped to the module it resolves to. */
export function buildTsconfigPaths(graph: SourceGraph): Record<string, string[]> {
  const specifiers = new Map<string, string>()
  for (const file of listFiles(graph.dir)) {
    if (!MODULE_EXTENSIONS.includes(extname(file))) continue
    for (const specifier of readImportSpecifiers(readFileSync(file, "utf8"))) {
      if (!specifier.startsWith(graph.manifest.alias.prefix)) continue
      const local = resolveSpecifier(graph, specifier, file)
      if (local) specifiers.set(specifier, `./${toPosix(relative(graph.dir, local))}`)
    }
  }
  return Object.fromEntries([...specifiers].sort(([a], [b]) => a.localeCompare(b)).map(([specifier, path]) => [specifier, [path]]))
}
