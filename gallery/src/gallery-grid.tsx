import { findSource, type CatalogItem } from "./catalog"
import { ComponentPreview, MountWhenVisible } from "./preview"
import { itemHref } from "./route"
import { SourceSummary } from "./source-summary"
import { Button } from "./ui"

type GalleryGridProps = {
  items: CatalogItem[]
  query: string
  sourceId: string | null
  onClearFilters: () => void
}

export function GalleryGrid({ items, query, sourceId, onClearFilters }: GalleryGridProps) {
  const source = sourceId ? findSource(sourceId) : null
  return (
    <div className="flex flex-col gap-6 p-5 lg:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-balance text-zinc-900">{source ? source.title : "Todos os componentes"}</h1>
        <p className="text-sm text-zinc-500 tabular-nums">
          {items.length} {items.length === 1 ? "componente" : "componentes"}
          {query.trim() ? ` para “${query.trim()}”` : ""}
        </p>
      </header>

      {source ? <SourceSummary source={source} /> : null}

      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-white p-6">
          <p className="text-sm text-zinc-600">Nenhum componente corresponde à busca. Tente outro termo ou outra fonte.</p>
          <Button onClick={onClearFilters}>Limpar filtros</Button>
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,380px),1fr))] items-start gap-6">
          {items.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <a
                  href={itemHref(item.id)}
                  className="truncate rounded text-sm font-medium text-zinc-900 hover:underline outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  {item.title}
                </a>
                <span className="shrink-0 font-mono text-xs text-zinc-500">{item.exportName}</span>
              </div>
              <MountWhenVisible>
                <ComponentPreview item={item} />
              </MountWhenVisible>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
