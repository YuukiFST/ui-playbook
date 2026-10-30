# AGENTS.md

Este repositório contém os 62 chart cards do mebius.design. O objetivo é um agente instalar qualquer chart em um sistema React existente usando o código exato do registry.

## Leia primeiro

- `charts.json` — catálogo. `name` é o item, `exportName` é o componente e `file` é o arquivo.
- `code/<name>/<file>` — fonte do chart.
- `code/_shared/` — dependências compartilhadas.
- `code/_shared/charts-theme/charts-theme.css` — tema pronto para Tailwind v4.
- `README.md` — mapa de destino dos arquivos compartilhados.

## Stack exigida

- React 19
- TypeScript
- Tailwind CSS v4
- `animejs@^4.5.0`
- `radix-ui`
- alias `@/` e o utilitário `cn` (`clsx` + `tailwind-merge`)

## Protocolo de instalação

1. Escolha o item em `charts.json` e leia o `file` inteiro antes de editar.
2. Liste os imports `@/...` do chart e copie os arquivos correspondentes de `code/_shared/`:
   - `@/components/ui/chart-*` → `components/ui/`
   - `@/hooks/use-*` → `hooks/`
   - `@/lib/chart-*` → `lib/`
   - `@/lib/utils` → `lib/utils.ts` (cópia pronta em `code/_shared/utils/utils.ts`)
3. Copie o chart para onde o sistema organiza componentes, por exemplo `components/charts/`. Mantenha o conteúdo; ajuste apenas o caminho dos imports se o alias não for `@/`.
4. Aplique `charts-theme.css` no CSS global. Mantenha o seletor `[data-charts]`: o `ChartCard` usa esse atributo para escopar os tokens.
5. Instale as dependências que faltarem.
6. Renderize `<ExportName />`. Todos os componentes aceitam props tipadas com defaults; leia o tipo `...Props` no arquivo e passe os dados do sistema. Se preferir, troque os valores `sample*`.
7. Rode typecheck e build, abra a página e corrija imports e caminhos.

## Regras

- Os charts são a fonte exata do registry. Não reescreva a lógica nem "melhore" o código; mudanças só de integração (imports, caminho do arquivo, dados).
- As classes `typo-*`, `*-surface-*` e `font-rounded` vêm do tema. Sem o CSS, o chart renderiza sem estilo.
- O tema usa SF Pro Rounded. Sem a fonte instalada, o fallback é `ui-rounded`/system; para trocar, altere `--font-charts-rounded`.
- O código usa recursos do Tailwind v4 (`@utility`, `bg-linear-to-b`). Se o sistema não usa Tailwind v4, avise antes de adaptar.
