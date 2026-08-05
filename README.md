# Johto Map

SPA estilo Google Maps sobre o mapa de Johto de **Pokémon HeartGold / SoulSilver**
(arte de [Brittlebear](https://www.deviantart.com/brittlebear)).

A imagem original tem **10559 × 6239 px**. Ela foi fatiada numa pirâmide de tiles
de 7 níveis, então dá para navegar da região inteira até **1:1**, com cada placa,
lista de Pokémon e ícone de versão da arte original intactos — nada é recortado,
redimensionado destrutivamente nem redesenhado.

## Rodando

```bash
npm install
npm start          # http://localhost:8123
```

Os tiles já estão versionados em `public/tiles/`. Para regerá-los a partir do PNG:

```bash
npm run tiles
```

## O que dá para fazer

- **Buscar** por cidade, rota, caverna, líder de ginásio, insígnia ou **Pokémon
  selvagem** — "Heracross" leva direto para a Route 33.
- **Filtrar** por Cidades (10) / Rotas (20) / Locais (20).
- **Detalhe** de cada ponto: ginásio, conexões clicáveis entre rotas e cidades,
  e a lista de Pokémon selvagens.
- **Link direto** para qualquer ponto (`/#ice-path`), via botão "Copiar link".
- Atalhos: `/` busca · `H` ver tudo · `L` liga/desliga marcadores · `F` tela cheia
  · `Esc` volta.

Os marcadores têm nível de detalhe por zoom: de longe só as cidades ganham
rótulo; de perto o texto some e o ponto sobe, porque aí as placas do próprio mapa
já estão legíveis e nada deve cobri-las. `L` esconde os marcadores por completo.

## Estrutura

```
public/
  index.html  css/style.css  js/app.js
  data/pois.json      50 pontos, coordenadas em pixels da imagem original
  tiles/{z}/{x}/{y}.webp   pirâmide 7 níveis (z0 = 165×97 … z6 = 1:1), 27 MB
server.mjs            servidor estático (os tiles precisam de HTTP)
tools/
  build-tiles.mjs     gera a pirâmide com sharp
  find-labels.mjs     varre a imagem e lista todas as placas de rótulo
  crop.mjs            recorta um pedaço da imagem para conferência
```

### Sobre a completude dos dados

`tools/find-labels.mjs` faz flood fill nas cores das placas (azul = cidade,
dourado = rota, vermelho = local) e devolve a caixa de cada uma. Foi assim que os
50 pontos de `pois.json` foram conferidos um a um contra a arte: **10 cidades,
Routes 29 a 48 (as 20) e 20 locais**. Rode `npm run labels` para reconferir.

As listas de Pokémon em `pois.json` reproduzem as placas do mapa. O **método de
captura** (grama, surf, vara, headbutt) e a **exclusividade HeartGold/SoulSilver**
continuam apenas nos ícones da arte — visíveis no zoom máximo, que é justamente
por isso que o mapa vai até 1:1.

Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. Projeto sem fins lucrativos.
