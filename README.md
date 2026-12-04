# Design System

Um design system para agentes construírem interfaces: o Geist da Vercel como base, e os componentes que eu encontro pela internet substituindo os dele, com o código original intacto.
Aqui eu vejo todos rodando e peço a um agente que leve qualquer um deles para os meus sistemas.
As referências que os agentes consultam (Geist, guidelines, skills de design) ficam em [`references/`](references/README.md).

## Ver os componentes

```sh
npm install
npm run dev
```

A galeria abre em `http://localhost:5173` e mostra cada componente ao vivo, com os dados de exemplo da fonte.
Na tela de um componente dá para mudar a largura e o fundo do preview, repetir a animação e ler as props, o código e os arquivos de que ele depende.

## Levar um componente para um sistema

1. Abra o componente na galeria e clique em **Copiar prompt de port**.
2. Cole o texto num agente aberto no sistema de destino e complete a última linha com a tela e os dados reais.

O prompt aponta para o `catalog.json` e para a seção "Portar um componente" do [AGENTS.md](AGENTS.md), que o agente segue.
Sem a galeria, diga ao agente: "Porte `<id>` do design system em `<caminho deste repo>` seguindo o AGENTS.md dele".

## Adicionar uma fonte nova

Peça a um agente aberto neste repositório: "Adicione `<url>` como fonte nova seguindo o AGENTS.md".
O passo a passo está em "Adicionar uma fonte" no [AGENTS.md](AGENTS.md).

## Fontes

| Fonte | Itens | Licença |
| --- | --- | --- |
| [`mebius-charts`](sources/mebius-charts/SOURCE.md) | 62 chart cards (React 19, Tailwind v4, anime.js) | Uso em projetos próprios e de clientes; sem redistribuição |
| [`loading-dev`](sources/loading-dev/SOURCE.md) | 36 spinners (React 19, SVG + CSS próprio) | MIT |

O código de cada fonte segue a licença dela.
A do mebius proíbe publicar os arquivos, por isso **este repositório precisa continuar privado**.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Galeria em modo de desenvolvimento |
| `npm run catalog` | Regenera `catalog.json` e o `tsconfig.json` de cada fonte |
| `npm run check` | Catálogo atualizado, typecheck de tudo e build da galeria (o mesmo que o CI roda) |
