import type { CatalogItem, CatalogSource } from "./catalog"

type RepoLocation = { path: string; remote: string | null }

/** The message you paste into an agent running inside the target system. */
export function buildPortPrompt(item: CatalogItem, source: CatalogSource, repo: RepoLocation): string {
  const location = [`- Local: ${repo.path}`, repo.remote ? `- GitHub: ${repo.remote} (privado)` : null].filter(Boolean)
  const files = item.files.map((file) => `  - ${file.importPath ?? "(import relativo, mantenha ao lado de quem importa)"} ← ${file.path}`)
  return [
    `Porte o componente "${item.title}" (\`${item.id}\`) do meu design system para este projeto.`,
    "",
    "Design system:",
    ...location,
    "",
    `Siga a seção "Portar um componente" do AGENTS.md desse repositório. A entrada \`${item.id}\` do catalog.json lista tudo que o componente precisa.`,
    "",
    "Resumo da entrada:",
    `- Componente: \`${item.exportName}\` em ${item.entry}${item.propsType ? ` (props: \`${item.propsType}\`)` : ""}`,
    `- Arquivos compartilhados (destino = caminho do import):`,
    ...files,
    `- Pacotes npm: ${item.packages.join(", ")}`,
    `- Estilos: ${item.styles.join(", ")}`,
    `- Stack de origem: ${source.stack.join(", ")}`,
    `- Licença: ${source.license.summary}`,
    "",
    "Onde usar e com quais dados: <descreva a tela e a fonte dos dados reais>",
  ].join("\n")
}
