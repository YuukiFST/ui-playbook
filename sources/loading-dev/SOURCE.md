# loading-dev

Os 36 spinners de https://loading.dev, baixados do repositório oficial https://github.com/jakubkrehel/loading na tag `v0.3.8` (a mesma versão do pacote npm `loading-dev`).

## Conteúdo

- `spinners.json`: um item por spinner, extraído do mapa `SPINNERS` de `code/spinners.ts`: `name`, `title`, `exportName`, `file`.
- `code/`: todo o `src/` da tag, sem modificação, mais o `LICENSE.md`.
  Cada spinner é um `.tsx`; os módulos comuns (`frame.tsx`, `motion.ts`, `easing.ts`, `cap.ts`, `fade.ts`, `types.ts`) são importados por caminho relativo.
- `fetch.mjs`: baixa tudo de novo.
- `SHA256SUMS.txt`: checksums dos arquivos baixados.

## Regras para portar

- Não há alias nem Tailwind: os imports são relativos, então os arquivos de `files` vão para a mesma pasta do spinner.
  O `alias` em `source.json` existe só porque o manifesto exige; nenhum arquivo usa `@/`.
- Não há CSS global. Cada spinner injeta o próprio CSS com `<style href precedence>` do React 19, que deduplica e sobe a tag para o `<head>`.
  Por isso a stack exige React 19; em React 18 o CSS não é içado nem deduplicado.
- As classes geradas usam o prefixo `ld-` e as variáveis `--ld-*`. Confira se o destino não usa esse prefixo.
- A cor vem de `currentColor`: o spinner herda a cor do texto, ou recebe `color`.
- Props comuns a todos (`SpinnerProps` em `types.ts`): `size` (px), `color`, `duration` (ms), `playState`, `className`.
  Alguns spinners aceitam mais (`easing`, `cap`, etc.), declarados em `interface <Nome>Props` no próprio arquivo.
- Os spinners param de animar com `prefers-reduced-motion: reduce`.
- Alternativa quando o destino aceita a dependência: `npm install loading-dev` e `import { Arc } from "loading-dev"`, sem copiar arquivos.

## Licença

MIT (`code/LICENSE.md`): qualquer uso, inclusive redistribuição, desde que o aviso de copyright e o texto da licença acompanhem o código.
Ao portar, leve `LICENSE.md` junto ou cite o aviso no arquivo.

## Baixar de novo

```sh
node sources/loading-dev/fetch.mjs            # outra tag: LOADING_TAG=v0.3.9 node ...
cd sources/loading-dev && find code spinners.json -type f | sort | xargs sha256sum > SHA256SUMS.txt && cd ../..
npm run catalog && npm run check
```

Ao trocar a tag, atualize `origin`, `license.url` e `fetchedAt` em `source.json`.
Revise o diff de `code/` antes de commitar: uma mudança ali veio da origem.
