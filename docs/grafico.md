# Gráfico: uniforme, chuteira, gramado, rede, torcida e modelos

Feito e conferido em 24/12/2026, no jogo em desenvolvimento e na cópia estável. Medidas deste PC: RX 9070 XT, Ryzen 9800X3D, 1920×1080, qualidade alta.

## 1. Antes e depois

| Antes | Depois |
|---|---|
| ![Uniforme antes](grafico/antes-uniforme-perto.jpg) ![Chuteira antes](grafico/antes-chuteira.jpg) | ![Uniforme e chuteira depois](grafico/depois-uniforme-chuteira.jpg) |
| ![Rede antes](grafico/antes-rede.jpg) | ![Rede depois](grafico/depois-rede.jpg) |
| ![Gramado antes](grafico/antes-gramado.jpg) | ![Gramado depois](grafico/depois-gramado.jpg) |

| Você apontou | Era | Ficou |
|---|---|---|
| Cortes cilíndricos na roupa | Camisa, manga e calção eram tubos que acabavam num anel reto | Peças com caimento: barra curva, gola e punho com espessura, calção inteiriço com gancho |
| Roupa sem peso | Um osso com mola, que girava no máximo 4,6 graus | Tecido calculado na placa de vídeo: 3.300 pontos por jogador, com peso, vento, atrito e dobras que nascem do movimento |
| Roupa atravessa o corpo | Só as coxas empurravam o pano, na hora de desenhar | O pano bate em tronco, coxas, calção e gramado |
| Chuteira parece parte do pé | Tubo de 12 lados sobre uma placa | Chuteira separada, com cano, língua, cadarço, sola e travas, que dobra na ponta |
| Grama sem realismo | Imagem com 6 cm por ponto | Fio visível, faixas pelo sentido do corte, linhas nítidas e volume quando a câmera chega perto |
| Grama sem dano | 64 riscos que sumiam em 15 segundos | Marcas que ficam até o apito final; a repetição mostra o campo da hora do lance |
| Rede afunda inteira | Placas de 20 cm com quadradinhos pintados | Malha hexagonal de 12 cm em que cada nó é calculado |
| Rede não afunda com a bola | A bola parava no ar, até 1 m antes da rede | A bola encosta, afunda junto, escorrega e cai |

Entraram também, além do pedido inicial: torcida, bancos, técnicos, câmeras de TV e luva do goleiro no estádio; vestiário, taça e entrevista na carreira ([foto](grafico/depois-menus.jpg)); rosto legível contra a luz.

## 2. O que foi medido

O chute de dentro da área:

| Velocidade | A rede afunda | Vão entre bola e rede | Nós a mais de 1,5 m da batida, nos primeiros 60 ms |
|---|---|---|---|
| 8 m/s (antes nem chegava à rede) | 0,35 m | 1 mm | 4 mm |
| 14 m/s | 0,49 m | 1 mm | 10 mm |
| 20 m/s | 0,65 m | 1 mm | 19 mm |
| 28 m/s | 0,80 m | 1 mm | 12 mm |

| Meta do plano | Resultado |
|---|---|
| Rede: a mesma semente dá a mesma partida | Sim, com e sem o cálculo da rede |
| Gramado: a repetição mostra o campo da hora do lance | Sim. Depois dela o campo volta idêntico, sem marca repetida |
| Uniforme: nada atravessa o pano | **Quase.** Em 98% de 1.200 vistas sorteadas numa partida não há furo maior que 4 × 4 mm. Em carrinho, queda, salto, mergulho e joelhos no chão, no máximo 32 mm². O pior caso abre o calção por dois quadros, quando as duas coxas se cruzam numa corrida de lado |
| Uniforme: parado, não treme | Média de 0,02 mm por quadro. Poucos pontos isolados, de 3.300, passam de 2 mm |
| Uniforme: assenta em até 0,6 s depois da parada | Média de 0,4 s; os últimos pontos levam 1,2 s |
| Chuteira: sola até 3 mm abaixo do chão | No máximo 1 mm, em 48.800 medidas |
| Meião: pelo menos 2 cm dentro do cano, sem cruzar | 4,3 cm no mínimo. Cruza em 1 de 9.800 medidas, por 0,7 mm |
| Pintura da chuteira: até 1 mm por ponto | 0,3 mm nos lados, 0,4 na sola |

Partidas inteiras de IA contra IA: três no jogo em desenvolvimento (24.438, 26.000 e 27.582 quadros, a última de noite) e uma na cópia estável (24.363). Nenhum erro e nenhum ponto inválido no desenho.

## 3. Como funciona

Tudo fica em `src/render/`. O começo de cada arquivo explica o que ele faz.

### Uniforme (`anim/body/`)

- `camisa.js`, `calcao.js` e `braco.js` desenham as peças; `pano.js` e `panoglsl.js` calculam o tecido na placa. A malha detalhada continua presa ao esqueleto e soma quanto cada ponto do pano se afastou dela.
- `sombreador.js` cuida de prega fina, suor e sujeira. A sujeira entra só no lado do corpo que tocou o chão (`st.lama`).
- **Nível baixo não tem tecido calculado.** A roupa segue o corpo, com a forma nova. O plano previa tecido só para os seis jogadores mais perto; em placa fraca o ganho não pagava o custo.

### Chuteira e luva (`anim/body/calcado.js`, `calcado/`, `luva.js`)

- Seis modelos, três níveis de detalhe, uma malha para todos os pés de longe. A cor vem por jogador, então personagem salvo não muda.
- A luva detalhada só aparece de perto. De longe, ou se o arquivo faltar, vale a simples.

### Gramado (`env/turf.js`, `env/dano.js`, `env/grama/`)

- `turf.js` percebe o lance, `dano.js` guarda a marca num mapa do campo inteiro e `grama/` desenha chão, volume e pedaços que voam. Desenhar custa o mesmo com nenhuma marca ou com 1.500.
- Grama amassada levanta aos poucos; terra rasgada não volta. O desgaste acompanha a duração escolhida: a partida curta acaba com o campo tão marcado quanto a longa.
- Só arranca tufo a bola que sai de menos de 0,3 m do chão. Voleio não rasga o gramado.

### Rede (`env/nets.js`, `env/rede/`, `env/cloth.js`)

- Da linha do gol em diante, quem leva a bola **desenhada** é o cálculo da rede. A simulação e o placar não mudam.

### Torcida, estádio e beira do campo (`env/torcida/`, `env/stadium.js`, `env/beira.js`)

- 12.909 torcedores. As pessoas dos modelos são fotografadas uma vez, ao carregar, em 13 poses e 5 ângulos; cada torcedor é uma dessas figuras com cor e luz próprias.
- `crowd.event(e)` recebe os lances da partida: a torcida se levanta e os técnicos orientam, aplaudem, comemoram e põem a mão na cabeça.
- Câmera dentro da arquibancada (repetição atrás do gol): quem está colado na lente some.

### Modelos (`modelos/`, `assets/modelos/`)

- O modelo cinza vira arquivo do jogo na oficina (`tools/modelos/`). O que gerar e como: [modelos-ia.md](modelos-ia.md).
- `modelo('nome')` devolve `null` se o arquivo faltar, e quem chamou segue sem ele. A cópia estável lê os mesmos arquivos da raiz.

### Luz e tela (`stage.js`, `env/post.js`, `env/ritmo.js`)

- A cadeia final é própria: a pronta do three desenhava a tela quatro vezes e gastava o dobro.
- `ritmo.js` encolhe só a cena do campo quando a placa passa de 13,5 ms, em até três degraus, e volta quando sobra folga. Placar e menus não mudam. Só depois disso a qualidade cai de nível.

## 4. Custo

| Qualidade alta, 1080p | Antes | Agora | Teto do plano |
|---|---|---|---|
| Placa de vídeo, câmera de TV | 0,84 ms | 1,1 a 1,5 ms | 1,6 ms |
| Placa de vídeo, câmera do jogador | — | 1,9 ms | 3,0 ms |
| Placa de vídeo, câmera rente à grama | 0,92 ms | 1,7 a 2,2 ms | 3,0 ms |
| Processador, os 22 bonecos | 0,8 ms | 0,6 a 1,0 ms | 2,4 ms |
| Processador, enviar o desenho | 0,5 a 0,7 ms | 0,6 ms | 1,0 ms |
| Rede balançando (parada custa zero) | 0,24 a 0,32 ms | 0,5 a 0,6 ms, com pico de 1,1 | 1,0 ms |

Um quadro a 60 por segundo tem 16,7 ms; a 144, tem 6,9 ms.

| Nível | Grama | Mapa de dano | Tecido | Rede | Placa em 1080p (TV, jogador, rente) |
|---|---|---|---|---|---|
| Baixo | Chão novo, sem volume | 1024 | Não | Malha de 15 cm | 0,57 · 0,47 · 0,62 ms |
| Médio | 8 camadas de perto | 2048 | 60 vezes por segundo | Malha de 12 cm | 0,82 · 1,30 · 1,43 ms |
| Alto | 12 camadas de perto | 4096 | 120 vezes por segundo | Malha de 12 cm | 1,14 · 1,88 · 1,72 ms |

O plano prometia que o nível baixo não custaria mais que o antigo, e isso não se cumpriu: são 0,29 a 0,33 ms contra 0,23 a 0,24 em 1024×768. Aceito, porque a diferença é de um décimo de milissegundo e o visual mudou por inteiro.

### Sem travar

- Malha de perto, rosto e grade do tecido são montados na folga dos quadros, em fatias de 2 ms. Quem já está diante da câmera ganha fatia de 9 ms, e a ponta da fila da entrada em campo fica pronta antes do primeiro quadro (`nearNow`).
- **Substituição**: 8 a 12 ms, contra 66 a 103 antes. Os reservas são preparados com a bola rolando (`benchBodies`).
- **Partida nova**: o corpo antigo devolve a memória da placa (`retireBody`). Antes ficavam 23 malhas e 24 texturas a mais por partida.
- Os sombreadores de perto são compilados nos primeiros quadros, não no meio do jogo.

## 5. Como repetir a conferência

Com o servidor ligado:

```
http://localhost:5173/tools/grafico.html?tema=rede&cena=direto
```

| Tema | Cenas |
|---|---|
| `rede` | `direto`, `perto`, `lado`, `area20`, `area14`, `fraco`, `angulo`, `frente`, `tv`, `fora`, `corpo`, `medidas`, `caos`, `repeticao`, `igual`, `parada` |
| `grama` | `geral`, `perto`, `dano`, `volume`, `repeticao`, `fim` |
| `roupa` | `pique`, `passada`, `parado`, `extremos`, `noar` (bicicleta, tesoura, peixinho e voleio), `furos` (quanto o corpo aparece por cima do pano numa partida), `medidas` (peso, assentar e tremor), `tv` |
| `chuteira` | `parada`, `apoio`, `impulso` |

- Sem `so=novo`, a página abre também a cópia estável e mostra as duas lado a lado.
- Os números de cada cena saem embaixo das fotos. Sola e meião se medem pelo console, com `encaixe` e `meiao` de `tools/grafico/chuteira.js`.
- A bancada aproxima o corte da câmera para 5 cm. Ao rodar uma partida nela, volte para o do jogo (`camera.near = 1`), senão o gramado pisca.

## 6. Limites

- O visual é estilizado e próprio. Roupa, chuteira, grama e rede convencem de perto; foto-realismo, não.
- O rosto dos jogadores continua gerado por código. O próximo salto vem dos rostos modelados (`rosto-01` em [modelos-ia.md](modelos-ia.md)).
- A torcida sai de três pessoas de base, com cores variadas. Mais modelos dão mais variedade.
- Correndo rápido de lado, as coxas ainda se encostam ou se atravessam por um instante em 9% dos quadros (eram 13%). É da passada (`anim/locomotion.js`, `passos.js`), não do pano, e é o que abre o calção no pior caso medido.
- Não medido: uma hora seguida de jogo na tela e placa de vídeo fraca.
