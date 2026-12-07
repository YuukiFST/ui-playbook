# Design para agentes

Agentes fazem interfaces genéricas quando ninguém diz o que é bom.
Este repositório guarda tudo que eu junto sobre design, UI e UX, organizado para um agente pegar um app pronto e melhorar o visual dele.

**Agente: comece pelo [`AGENTS.md`](AGENTS.md).** Para aprimorar um app inteiro, siga [`workflows/improve-app.md`](workflows/improve-app.md).

## Usar no meu app

Abra um agente na pasta do app e cole:

```text
Aprimore o visual desta aplicação seguindo https://github.com/YuukiFST/design-system
O repositório é privado: clone com `gh repo clone YuukiFST/design-system` numa pasta temporária, fora do app, e siga o workflows/improve-app.md do começo ao fim.
```

O roteiro cobre AI slop, layout, cores, tipografia, textos, estados, mobile, acessibilidade e transições, e termina com o antes e depois.

## O que tem aqui

- [`guidelines/`](guidelines/): as regras, um arquivo por tópico. [`user-preferences.md`](guidelines/user-preferences.md) tem as minhas correções.
- [`references/`](references/README.md): os originais (posts, skills, textos da Vercel) e a origem de cada um.

## Skills sempre atuais

Todo dia o GitHub compara as skills com os repositórios dos autores.
Mudança de texto entra sozinha na `main`; código ou algo que quebre um link espera revisão numa branch.
Nos dois casos chega uma issue para mim com o que mudou.

## Adicionar algo

Abra um agente aqui, mande o link, a imagem ou a correção e peça: "Registre isto".

`npm run check` confere os links e se todo post e texto salvo tem um caminho até ele. Não há dependências para instalar.

O repositório precisa continuar privado: o histórico do git tem os charts do mebius, cuja licença proíbe publicar, e `references/` tem cópias de terceiros.
