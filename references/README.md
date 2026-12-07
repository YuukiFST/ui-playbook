# Referências

Os originais de onde as regras de [`guidelines/`](../guidelines/) saíram, e a origem de cada um.
Para saber o que ler em uma tarefa, comece pelo [`AGENTS.md`](../AGENTS.md).
O índice dos posts do X, com a regra que cada um gerou, é [`x/INDEX.md`](x/INDEX.md).

## Origem

Tudo foi enviado pelo usuário. Sem outra data na coluna "Versão", foi baixado em 2026-12-04.

| Pasta | Origem | Versão | Licença |
| --- | --- | --- | --- |
| `skills/mengto/` | [MengTo/Skills](https://github.com/MengTo/Skills/tree/main/agent-skills/ui), `no-ai-design-slop` e `audit-ai-design-slop` | `30809c8` | MIT |
| `skills/jakubkrehel/` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills), pasta `skills/` | `672ae44` | MIT |
| `skills/emilkowalski/` | [emilkowalski/skills](https://github.com/emilkowalski/skills), pasta `skills/` e os dois cheatsheets | `f2a50de` | MIT |
| `skills/craft/` | [gustavo-fior/craft](https://github.com/gustavo-fior/craft), `skills/craft-design-engineering/` e `content/` (em `articles/`) | `586e23b` | Sem licença: todos os direitos reservados, só consulta |
| `skills/vercel-cli-ux/` | [vercel/vercel `packages/cli/.agents/skills/cli-ux/SKILL.md`](https://github.com/vercel/vercel/blob/main/packages/cli/.agents/skills/cli-ux/SKILL.md) | `155eacf` | Apache-2.0 (repo vercel/vercel) |
| `vercel/web-interface-guidelines/` | [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines), o mesmo conteúdo de [vercel.com/design/guidelines](https://vercel.com/design/guidelines) | `434b7f9` | MIT |
| `vercel/geist/` | [vercel.com/geist](https://vercel.com/geist/introduction), cada página em Markdown (`<url>.md`) | 2026-12-04 | Documentação da Vercel, só consulta |
| `vercel/design.md` | [vercel.com/design.md](https://vercel.com/design.md) | 2026-12-04 | Documentação da Vercel, só consulta |
| `vercel/design-engineer.md` | [vercel.com/design/engineer](https://vercel.com/design/engineer), texto extraído do HTML | 2026-12-04 | Documentação da Vercel, só consulta |
| `vercel/teaching-agents-product-design.md` | [Teaching agents product design at Vercel](https://vercel.com/blog/teaching-agents-product-design-at-vercel) | 2026-12-04 | Blog da Vercel, só consulta |
| `x/` | Posts listados em `x/posts.txt`, baixados por `node references/x/fetch.mjs` pela API do [fxtwitter](https://github.com/FxEmbed/FxEmbed) (o X exige login) | 2026-12-04 e 2026-12-07 | Dos autores, só consulta |
| `dashboards/*.{jpg,png}` | 8 dashboards enviados como imagem; autores não informados | 2026-12-03 | Dos autores, só consulta |
| `dashboards/ingotui/` | Capturas dos 15 templates de [ingotui.com/templates](https://ingotui.com/templates) | 2026-12-03 | Do site, só consulta |
| `components/mebius-charts/` | [mebius.design/freebies/charts](https://www.mebius.design/freebies/charts), 62 chart cards em React | 2026-10-30 | Uso em projetos próprios e de clientes; publicar os arquivos é proibido |
| `components/loading-dev/` | [jakubkrehel/loading](https://github.com/jakubkrehel/loading), 36 spinners em React | `v0.3.8`, 2026-11-09 | MIT |
| `philpitus/components.md` | [philpitus.com/components](https://philpitus.com/components), só o índice das demos | 2026-12-04 | Sem licença: só referência visual |

Lacunas conhecidas:

- `geist/icons` e `geist/terminal` não têm versão Markdown (o servidor responde "Not found" em `.md`). Consulte no site.
- Os componentes do Geist são publicados como `@vercel/geistcn`, que não está no npm público (404 em 2026-12-04). As páginas trazem a API e exemplos de uso, não a implementação.
- Do repo `gustavo-fior/craft` só vieram o skill e os artigos; o site Next.js com as demos ficou de fora.
- Vídeos do X: cada um tem a miniatura, a URL do mp4 e uma folha com 9 quadros em ordem (`<id>-<n>-frames.jpg`, gerada por `fetch.mjs --frames` com ffmpeg), que é como um agente "assiste" o vídeo.
- O post de Manan Tank (`2122007666835009733`) não está mais acessível (404 em 2026-12-07) e não tinha cópia; sobrou a regra em [`ai-interfaces`](../guidelines/ai-interfaces.md).
- As preferências em [`user-preferences`](../guidelines/user-preferences.md) vêm das sessões de 2026-12-01 a 2026-12-04; o histórico de conversas do PC anterior não está nesta máquina.

## Pendente

- **Dicas de Gabriel ([`gabriell_lab`](https://x.com/search?q=from%3Agabriell_lab%20tip)) e Michael Filipiuk ([`MichaelFilipiuk`](https://x.com/search?q=from%3AMichaelFilipiuk%20tip)):** os dois postam muitas dicas, mas a busca do X exige login.
  O usuário vai mandar as URLs dos posts; quando chegarem, siga "Registrar algo novo" no [`AGENTS.md`](../AGENTS.md).
  19 posts do Gabriel já estão salvos em `x/gabriell_lab/`; do Michael, nenhum.

## Atualizar

Repos do GitHub: clone com `--depth 1`, copie as mesmas pastas da tabela e atualize a coluna "Versão" com o SHA novo.

Páginas da Vercel: todas aceitam `.md` no fim da URL ou o header `Accept: text/markdown`.
A lista de páginas do Geist sai do sitemap:

```sh
curl -sL https://vercel.com/sitemap.xml | grep -o 'https://vercel.com/geist/[^<]*' | grep -v /assets/
```

Posts do X: `node references/x/fetch.mjs --frames` baixa só os que faltam; `--refresh` baixa todos de novo.

Componentes: "Baixar de novo" no `SOURCE.md` de cada um.
