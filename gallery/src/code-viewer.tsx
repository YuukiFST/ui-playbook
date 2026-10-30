import { Suspense, use, useState } from "react"

import type { CatalogItem } from "./catalog"
import { extractTypeBlock, loadSourceText } from "./registry"
import { CopyButton } from "./ui"

const textCache = new Map<string, Promise<string>>()

function getSourceText(repoPath: string): Promise<string> {
  const cached = textCache.get(repoPath)
  if (cached) return cached
  const loading = loadSourceText(repoPath)
  textCache.set(repoPath, loading)
  return loading
}

function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <CopyButton text={code} label={`Copiar ${label}`} />
      </div>
      <pre tabIndex={0} aria-label={label} className="max-h-[70vh] overflow-auto rounded-xl bg-white p-4 font-mono text-xs leading-5 text-zinc-900 [tab-size:2] outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function LoadedCode({ path }: { path: string }) {
  return <CodeBlock code={use(getSourceText(path))} label="código" />
}

function LoadedProps({ item }: { item: CatalogItem }) {
  const text = use(getSourceText(item.entry))
  const block = item.propsType ? extractTypeBlock(text, item.propsType) : null
  if (!block) return <p className="text-sm text-zinc-600">{item.entry} não declara um tipo {item.exportName}Props. Veja os parâmetros na aba Código.</p>
  return <CodeBlock code={block} label="tipo das props" />
}

const loading = <p className="text-sm text-zinc-500">Carregando…</p>

export function PropsPanel({ item }: { item: CatalogItem }) {
  return (
    <Suspense fallback={loading}>
      <LoadedProps item={item} />
    </Suspense>
  )
}

export function CodePanel({ item }: { item: CatalogItem }) {
  const paths = [item.entry, ...item.files.map((file) => file.path)]
  const [path, setPath] = useState(item.entry)
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm text-zinc-600">
        Arquivo
        <select
          value={path}
          onChange={(event) => setPath(event.target.value)}
          className="h-10 max-w-full rounded-lg bg-white px-3 font-mono text-xs text-zinc-900 shadow-[0_0_0_1px_var(--color-zinc-200)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {paths.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <Suspense fallback={loading}>
        <LoadedCode path={path} />
      </Suspense>
    </div>
  )
}
