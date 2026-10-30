import { Component, Suspense, use, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"

import type { CatalogItem } from "./catalog"
import { loadComponent } from "./registry"

const componentCache = new Map<string, Promise<ComponentType>>()

function getComponent(item: CatalogItem): Promise<ComponentType> {
  const cached = componentCache.get(item.id)
  if (cached) return cached
  const loading = loadComponent(item)
  componentCache.set(item.id, loading)
  return loading
}

function LoadedComponent({ item }: { item: CatalogItem }) {
  const Loaded = use(getComponent(item))
  return <Loaded />
}

class PreviewErrorBoundary extends Component<{ title: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">{this.props.title} falhou ao renderizar.</p>
        <p className="mt-1 font-mono text-xs break-words">{this.state.error.message}</p>
      </div>
    )
  }
}

function PreviewPlaceholder() {
  return <div aria-hidden className="h-80 rounded-3xl bg-zinc-200/60" />
}

/** Renders the item with its sample data, as the source ships it. */
export function ComponentPreview({ item }: { item: CatalogItem }) {
  return (
    <PreviewErrorBoundary key={item.id} title={item.title}>
      <Suspense fallback={<PreviewPlaceholder />}>
        <LoadedComponent item={item} />
      </Suspense>
    </PreviewErrorBoundary>
  )
}

/** Mounts children only once they near the viewport, so a grid of animated components loads as you scroll. */
export function MountWhenVisible({ children }: { children: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = anchor.current
    if (!node || visible) return
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setVisible(true), { rootMargin: "600px 0px" })
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  return <div ref={anchor}>{visible ? children : <PreviewPlaceholder />}</div>
}
