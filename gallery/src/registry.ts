import type { ComponentType } from "react"

import type { CatalogItem } from "./catalog"

// Keys are relative to this file: "../../sources/<id>/...". Catalog paths are repo-relative: "sources/<id>/...".
const componentModules = import.meta.glob<Record<string, unknown>>("../../sources/*/code/**/*.tsx")
const sourceTexts = import.meta.glob<string>("../../sources/*/code/**/*.{ts,tsx}", { query: "?raw", import: "default" })

const toGlobKey = (repoPath: string) => `../../${repoPath}`

function isComponent(value: unknown): value is ComponentType {
  return typeof value === "function" || (typeof value === "object" && value !== null && "$$typeof" in value)
}

export async function loadComponent(item: CatalogItem): Promise<ComponentType> {
  const load = componentModules[toGlobKey(item.entry)]
  if (!load) throw new Error(`${item.entry} is not under sources/*/code; the gallery cannot load it`)
  const component = (await load())[item.exportName]
  if (!isComponent(component)) throw new Error(`${item.entry} does not export a component named ${item.exportName}`)
  return component
}

export async function loadSourceText(repoPath: string): Promise<string> {
  const load = sourceTexts[toGlobKey(repoPath)]
  if (!load) throw new Error(`${repoPath} is not under sources/*/code`)
  return load()
}

/** The `type <Name>Props = ...` or `interface <Name>Props {...}` block, up to the first `}` at column 0. */
export function extractTypeBlock(sourceText: string, typeName: string): string | null {
  const lines = sourceText.split("\n")
  const start = lines.findIndex((line) => new RegExp(`^(export )?(type|interface) ${typeName}\\b`).test(line))
  if (start === -1) return null
  if (lines[start].trimEnd().endsWith("}")) return lines[start]
  const end = lines.findIndex((line, index) => index >= start && /^}/.test(line))
  return lines.slice(start, end === -1 ? start + 1 : end + 1).join("\n")
}
