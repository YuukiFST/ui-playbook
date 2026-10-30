import { catalog, type CatalogItem } from "./catalog"
import { itemHref } from "./route"

type SidebarProps = {
  query: string
  onQueryChange: (query: string) => void
  sourceId: string | null
  onSourceChange: (sourceId: string | null) => void
  items: CatalogItem[]
  activeItemId: string | null
}

const FOCUS_RING = "outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"
const sourceButton = `flex h-9 w-full items-center justify-between gap-3 rounded-lg px-3 text-start text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 aria-pressed:bg-zinc-100 aria-pressed:font-medium aria-pressed:text-zinc-900 ${FOCUS_RING}`

export function Sidebar({ query, onQueryChange, sourceId, onSourceChange, items, activeItemId }: SidebarProps) {
  return (
    <aside className="flex flex-col gap-6 border-zinc-200 bg-white p-5 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-e">
      <header>
        <a href="#/" className={`rounded text-base font-semibold text-zinc-900 ${FOCUS_RING}`}>
          Design System
        </a>
        <p className="mt-1 text-sm text-zinc-500 tabular-nums">
          {catalog.items.length} componentes de {catalog.sources.length} {catalog.sources.length === 1 ? "fonte" : "fontes"}
        </p>
      </header>

      <input
        type="search"
        name="q"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        aria-label="Buscar componentes"
        placeholder="Buscar por nome ou id"
        className="h-10 w-full rounded-lg bg-zinc-100 px-3 text-base text-zinc-900 placeholder:text-zinc-500 sm:text-sm outline-offset-0 focus-visible:outline-2 focus-visible:outline-blue-600"
      />

      <nav aria-label="Fontes">
        <h2 className="mb-2 px-3 text-xs font-medium text-zinc-500">Fontes</h2>
        <ul className="flex flex-col gap-0.5">
          <li>
            <button type="button" aria-pressed={sourceId === null} onClick={() => onSourceChange(null)} className={sourceButton}>
              Todas <span className="text-zinc-500 tabular-nums">{catalog.items.length}</span>
            </button>
          </li>
          {catalog.sources.map((source) => (
            <li key={source.id}>
              <button type="button" aria-pressed={sourceId === source.id} onClick={() => onSourceChange(source.id)} className={sourceButton}>
                <span className="truncate">{source.title}</span>
                <span className="text-zinc-500 tabular-nums">{source.itemCount}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Componentes" className="max-lg:hidden">
        <h2 className="mb-2 px-3 text-xs font-medium text-zinc-500">Componentes</h2>
        {items.length === 0 ? <p className="px-3 text-sm text-zinc-500">Nenhum componente corresponde à busca.</p> : null}
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={itemHref(item.id)}
                aria-current={item.id === activeItemId ? "page" : undefined}
                className={`block truncate rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 aria-[current=page]:bg-zinc-100 aria-[current=page]:font-medium aria-[current=page]:text-zinc-900 ${FOCUS_RING}`}
              >
                {item.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
