import { useEffect, useState } from "react"

export type Route = { view: "grid" } | { view: "item"; id: string }

const ITEM_PREFIX = "#/item/"

export const itemHref = (id: string) => `${ITEM_PREFIX}${id}`

function parseHash(hash: string): Route {
  return hash.startsWith(ITEM_PREFIX) ? { view: "item", id: decodeURIComponent(hash.slice(ITEM_PREFIX.length)) } : { view: "grid" }
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash(window.location.hash))
      window.scrollTo({ top: 0 })
    }
    window.addEventListener("hashchange", onHashChange)
    return () => window.removeEventListener("hashchange", onHashChange)
  }, [])
  return route
}
