# AGENTS.md

Este repositório é um design system para agentes construírem interfaces.
Cada origem fica em `sources/<id>/` com o código exatamente como foi baixado; `catalog.json` indexa todos os componentes; `gallery/` renderiza cada um.
Você vai receber uma de duas tarefas: portar um componente para outro sistema, ou adicionar uma fonte nova aqui.

## Base e overrides

- **O Geist (Vercel) é a base.** Tema (cores, tipografia, materiais, grid) e a forma de cada componente seguem a documentação em `references/vercel/geist/`.
- **O que o usuário envia vira o padrão daquele componente.** Um tooltip enviado substitui o tooltip do Geist na forma, no efeito, na animação e no layout.
  Cor, tipografia e demais tokens continuam vindo do tema da base, a menos que o usuário troque o tema.
- `mebius-charts` e `loading-dev` são overrides: os charts e os spinners deles substituem os do Geist.
- A implementação da base ainda não existe neste repo: os componentes do Geist (`@vercel/geistcn`) não são públicos, então a base é reconstruída a partir das páginas em `references/vercel/geist/`.

## Referências

Antes de construir, portar ou revisar qualquer componente, consulte [`references/README.md`](references/README.md).
Ele diz qual referência ler para cada tarefa (Geist, Web Interface Guidelines, skills de motion, layout, cor, tipografia, acessibilidade e anti-"AI slop") e a ordem de autoridade quando elas discordam.

## Mapa

- `catalog.json` — gerado por `npm run catalog`, nunca editado à mão. Um item por componente:
  - `id` (`<fonte>/<nome>`), `title`, `kind`, `exportName`, `propsType`.
  - `entry` — o arquivo do componente.
  - `files` — todo módulo local que a entrada importa, direta ou indiretamente. `importPath` é o especificador usado no import (`@/lib/utils`), que define o destino no sistema alvo; `null` significa import relativo, que vai ao lado de quem importa.
  - `packages` — pacotes npm que o fechamento importa.
  - `styles` — CSS que a fonte exige (tokens e utilities).
- `sources/<id>/source.json` — origem, licença, stack, alias de import e de onde vêm os itens.
- `sources/<id>/SOURCE.md` — regras específicas da fonte. Leia antes de portar um item dela.
- `sources/<id>/tsconfig.json` — gerado; mapeia o alias da fonte para o typecheck.
- `scripts/source-graph.ts` — lê as fontes, resolve aliases e monta o catálogo. A galeria e o typecheck usam o mesmo módulo.
- `gallery/` — Vite + React 19 + Tailwind v4. Rota de um item: `#/item/<id>`.
- `GUIDELINES.md` — collected design rules with their sources. When porting a component one of them covers (command palette, loading state, tooltip, autofocus, form, navigation, AI chat, table, chart, diagram, email, error message, dialog, verification, log or JSON viewer, CLI, notification feed, motion), apply it and cite it in the report.

## Portar um componente

Entrada: um `id` do catálogo e o sistema de destino (o diretório onde você está rodando).

1. **Leia o item.** Ache o `id` em `catalog.json`. Leia o `entry` inteiro, o `source.json` e o `SOURCE.md` da fonte.
2. **Reconheça o destino.** No `package.json` e na configuração do sistema alvo, anote:
   - versão do React;
   - versão do Tailwind e onde fica o CSS global;
   - alias de import (`tsconfig.json` `paths`, `components.json`);
   - onde ficam os componentes;
   - se já existe algum arquivo de `files` (por exemplo `cn` em `lib/utils`, ou um `chart-card` de um port anterior).
3. **Confira a compatibilidade** com `stack` do `source.json`. Se o destino não roda essa stack, pare e reporte ao usuário a diferença e as opções antes de escrever código. Exemplos: Vue, Tailwind v3, React abaixo de 19.
   Adaptar significa reescrever, e o código deixa de ser o original.
4. **Copie os arquivos.**
   - Entrada: para a pasta de componentes do destino.
   - Cada item de `files`: para o caminho do seu `importPath`, trocando o prefixo do alias da fonte (`@/`) pela raiz do alias do destino.
   - Se o alias do destino for outro (`~/`, `src/`), mude só o prefixo dos imports.
   - Se o arquivo já existe no destino: idêntico, mantenha; equivalente (o mesmo `cn`), reuse o do destino; diferente, não sobrescreva e reporte.
5. **Aplique os estilos.** Importe ou cole cada arquivo de `styles` no CSS global do destino, mantendo os seletores de escopo. As regras de escopo de cada fonte estão no `SOURCE.md` dela.
6. **Instale os `packages`** que faltam no destino, nas versões compatíveis com `stack`.
7. **Ligue os dados reais.** Passe os dados pelas props tipadas (`propsType`). Não edite a lógica do componente; os dados de exemplo continuam como padrão.
8. **Verifique.**
   - Rode typecheck e build do destino.
   - Abra a página no navegador e compare com o mesmo item na galeria daqui (`npm run dev`, depois `#/item/<id>`).
9. **Reporte** os arquivos criados, os reaproveitados, os pacotes instalados e qualquer desvio do código original, com o motivo.

## Adicionar uma fonte

1. Escolha um `id` em kebab-case (`<origem>-<conjunto>`, por exemplo `mebius-charts`). Crie `sources/<id>/`.
2. **Leia a licença da origem.** Registre em `source.json` a URL e um resumo do que ela permite. Se ela proíbe o uso que o usuário quer, pare e avise.
3. **Baixe o código sem modificar.**
   - Componentes ficam em `sources/<id>/code/`.
   - Módulos importados por alias ficam em `alias.sharedDir`, e cada um precisa de um nome de arquivo único ali: o alias é resolvido pelo nome do arquivo.
   - Se o download for automatizável, deixe o script em `sources/<id>/fetch.mjs`.
   - Grave `SHA256SUMS.txt` dos arquivos baixados.
4. **Liste os itens** num JSON em `sources/<id>/`: um array com `name`, `title` e `exportName` por item, mais os campos que o template `items.entry` usa.
5. **Escreva `source.json`** no formato de [`sources/mebius-charts/source.json`](sources/mebius-charts/source.json). O formato é validado por `parseManifest` em `scripts/source-graph.ts`.
6. **Escreva `SOURCE.md`** com o que um agente precisa saber para portar dessa fonte: escopo dos tokens, fontes tipográficas, classes que vêm do CSS.
7. **Ligue os estilos na galeria:** um `@import` por arquivo de `styles` em `gallery/src/styles.css`. Antes, confira se os nomes de token (`@theme`, `--*`) colidem com os de outra fonte; se colidirem, reporte ao usuário.
8. Rode `npm run catalog` e depois `npm run check`. Abra a galeria e veja cada item novo renderizar.

A galeria renderiza componentes React em `.tsx` sob `sources/*/code/`. Uma fonte em outra tecnologia (Vue, CSS puro, web components) precisa de suporte novo na galeria: pergunte ao usuário antes.

## Regras

- Os arquivos em `references/` são cópias da origem: mudam só por um novo download, seguindo "Atualizar" em `references/README.md`.
- O código em `sources/*/code/` é a fonte exata da origem. Nada de reescrever lógica ou "melhorar" esse código aqui. Ele só muda quando a origem é baixada de novo.
- `catalog.json` e `sources/*/tsconfig.json` mudam só por `npm run catalog`. O CI roda `npm run check`, que falha se estiverem desatualizados.
- Este repositório é privado por exigência de licença. Não publique arquivos de `sources/` em lugar público (gist, issue, repo aberto).
- Antes de terminar qualquer mudança aqui, rode `npm run check`.
