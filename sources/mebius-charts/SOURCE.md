# mebius-charts

Os 62 chart cards gratuitos de https://www.mebius.design/freebies/charts, extraídos do registry oficial em 2026-10-30.

## Conteúdo

- `charts.json` — catálogo da origem: `name`, `title`, `exportName`, `file`, `demo` e `prompt` de cada chart.
- `prompts.md` — os 62 prompts do botão "Copy AI prompt" do site, para instalar pelo MCP oficial.
- `code/charts-<nome>/` — o componente de cada chart (React 19, TypeScript, Tailwind v4, anime.js).
- `code/_shared/` — os 25 módulos que os charts importam, mais `utils/utils.ts` (`cn`, que o registry não entrega porque vem do shadcn).
- `code/_shared/charts-theme/charts-theme.json` — o tema original do registry; `charts-theme.css` é o mesmo tema pronto para Tailwind v4.
- `fetch.mjs` — baixa tudo de novo.
- `SHA256SUMS.txt` — checksums dos arquivos baixados.

## Regras para portar

- O `ChartCard` carrega `data-charts`, que escopa os tokens ao card; mantenha o seletor `:where(:root), [data-charts]` do `charts-theme.css`.
- As classes `typo-*`, `*-surface-*` e `font-rounded` vêm do `charts-theme.css`. Sem ele o chart renderiza sem estilo.
- O código usa recursos do Tailwind v4 (`@utility`, `@theme inline`, `bg-linear-to-b`).
- A fonte é SF Pro Rounded. Sem ela instalada, o fallback é `ui-rounded` e depois a fonte do sistema. Para trocar, altere `--font-charts-rounded`.
- Jeito oficial, quando o destino usa shadcn: conecte o MCP (`claude mcp add --transport http mebius https://www.mebius.design/api/mcp`) e use o prompt do chart em `prompts.md`.

## Licença

https://www.mebius.design/license permite uso em projetos pessoais, comerciais e de clientes.
Proíbe compartilhar ou redistribuir os arquivos, publicá-los online e transformá-los em biblioteca ou template.
O texto cobre compras e não cita os freebies; trate os charts pelas mesmas regras.

## Baixar de novo

Requer um token gratuito de https://www.mebius.design/settings/tokens.

```sh
MEBIUS_TOKEN=... node sources/mebius-charts/fetch.mjs
cd sources/mebius-charts && find code charts.json prompts.md -type f | sort | xargs sha256sum > SHA256SUMS.txt && cd ../..
npm run catalog && npm run check
```

Revise o diff de `code/` antes de commitar: uma mudança ali veio da origem.
