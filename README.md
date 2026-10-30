# mebius.design · 62 free charts

Código-fonte e prompts dos 62 charts de https://www.mebius.design/freebies/charts, extraídos do registry oficial.

## Estrutura

- `prompts.md` — os 62 prompts, um por chart, iguais ao botão "Copy AI prompt" do site.
- `charts.json` — catálogo com `name`, `title`, `exportName`, `file` e `prompt` de cada chart.
- `code/charts-<nome>/<arquivo>.tsx` — o componente de cada chart, em React 19, TypeScript, Tailwind v4 e anime.js.
- `code/_shared/` — os 25 itens compartilhados que os charts importam, mais o utilitário `cn` em `code/_shared/utils/utils.ts`.
- `code/_shared/charts-theme/charts-theme.json` — o tema original do registry (variáveis e `cssVars`).
- `code/_shared/charts-theme/charts-theme.css` — o mesmo tema pronto para colar no CSS global (Tailwind v4).
- `AGENTS.md` — protocolo para um agente instalar um chart no seu sistema.
- `fetch-charts.mjs` — regenera tudo. Requer `MEBIUS_TOKEN` (token gratuito de mebius.design/settings/tokens).

## Onde colocar os arquivos compartilhados

- `charts-chart-*`, `charts-icons`, `charts-menu`, `charts-swatch`, `charts-tabs`, `charts-segmented-control`, `charts-button`, `charts-tick-label`, `charts-tooltip-*`, `charts-legend-*`, `charts-marker`, `charts-trend`, `charts-trends-tooltip`, `charts-icon-tile`, `charts-change-badge` → `components/ui/`
- `charts-use-chart-motion`, `charts-use-chart-size`, `charts-use-controllable-state` → `hooks/`
- `charts-format`, `charts-series`, `charts-arcs` → `lib/`
- `utils` → `lib/utils.ts`
- `charts-theme` → aplique `charts-theme.css` no seu CSS global; as variáveis são escopadas em `[data-charts]`.

## Como usar

1. **Jeito oficial:** conecte o MCP mebius (`claude mcp add --transport http mebius https://www.mebius.design/api/mcp`), cole o prompt do chart e deixe o agente instalar via shadcn. O prompt já contém o item e o arquivo corretos.
2. **Manual:** instale `animejs`, `radix-ui`, `clsx` e `tailwind-merge`, copie o `.tsx` do chart e os compartilhados para os caminhos acima, e aplique `charts-theme.css`. Os imports usam o alias `@/`, então o projeto precisa do alias do shadcn.

O código é a fonte exata do registry, com tipos e comentários; o `.json` de cada chart não foi salvo porque o `.tsx` já contém tudo.
