# Referências

Os originais de onde as regras de [`guidelines/`](../guidelines/) saíram, e a origem de cada um.
Para saber o que ler em uma tarefa, comece pelo [`AGENTS.md`](../AGENTS.md).
O índice dos posts do X, com a regra que cada um gerou, é [`x/INDEX.md`](x/INDEX.md); o das skills é [`skills/INDEX.md`](skills/INDEX.md).

## Origem

Tudo foi enviado pelo usuário. Sem outra data na coluna "Versão", foi baixado em 2026-12-04.

| Pasta | Origem | Versão | Licença |
| --- | --- | --- | --- |
| `skills/mengto/` | [MengTo/Skills](https://github.com/MengTo/Skills/tree/main/agent-skills/ui), `no-ai-design-slop` e `audit-ai-design-slop` | `upstreams.json` | MIT |
| `skills/jakubkrehel/` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills), pasta `skills/` sem `upskill` (excluída a pedido) | `upstreams.json` | MIT |
| `skills/emilkowalski/` | [emilkowalski/skills](https://github.com/emilkowalski/skills), pasta `skills/` sem `write-swift` (excluída a pedido) e os dois cheatsheets | `upstreams.json` | MIT |
| `skills/craft/` | [gustavo-fior/craft](https://github.com/gustavo-fior/craft), `skills/craft-design-engineering/` e `content/` (em `articles/`) | `upstreams.json` | Sem licença: todos os direitos reservados, só consulta |
| `skills/vercel-cli-ux/` | [vercel/vercel `packages/cli/.agents/skills/cli-ux/SKILL.md`](https://github.com/vercel/vercel/blob/main/packages/cli/.agents/skills/cli-ux/SKILL.md) | `upstreams.json` | Apache-2.0 (repo vercel/vercel) |
| `vercel/web-interface-guidelines/` | [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines), o mesmo conteúdo de [vercel.com/design/guidelines](https://vercel.com/design/guidelines) | `upstreams.json` | MIT |
| `vercel/design.md` | [vercel.com/design.md](https://vercel.com/design.md) | 2026-12-04 | Documentação da Vercel, só consulta |
| `vercel/design-engineer.md` | [vercel.com/design/engineer](https://vercel.com/design/engineer), texto extraído do HTML | 2026-12-04 | Documentação da Vercel, só consulta |
| `vercel/teaching-agents-product-design.md` | [Teaching agents product design at Vercel](https://vercel.com/blog/teaching-agents-product-design-at-vercel) | 2026-12-04 | Blog da Vercel, só consulta |
| `x/` | Posts listados em `x/posts.txt`, baixados por `node references/x/fetch.mjs` pela API do [fxtwitter](https://github.com/FxEmbed/FxEmbed) (o X exige login) | 2026-12-04 e 2026-12-07 | Dos autores, só consulta |
| `philpitus/components.md` | [philpitus.com/components](https://philpitus.com/components), só o índice das demos | 2026-12-04 | Sem licença: só referência visual |

Lacunas conhecidas:

- Do repo `gustavo-fior/craft` só vieram o skill e os artigos; o site Next.js com as demos ficou de fora.
- Vídeos do X: cada um tem a miniatura, a URL do mp4 e uma folha com 9 quadros em ordem (`<id>-<n>-frames.jpg`, gerada por `fetch.mjs --frames` com ffmpeg), que é como um agente "assiste" o vídeo.
- O post de Manan Tank (`2122007666835009733`) não está mais acessível (404 em 2026-12-07) e não tinha cópia; sobrou a regra em [`ai-interfaces`](../guidelines/ai-interfaces.md).
- As preferências em [`user-preferences`](../guidelines/user-preferences.md) vêm das sessões de 2026-12-01 a 2026-12-04; o histórico de conversas do PC anterior não está nesta máquina.

## Pendente

- **Dicas de Gabriel ([`gabriell_lab`](https://x.com/search?q=from%3Agabriell_lab%20tip)) e Michael Filipiuk ([`MichaelFilipiuk`](https://x.com/search?q=from%3AMichaelFilipiuk%20tip)):** os dois postam muitas dicas, mas a busca do X exige login.
  O usuário vai mandar as URLs dos posts; quando chegarem, siga "Registrar algo novo" no [`AGENTS.md`](../AGENTS.md).
  19 posts do Gabriel já estão salvos em `x/gabriell_lab/`; do Michael, nenhum.

## Atualizar

Repos do GitHub: o workflow `sync-skills` atualiza todo dia a partir de [`upstreams.json`](upstreams.json), que guarda o commit de cada cópia. À mão: `npm run sync`.

Páginas da Vercel, atualizadas só à mão: todas aceitam `.md` no fim da URL ou o header `Accept: text/markdown`.

Posts do X: `node references/x/fetch.mjs --frames` baixa só os que faltam; `--refresh` baixa todos de novo.
