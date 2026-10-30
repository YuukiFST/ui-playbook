import { useState } from "react"

import { filterItems, findItem } from "./catalog"
import { GalleryGrid } from "./gallery-grid"
import { ItemDetail } from "./item-detail"
import { useHashRoute } from "./route"
import { Sidebar } from "./sidebar"

export function App() {
  const route = useHashRoute()
  const [query, setQuery] = useState("")
  const [sourceId, setSourceId] = useState<string | null>(null)
  const items = filterItems(query, sourceId)
  const activeItem = route.view === "item" ? findItem(route.id) : undefined

  const showGrid = (nextSourceId: string | null) => {
    setSourceId(nextSourceId)
    window.location.hash = "#/"
  }

  return (
    <div className="min-h-dvh bg-zinc-100 font-sans text-zinc-900 lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
      <Sidebar
        query={query}
        onQueryChange={setQuery}
        sourceId={sourceId}
        onSourceChange={showGrid}
        items={items}
        activeItemId={activeItem?.id ?? null}
      />
      <main className="min-w-0">
        {route.view === "grid" ? (
          <GalleryGrid
            items={items}
            query={query}
            sourceId={sourceId}
            onClearFilters={() => {
              setQuery("")
              setSourceId(null)
            }}
          />
        ) : activeItem ? (
          <ItemDetail key={activeItem.id} item={activeItem} />
        ) : (
          <div className="flex flex-col items-start gap-2 p-5 lg:p-8">
            <h1 className="text-xl font-semibold">Componente não encontrado</h1>
            <p className="text-sm text-zinc-600">
              Nenhum item do catálogo tem o id <code className="font-mono">{route.id}</code>. Ele pode ter sido renomeado; rode{" "}
              <code className="font-mono">npm run catalog</code> se você acabou de adicionar uma fonte.
            </p>
            <a href="#/" className="text-sm text-blue-700 underline-offset-2 hover:underline">
              Ver todos os componentes
            </a>
          </div>
        )}
      </main>
    </div>
  )
}
