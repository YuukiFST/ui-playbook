# Design para agentes

Agentes fazem interfaces genéricas quando ninguém diz o que é bom.
Este repositório guarda tudo que eu junto sobre design, UI e UX, organizado para um agente achar a regra certa em dois passos.

- [`AGENTS.md`](AGENTS.md): a entrada. Diz ao agente o que ler para cada tipo de tela.
- [`guidelines/`](guidelines/): as regras, um arquivo por tópico. [`user-preferences.md`](guidelines/user-preferences.md) tem as minhas correções.
- [`references/`](references/README.md): os originais (posts, skills, Geist, dashboards, código) e a origem de cada um.

## Usar em um projeto

Diga ao agente: "Siga o `AGENTS.md` de `<caminho deste repo>` para fazer esta tela".

## Adicionar algo

Abra um agente aqui, mande o link, a imagem ou a correção e peça: "Registre isto".
O passo a passo está em "Registrar algo novo" no [AGENTS.md](AGENTS.md).

`npm run check` confere se todo material salvo tem um caminho até ele. Não há dependências para instalar.

O repositório precisa continuar privado: o histórico do git tem os charts do mebius, cuja licença proíbe publicar, e `references/` tem cópias de terceiros.
A galeria e o catálogo de componentes de antes da mudança estão no histórico do git, no commit `86e3518`.
