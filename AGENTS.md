# AGENTS.md

Este repositório ensina agentes a fazer boa UI e UX: regras destiladas em `guidelines/` e o material de onde elas vieram em `references/`.
Ele não é um design system: componentes, tokens e tema vêm do projeto em que você está trabalhando.

## Usar em um projeto

1. Leia [`guidelines/user-preferences.md`](guidelines/user-preferences.md): são as correções do dono do repositório e valem para toda tela.
2. Na tabela abaixo, leia inteiro cada tópico que a sua tela toca (uma lista com filtros e modal de exclusão são três).
3. Abra um item de "Go deeper" do tópico só quando precisar do valor exato, do código ou da anatomia de um componente.
4. Escreva a solução com os componentes e tokens do projeto.
5. Confira a tela renderizada contra cada regra dos tópicos lidos e diga no relatório quais você aplicou.

Uma regra cita o post de origem como `x.com/<autor>/status/<id>`; a cópia está em `references/x/<autor>/<id>.md`.
A lição costuma estar na imagem do post, então abra a imagem em `media/`.

### Tópicos

| A tela ou tarefa tem | Leia |
| --- | --- |
| Espaçamento, alinhamento, agrupamento, hierarquia, "cara de IA" | [layout-and-hierarchy](guidelines/layout-and-hierarchy.md) |
| Cor, contraste, raio, sombra, ícone, logo, botão | [surfaces-color-icons](guidelines/surfaces-color-icons.md) |
| Fonte, texto longo, truncamento, texto de interface | [typography-and-truncation](guidelines/typography-and-truncation.md) |
| Animação, transição, gesto, som | [motion](guidelines/motion.md) |
| Carregamento, skeleton, spinner, preload, rede lenta | [loading-and-speed](guidelines/loading-and-speed.md) |
| Modal, tooltip, menu, command palette, toast, drawer | [overlays-and-menus](guidelines/overlays-and-menus.md) |
| Formulário, campo, seleção, autofocus, calculadora | [forms](guidelines/forms.md) |
| Abas, breadcrumb, link, scroll, estado na URL, accordion, atalhos | [navigation](guidelines/navigation.md) |
| Teclado, foco, leitor de tela, área de clique | [accessibility](guidelines/accessibility.md) |
| Tabela, lista, filtro, feed de notificações, estado vazio | [tables-and-lists](guidelines/tables-and-lists.md) |
| Dashboard, KPI, gráfico, diagrama | [charts-and-dashboards](guidelines/charts-and-dashboards.md) |
| Mensagem de erro, exclusão, ação arriscada ou em massa | [errors-and-safety](guidelines/errors-and-safety.md) |
| 2FA, código de verificação, pedido de acesso | [auth-and-access](guidelines/auth-and-access.md) |
| Chat com IA, status e aprovação de agente | [ai-interfaces](guidelines/ai-interfaces.md) |
| Email transacional | [email](guidelines/email.md) |
| Log, JSON, trace, copiar dados | [logs-and-data](guidelines/logs-and-data.md) |
| CLI, saída lida por agente, página 404 | [cli-and-agents](guidelines/cli-and-agents.md) |
| Revisar uma tela ou PR, cobrir todos os estados, dados extremos | [states-and-review](guidelines/states-and-review.md) |

### Fluxos prontos

Skills de terceiros que conduzem uma tarefa inteira; siga o `SKILL.md`.

| Tarefa | Skill |
| --- | --- |
| Web app com cara de nativo no celular | [mobile-native](references/skills/emilkowalski/mobile-native/SKILL.md) |
| Animação em React Native ou Expo | [animate-expo](references/skills/emilkowalski/animate-expo/SKILL.md) |
| Código Swift | [write-swift](references/skills/emilkowalski/write-swift/SKILL.md) |
| Construir a partir de Figma ou imagem | [build-design](references/skills/jakubkrehel/build-design/SKILL.md) |
| Entender como um site ou efeito foi feito | [explain-interface](references/skills/jakubkrehel/explain-interface/SKILL.md) |
| Comparar versões de uma ideia nova | [prototype](references/skills/emilkowalski/prototype/SKILL.md) |
| Comparar variantes de um componente existente | [variant](references/skills/jakubkrehel/variant/SKILL.md) |
| Escolher uma biblioteca de UI | [pick-ui-library](references/skills/emilkowalski/pick-ui-library/SKILL.md) |
| Transformar correções de design em regras | [learn-taste](references/skills/emilkowalski/learn-taste/SKILL.md) |
| Melhorar um projeto sem supervisão | [afk](references/skills/jakubkrehel/afk/SKILL.md) |
| Criar skills a partir de sessões passadas | [upskill](references/skills/jakubkrehel/upskill/SKILL.md) |
| Descobrir qual skill do Emil usar | [ask-emil](references/skills/emilkowalski/ask-emil/SKILL.md) |

Sobre gosto e postura: [design-engineer](references/vercel/design-engineer.md), [taste-is-trained](references/skills/craft/articles/craft/taste-is-trained.mdx), [how-to-get-references](references/skills/craft/articles/craft/how-to-get-references.mdx), [novelty-budget](references/skills/craft/articles/craft/novelty-budget.mdx), [timelessness](references/skills/craft/articles/craft/timelessness.mdx).

### Quando duas fontes discordam

Vale a de cima:

1. O pedido do usuário e o design system do projeto.
2. `guidelines/user-preferences.md`.
3. Os outros arquivos de `guidelines/`.
4. [Web Interface Guidelines](references/vercel/web-interface-guidelines/README.md).
5. As skills e os artigos em `references/skills/`.
6. O [Geist](references/vercel/geist/introduction.md), como exemplo de anatomia, variantes e estados. Tema e marca da Vercel ficam lá.

## Registrar algo novo

Tudo que o usuário envia sobre design (link, post, imagem, código, correção de uma tela) fica salvo aqui.

1. **Salve o original** em `references/`:
   - post do X: acrescente a URL em `references/x/posts.txt` e rode `node references/x/fetch.mjs --frames` (precisa de ffmpeg no PATH ou em `FFMPEG`);
   - imagem de dashboard: `references/dashboards/`, com uma linha no README de lá;
   - código de componente: `references/components/<id>/`, com `SOURCE.md`, `source.json` e a licença, no formato de [loading-dev](references/components/loading-dev/SOURCE.md);
   - skill, artigo ou site: pasta própria.
2. **Registre a origem** em [`references/README.md`](references/README.md): o que é, de onde veio, data e licença.
3. **Destile a regra** no tópico certo, em inglês: `- **Regra curta:** o que fazer e por quê ([autor](https://…)).`
   Se a regra já existe, acrescente só a fonte. Se contradiz outra, reescreva as duas numa só que diga quando cada caso vale.
   Uma correção do usuário vai para `user-preferences.md`, com a citação e a data.
   Um post que não vira regra entra em `references/x/not-distilled.txt` com o motivo.
4. **Aponte o caminho:** material para consulta ganha um link em "Go deeper" do tópico; tópico novo ganha uma linha na tabela acima.
5. Rode `npm run map` e depois `npm run check`, que falha se um link quebrar ou se algum material ficar sem rota.

## Regras

- O material copiado em `references/` fica como veio da origem e só muda por um novo download. Nossos são os `README.md` de `references/` e `references/dashboards/`, `SOURCE.md`, `source.json`, os scripts e os `.txt` de `x/`.
- Este repositório é privado por exigência de licença: os arquivos de `references/components/mebius-charts/` não podem ser publicados.
- Telas e dados de clientes ficam fora daqui; registre só a regra aprendida.
