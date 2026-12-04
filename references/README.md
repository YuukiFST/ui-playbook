# Referências

Material de consulta permanente para qualquer agente que construa, porte ou revise UI com este design system.
Tudo aqui é cópia da origem, sem edição: muda só quando a origem é baixada de novo (veja "Atualizar").

## Ordem de autoridade

Quando duas referências discordam, vale a de cima:

1. **Overrides do usuário** (`sources/` e o slot que cada um ocupa): definem a forma, o efeito, a animação e o layout do componente daquele slot.
2. **Geist** (`vercel/geist/`): a base. Define o tema (cores, tipografia, materiais, grid) e a forma de todo componente que ainda não tem override.
3. **Regras de qualidade**: [`GUIDELINES.md`](../GUIDELINES.md) e [`vercel/web-interface-guidelines/`](vercel/web-interface-guidelines/README.md). Valem para todo componente, da base ou de override.
4. **Skills** (`skills/`): lentes de construção e revisão. Ajudam a executar e auditar, não mudam o tema nem a forma de um slot.

## Qual consultar

| Tarefa | Leia |
| --- | --- |
| Cor, tipografia, raio, sombra, grid | `vercel/geist/colors.md`, `typography.md`, `materials.md`, `grid.md`, `font.md` |
| Componente da base | `vercel/geist/<componente>.md` (API, variantes, estados, exemplos) |
| Peça de marketing, deck, relatório, social card | `vercel/design.md` |
| Interação, foco, formulário, acessibilidade, performance | `vercel/web-interface-guidelines/README.md` |
| Animação (criar, revisar, cortar) | `skills/emilkowalski/` (`animate`, `review-animations`, `improve-animations`, `animation-performance`), `skills/jakubkrehel/better-motion/`, `skills/craft/articles/motion/` |
| Layout, espaçamento, raio aninhado, hit area | `skills/jakubkrehel/better-layout/`, `skills/craft/articles/layout/` |
| Cor e contraste | `skills/jakubkrehel/better-colors/`, `skills/craft/articles/color/` |
| Tipografia | `skills/jakubkrehel/better-typography/`, `skills/craft/articles/typography/` |
| Acessibilidade | `skills/jakubkrehel/better-accessibility/` |
| Texto de interface | `skills/jakubkrehel/better-writing/` |
| Revisão geral de uma tela | `skills/jakubkrehel/interface-review/`, `skills/craft/craft-design-engineering/` |
| Tirar cara de "feito por IA" | `skills/mengto/no-ai-design-slop/` (ao construir), `skills/mengto/audit-ai-design-slop/` (ao auditar) |
| Testar o limite de um componente | `skills/emilkowalski/break-ui/`, `skills/jakubkrehel/break/` |
| Layout shift | `skills/emilkowalski/fix-layout-shift/` |
| UI de linha de comando | `skills/vercel-cli-ux/SKILL.md` |
| UI de agente (status, aprovação, contexto, tokens) | `philpitus/components.md` (demos ao vivo) |
| Detalhes de produto real (tabela, email, formulário, loading, cópia, contexto para agentes) | `x/INDEX.md`: posts de John Phamous e nonzeroexitcode. O texto é curto; a lição está na imagem em `x/<autor>/media/`, então abra a imagem |
| Postura do design engineer | `vercel/design-engineer.md`, `vercel/teaching-agents-product-design.md` |

Os skills foram escritos para serem carregados por agentes: leia o `SKILL.md` primeiro e os arquivos que ele aponta só quando a tarefa pedir.

## Origem

Baixado em 2026-12-04.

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
| `x/` | Posts listados em `x/posts.txt`, baixados por `node references/x/fetch.mjs` pela API do [fxtwitter](https://github.com/FxEmbed/FxEmbed) (o X exige login) | 2026-12-04 | Dos autores, só consulta |
| `philpitus/components.md` | [philpitus.com/components](https://philpitus.com/components), só o índice das demos | 2026-12-04 | Sem licença: só referência visual |

Lacunas conhecidas:

- `geist/icons` e `geist/terminal` não têm versão Markdown (o servidor responde "Not found" em `.md`). Consulte no site.
- Os componentes do Geist são publicados como `@vercel/geistcn`, que não está no npm público (404 em 2026-12-04). As páginas trazem a API e exemplos de uso, não a implementação: a base deste repo é reconstruída a partir delas.
- Do repo `gustavo-fior/craft` só vieram o skill e os artigos; o site Next.js com as demos ficou de fora.
- Vídeos do X: cada um tem a miniatura, a URL do mp4 e uma folha com 9 quadros em ordem (`<id>-<n>-frames.jpg`, gerada por `fetch.mjs --frames` com ffmpeg), que é como um agente "assiste" o vídeo.
- As lições dos posts já estão destiladas em [`GUIDELINES.md`](../GUIDELINES.md), com o link de cada post. Três não viraram regra por serem sobre ferramentas de agentes, não interface: `2049537964980728255`, `2049537981346885955` e `2056423342488596576`.

## Pendente

- **Dicas de Gabriel ([`gabriell_lab`](https://x.com/search?q=from%3Agabriell_lab%20tip)) e Michael Filipiuk ([`MichaelFilipiuk`](https://x.com/search?q=from%3AMichaelFilipiuk%20tip)):** os dois postam muitas dicas, mas a busca do X exige login.
  O usuário vai mandar as URLs dos posts; quando chegarem, acrescente em `x/posts.txt`, rode `node references/x/fetch.mjs --frames` e destile as regras novas em `GUIDELINES.md`, pulando as que já estão lá (o arquivo já cita vários posts do Gabriel).

## Atualizar

Repos do GitHub: clone com `--depth 1`, copie as mesmas pastas da tabela e atualize a coluna "Versão" com o SHA novo.

Páginas da Vercel: todas aceitam `.md` no fim da URL ou o header `Accept: text/markdown`.
A lista de páginas do Geist sai do sitemap:

```sh
curl -sL https://vercel.com/sitemap.xml | grep -o 'https://vercel.com/geist/[^<]*' | grep -v /assets/
```

Posts do X: acrescente a URL em `x/posts.txt` e rode `node references/x/fetch.mjs --frames` (precisa de ffmpeg no PATH ou em `FFMPEG`).

Não edite os arquivos copiados à mão; uma regra nossa vai em [`GUIDELINES.md`](../GUIDELINES.md).
