# Aprimorar o visual de um app

Roteiro para quando o pedido é "melhore o visual da minha aplicação seguindo este repositório".
A ordem vem do método da Vercel em [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
Siga do começo ao fim sem pedir confirmação a cada passo.
Pergunte antes de trocar a identidade da marca, remover uma função, mudar a navegação principal ou instalar uma dependência.

## 1. Conhecer o app

- Leia as instruções do app (`AGENTS.md`, `CLAUDE.md`, `DESIGN.md`), os tokens, o tema e os componentes compartilhados.
- Rode o app com dados realistas e anote o resultado atual de build, lint e testes.
- Separe o que é **decisão** (marca, design system documentado, padrão repetido de propósito) do que é **padrão de fábrica** (tema do framework sem ajuste, cores e raios soltos no código).
  A decisão fica. O padrão de fábrica é o que você veio melhorar.

Pronto quando você sabe dizer para quem é o app, qual é a tarefa principal e quais decisões visuais ficam.

## 2. Fotografar tudo

Liste todas as rotas, modais e drawers.
Tire um print de cada um em 1440px e 390px de largura, em cada tema que o app tem, com os estados que ele alcança: cheio, vazio, carregando e erro.

Pronto quando toda rota tem print ou um motivo escrito para não ter.

## 3. Dizer o que cada tela precisa resolver

Uma linha por tela: quem usa, o que decide ou faz ali, e qual elemento deve dominar.
Uma tela cujo elemento dominante não é esse já tem o primeiro achado.

## 4. Passar por cada dimensão

Leia [user-preferences](../guidelines/user-preferences.md) e depois faça uma passada por linha, sobre todos os prints e o código.
Neste roteiro as duas colunas são leitura obrigatória; dos outros arquivos da skill, leia os que o `SKILL.md` indicar para o que você achou.

| Dimensão | Regras | Skill |
| --- | --- | --- |
| AI slop | [ai-slop](../guidelines/ai-slop.md) | [no-ai-design-slop](../references/skills/mengto/no-ai-design-slop/SKILL.md) e o [ARTICLE](../references/skills/mengto/no-ai-design-slop/ARTICLE.md) |
| Layout e hierarquia | [layout-and-hierarchy](../guidelines/layout-and-hierarchy.md) | [better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md) |
| Cores | [surfaces-color-icons](../guidelines/surfaces-color-icons.md) | [better-colors](../references/skills/jakubkrehel/better-colors/SKILL.md) |
| Superfícies e ícones | [surfaces-color-icons](../guidelines/surfaces-color-icons.md) | [better-ui](../references/skills/jakubkrehel/better-ui/SKILL.md) |
| Tipografia | [typography-and-truncation](../guidelines/typography-and-truncation.md) | [better-typography](../references/skills/jakubkrehel/better-typography/SKILL.md) |
| Textos | [errors-and-safety](../guidelines/errors-and-safety.md) | [better-writing](../references/skills/jakubkrehel/better-writing/SKILL.md) |
| Estados e carregamento | [loading-and-speed](../guidelines/loading-and-speed.md), [states-and-review](../guidelines/states-and-review.md) | [fix-layout-shift](../references/skills/emilkowalski/fix-layout-shift/SKILL.md), [break-ui](../references/skills/emilkowalski/break-ui/SKILL.md) |
| Mobile | [mobile](../guidelines/mobile.md) | [mobile-native](../references/skills/emilkowalski/mobile-native/SKILL.md) |
| Acessibilidade | [accessibility](../guidelines/accessibility.md) | [better-accessibility](../references/skills/jakubkrehel/better-accessibility/SKILL.md) |
| Transições | [motion](../guidelines/motion.md) | [better-motion](../references/skills/jakubkrehel/better-motion/SKILL.md), [remove-animations](../references/skills/emilkowalski/remove-animations/SKILL.md) |

Leia também o tópico de cada tipo de tela que o app tem (tabela, dashboard, formulário, modal, chat), pela tabela do [AGENTS.md](../AGENTS.md).

Anote cada achado com a tela, o que se vê, a regra e a menor correção.

Pronto quando toda tela passou por todas as dimensões, inclusive as que ficaram sem achado.

## 5. Corrigir da base para a ponta

1. **Tokens:** cores, escala de texto, espaçamento, raios e sombras. Um ajuste aqui melhora todas as telas.
2. **Componentes compartilhados:** botão, campo, tabela, card, modal, badge.
3. **Telas:** a da tarefa principal primeiro. Aqui entra mudança de layout, não só de acabamento.
4. **Mobile e estados** de cada tela.
5. **Transições,** por último, quando a tela já está certa parada.

Escreva com os componentes e a biblioteca que o app já usa, e preserve dados, regras de negócio e comportamento.
Depois de cada etapa, rode o app, tire o print de novo e compare com o anterior.

## 6. Provar

- Os mesmos prints do passo 2, lado a lado com os antigos.
- Nenhuma rolagem lateral em 360 e 390px.
- Contraste medido em texto e controles, em cada tema.
- A tarefa principal feita só com o teclado, com o foco sempre visível.
- `prefers-reduced-motion` respeitado.
- Textos longos, listas vazias e listas enormes sem quebrar.
- Build, lint e testes iguais ou melhores que no passo 1.

Um item que falha volta para o passo 5.

## 7. Entregar

Mostre o antes e depois das telas principais, o que mudou em cada dimensão com a regra usada, e o que ficou sem verificar (por exemplo, o que só um celular real mostra).
Registre os tokens e as decisões no `DESIGN.md` do app, para o próximo agente não desfazer.
