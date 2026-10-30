import { Tabs } from "radix-ui"
import { useState } from "react"

import { findSource, type CatalogItem } from "./catalog"
import { CodePanel, PropsPanel } from "./code-viewer"
import { buildPortPrompt } from "./port-prompt"
import { ComponentPreview } from "./preview"
import { SourceSummary } from "./source-summary"
import { Button, CopyButton, ToggleRow } from "./ui"

type Backdrop = "white" | "gray" | "dark"

const backdropClasses: Record<Backdrop, string> = { white: "bg-white", gray: "bg-zinc-200", dark: "bg-zinc-900" }
const backdropOptions: { value: Backdrop; label: string }[] = [
  { value: "white", label: "Branco" },
  { value: "gray", label: "Cinza" },
  { value: "dark", label: "Escuro" },
]

const WIDTH_PRESETS = [320, 400, 560, 800] as const
const MIN_WIDTH = 280
const MAX_WIDTH = 1200

const tabTrigger =
  "h-10 rounded-md px-3 text-sm font-medium text-zinc-600 hover:text-zinc-900 data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"

export function ItemDetail({ item }: { item: CatalogItem }) {
  const source = findSource(item.source)
  const [width, setWidth] = useState(400)
  const [backdrop, setBackdrop] = useState<Backdrop>("gray")
  const [replayCount, setReplayCount] = useState(0)
  const portPrompt = buildPortPrompt(item, source, __DESIGN_SYSTEM_REPO__)

  return (
    <div className="flex flex-col gap-6 p-5 lg:p-8">
      <a href="#/" className="self-start rounded text-sm text-zinc-500 hover:text-zinc-900 outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600">
        ← Todos os componentes
      </a>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-xl font-semibold text-balance text-zinc-900">{item.title}</h1>
          <p className="font-mono text-xs [overflow-wrap:anywhere] text-zinc-500">
            {item.id} · {item.kind} · {item.lines} linhas
          </p>
        </div>
        <CopyButton text={portPrompt} label="Copiar prompt de port" tone="primary" />
      </header>

      <section aria-label="Pré-visualização" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="preview-width" className="text-sm text-zinc-600">
              Largura
            </label>
            <input
              id="preview-width"
              type="range"
              min={MIN_WIDTH}
              max={MAX_WIDTH}
              step={10}
              value={width}
              onChange={(event) => setWidth(Number(event.target.value))}
              className="w-40 accent-zinc-900"
            />
            <output htmlFor="preview-width" className="w-14 text-sm text-zinc-900 tabular-nums">
              {width} px
            </output>
            <div className="flex gap-1">
              {WIDTH_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={preset === width}
                  onClick={() => setWidth(preset)}
                  className="h-8 rounded-md px-2 text-xs text-zinc-600 tabular-nums hover:bg-zinc-200 aria-pressed:bg-zinc-200 aria-pressed:text-zinc-900 outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <ToggleRow label="Fundo" options={backdropOptions} value={backdrop} onChange={setBackdrop} />
          <Button onClick={() => setReplayCount((count) => count + 1)}>Repetir animação</Button>
        </div>

        <div className={`overflow-x-auto rounded-2xl p-6 sm:p-10 ${backdropClasses[backdrop]}`}>
          <div className="mx-auto" style={{ width }}>
            <ComponentPreview key={replayCount} item={item} />
          </div>
        </div>
      </section>

      <Tabs.Root defaultValue="prompt" className="flex flex-col gap-4">
        <Tabs.List aria-label="Detalhes do componente" className="inline-flex self-start rounded-lg bg-zinc-200/70 p-1">
          <Tabs.Trigger value="prompt" className={tabTrigger}>
            Prompt de port
          </Tabs.Trigger>
          <Tabs.Trigger value="props" className={tabTrigger}>
            Props
          </Tabs.Trigger>
          <Tabs.Trigger value="code" className={tabTrigger}>
            Código
          </Tabs.Trigger>
          <Tabs.Trigger value="files" className={tabTrigger}>
            Arquivos
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="prompt" className="flex flex-col gap-3">
          <p className="max-w-prose text-sm text-pretty text-zinc-600">
            Cole este texto num agente aberto no sistema de destino. Ele aponta para o catálogo e para o protocolo de port do AGENTS.md.
          </p>
          <pre tabIndex={0} aria-label="Prompt de port" className="overflow-auto rounded-xl bg-white p-4 font-mono text-xs leading-5 whitespace-pre-wrap text-zinc-900 outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600">
            {portPrompt}
          </pre>
        </Tabs.Content>

        <Tabs.Content value="props">
          <PropsPanel item={item} />
        </Tabs.Content>

        <Tabs.Content value="code">
          <CodePanel key={item.id} item={item} />
        </Tabs.Content>

        <Tabs.Content value="files" className="flex flex-col gap-6">
          <FileTable item={item} />
          <SourceSummary source={source} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}

function FileTable({ item }: { item: CatalogItem }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">Arquivos que o componente precisa</caption>
          <thead className="text-xs text-zinc-500">
            <tr>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                Destino (import)
              </th>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                Arquivo neste repositório
              </th>
            </tr>
          </thead>
          <tbody className="font-mono text-xs text-zinc-900">
            <tr className="border-t border-zinc-100">
              <td className="px-4 py-2.5 whitespace-nowrap">{item.exportName} (entrada)</td>
              <td className="px-4 py-2.5 break-all">{item.entry}</td>
            </tr>
            {item.files.map((file) => (
              <tr key={file.path} className="border-t border-zinc-100">
                <td className="px-4 py-2.5 whitespace-nowrap">{file.importPath ?? "import relativo"}</td>
                <td className="px-4 py-2.5 break-all">{file.path}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-x-6 gap-y-3 rounded-xl bg-white p-5 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-zinc-500">Pacotes npm</dt>
        <dd className="font-mono text-xs leading-5 text-zinc-900">{item.packages.join(" · ")}</dd>
        <dt className="text-zinc-500">Estilos</dt>
        <dd className="font-mono text-xs leading-5 break-all text-zinc-900">{item.styles.join(" · ")}</dd>
      </dl>
    </div>
  )
}
