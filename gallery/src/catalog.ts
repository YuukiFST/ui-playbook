import type { Catalog, CatalogItem, CatalogSource } from "../../scripts/source-graph.ts"
import catalogJson from "../../catalog.json"

export type { CatalogItem, CatalogSource }

export const catalog: Catalog = catalogJson

const sourcesById = new Map(catalog.sources.map((source) => [source.id, source]))

export function findSource(id: string): CatalogSource {
  const source = sourcesById.get(id)
  if (!source) throw new Error(`catalog.json lists no source "${id}"; run npm run catalog`)
  return source
}

export function findItem(id: string): CatalogItem | undefined {
  return catalog.items.find((item) => item.id === id)
}

export function filterItems(query: string, sourceId: string | null): CatalogItem[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return catalog.items.filter((item) => {
    if (sourceId && item.source !== sourceId) return false
    const haystack = `${item.title} ${item.id} ${item.exportName}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}
