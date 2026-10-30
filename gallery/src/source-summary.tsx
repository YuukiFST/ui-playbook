import type { CatalogSource } from "./catalog"

/** Where a source came from and what its license allows: read it before porting. */
export function SourceSummary({ source }: { source: CatalogSource }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-xl bg-white p-5 text-sm sm:grid-cols-[max-content_1fr]">
      <dt className="text-zinc-500">Origem</dt>
      <dd className="min-w-0 break-words">
        <a href={source.origin} target="_blank" rel="noreferrer" className="text-blue-700 underline-offset-2 hover:underline">
          {source.origin}
        </a>
      </dd>
      <dt className="text-zinc-500">Licença</dt>
      <dd className="text-pretty text-zinc-900">
        {source.license.summary}{" "}
        <a href={source.license.url} target="_blank" rel="noreferrer" className="text-blue-700 underline-offset-2 hover:underline">
          Ler licença
        </a>
      </dd>
      <dt className="text-zinc-500">Stack</dt>
      <dd className="font-mono text-xs leading-5 text-zinc-900">{source.stack.join(" · ")}</dd>
      <dt className="text-zinc-500">Extraído em</dt>
      <dd className="text-zinc-900 tabular-nums">{source.fetchedAt}</dd>
      <dt className="text-zinc-500">Pasta</dt>
      <dd className="font-mono text-xs leading-5 text-zinc-900">{source.dir}</dd>
    </dl>
  )
}
