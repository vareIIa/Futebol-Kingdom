# Terra batida: a fase antes do contrato

**Situação em 27 de dezembro de 2026:** a fase está pronta, da criação do personagem ao contrato, e cada cartaz de jogo abre a partida no lugar dela: ginásio, rua ou terrão (partes 1 a 3 da seção 11).

> Dezesseis semanas entre a rua, o ginásio e o terrão. Você escolhe no mural o que jogar, cresce no que joga, junta dinheiro e fama, até um homem de boné parar na beira do campo com um caderno. Três anotações boas e o telefone toca.

Quatro ideias seguram tudo:

1. **Quem joga escolhe.** Nada é obrigatório: a semana tem três turnos, e o mural mostra antes o que cada jogo rende, paga e cansa.
2. **O que você joga é o que você vira.** Quadra faz drible e primeiro toque; terrão faz força, chute e fôlego. A posição escolhida pede uma escola, e o jogador percebe sozinho.
3. **O olheiro tem dia marcado.** Ele não aparece por sorte: o cartaz avisa. Chegar descansado naquele domingo é a decisão da semana.
4. **Ninguém fica preso.** Tudo se resolve sem jogar, as cenas se pulam, e a peneira aberta continua lá, a qualquer hora.

## 1. As duas portas

Na ficha de inscrição, no fim da criação do personagem:

| Começo | Como é |
|---|---|
| **Pela rua** (padrão) | geral 50, R$ 60 e o mural. Termina com o teste no clube do olheiro, com um clube pequeno que ligou antes ou na peneira aberta |
| **Direto na peneira** | geral 58, R$ 500 e a partida de teste |

Quem sai da rua assina com geral 58, em média, e as duas portas dão na mesma carreira: 64 um ano depois e 72 em três.

## 2. A semana

Vai de meados de novembro ao fim de fevereiro: 16 semanas, e a temporada abre em março. Cada semana tem três turnos: **terça, quinta e domingo**, cada jogo na hora do cartaz. Turno vazio é descanso.

O mural é o muro da padaria, com um cartaz por jogo. A folha ao lado mostra a conta do cartaz em foco, os seis números do personagem, o nível, a fama, o caderno do olheiro e para quem ele trabalha.

| Cartaz | Quando | Melhora | Experiência | Paga | Fama | Cansa |
|---|---|---|---|---|---|---|
| **Futsal**, Ginásio do Colégio | terça, quinta | drible, domínio, passe, arranque, visão | 80 | R$ 40, e mais R$ 40 se ganhar | 3 | 16 |
| **Várzea**, Terrão do Poeira | domingo | força, fôlego, chute, cabeceio, desarme, frieza | 110 | R$ 60, e mais R$ 90 se ganhar | 5 | 26 |
| **Copa do Bairro** | domingo, com 40 de fama | o da várzea, mais forte | 170 | R$ 150 por fase, R$ 800 na taça | 9 | 28 |
| **Pelada**, Rua de Cima | qualquer turno | drible, velocidade, arranque, domínio; amizade do Binho | 45 | – | 1 | 8 |
| **Treino** com seu Nonato | qualquer turno | o que você escolher | 50 | – | – | 12 |
| **Bico** de entrega | terça, quinta | nada: é dinheiro | – | R$ 110 | – | 10 |

Cada turno devolve 14 de fôlego; o de descanso devolve 36. Repetir a mesma coisa na semana rende 70%. O que o jogo ensina vai da metade, com nota baixa, a uma vez e meia, com nota alta. Uma pancada (mais comum no terrão) custa 10 de fôlego e nunca uma semana de molho.

Três jeitos de passar a semana: **Jogar a semana** abre um jogo por vez; **Só o resultado** resolve os três e vai ao resumo; **Sugestão** preenche os turnos (treina o que a posição pede e descansa quem está cansado).

## 3. Os jogos

**Várzea e Copa.** Onze contra onze pelo Unidos do Bairro Novo, com a camisa que a mãe costurou, contra oito times inventados. Com menos de 15 de fama, você começa no banco e entra no segundo tempo. A Copa são quatro domingos, do adversário mais fraco ao mais forte: o Canela de Ferro espera na final. Empate vai aos pênaltis; perdeu, está fora desta edição.

**Futsal.** Cinco contra cinco no ginásio, sem banco. **Pelada.** Três contra três na rua, sem goleiro: só vale gol chutado de perto, e acaba em cinco. Nos dois não há empate, porque o próximo gol decide, e o gol de **bola quente** vale dois: drible, roubada e tabela enchem a barra do placar, e quem joga acende a bola no botão que a tela de antes do jogo mostra.

O tempo segue a duração escolhida na carreira, de três a seis minutos (`regraCurta`). Na folha do resultado são os quarenta minutos do futsal e os vinte e quatro da pelada.

A conta dos jogos curtos é `src/career/quadra.js`: a regra da quadra, os pesos da nota dela (`RATING`, em `config.js`) e o volume medido em partidas jogadas. Serve para **Só o resultado** e para terminar o jogo de quem saiu no meio. O pedido da partida leva `campo` (`'onze@terrao'`, `'futsal@ginasio'`, `'golzinho@rua'`: um modo num lugar de `data/campos.js`), `hora` e, nos jogos curtos, `regra` (gols, tempo, moral). Lugar e hora de cada cartaz estão em `CARTAZES[k].campo`.

## 4. Crescer

- **Experiência** sobe por turno: a do cartaz mais 30 por ponto de nota acima de 6. O primeiro nível custa 200, e cada um dos seguintes, 40 a mais.
- **Cada nível dá um ponto**, que se gasta no resumo da semana em Ritmo, Chute, Passe, Drible, Defesa ou Físico: 1,4 em cada um dos dois atributos do grupo.
- Perto do teto da fase (78) o ganho seca. Acima dele, só treino de clube.
- A **ficha** guarda jogos, vitórias, gols, passes, dribles e nota de cada modalidade. No contrato ela vira a linha "Bairro Novo" da evolução (`c.me.base`) e a última frase do prólogo, na História.

## 5. Dinheiro

| Na feira de sábado | Preço | O que muda |
|---|---|---|
| Tênis de futsal | R$ 160 | sem ele, domínio e arranque caem 4 na quadra |
| Chuteira de borracha | R$ 240 | sem ela, arranque e chute caem 4 no terrão |
| Caneleira | R$ 45 | metade das pancadas |
| Celular seminovo | R$ 380 | 20% a mais de fama; vai junto para a carreira |
| Magrela | R$ 900 | o bico paga R$ 160; vai junto para a carreira |
| Ajudar em casa | R$ 100, uma vez por semana | laço com a mãe |

O que sobrar vai junto para a pensão do clube.

## 6. Fama e o homem do boné

| Fama | O que acontece |
|---|---|
| 15 | camisa de titular no Unidos |
| 40 | convite para a Copa do Bairro |
| 45 | o olheiro vem uma vez por semana, na quinta ou no domingo, marcado no cartaz |
| 70 | ele vem quinta e domingo, e um clube pequeno liga: **assinar já ou esperar no bairro?** |

Em cada visita ele quer ver uma coisa, escrita no cartaz e na tela do jogo, com a meta na medida da posição, do tipo de jogo e do tempo dele:

| O que ele quer ver | Para quem | A meta |
|---|---|---|
| você decidir | meio e ataque | participar de um gol ou criar duas chances; na quadra, dois gols ou três chances |
| você sem a bola | todos | recuperar bolas |
| cabeça no lugar | todos | nota 6,5 e nenhum cartão; na quadra, nota 6,8 |
| drible para a frente | ataque e meia | acertar dribles |
| a porta fechada | defesa | sofrer poucos gols |

Cumprir vale uma anotação. Tirar 7,5 sem cumprir também: ele escreve que você fez outra coisa, e fez melhor. Jogo ruim não apaga nada. Três anotações fecham o caderno.

## 7. O chamado, o teste e as propostas

O prólogo da carreira (5h40, o portão, os dois ônibus, o número chamado) deixa de ser o começo e vira o que foi conquistado. O teste é a peneira que já existia, contra o time de baixo do clube do olheiro, na grama. Cada anotação do caderno já entra valendo de 4 a 12 pontos, pela nota daquele jogo; o resto vem da partida e dos três objetivos.

| Pontos no teste | O time do coração | Os outros |
|---|---|---|
| 88 ou mais | rodízio, 3 anos | dois clubes, um deles grande |
| 72 ou mais | promessa, 3 anos | dois clubes |
| 58 ou mais | "volto no meio do ano": fica a promessa | dois clubes |
| menos | ainda não | um pequeno |

A promessa (`c.me.volto`) se cumpre na janela do meio do ano, se você cresceu ao menos um ponto. Quem recusa a mesa volta ao mural e, com o caderno cheio, é chamado de novo em três semanas. A mesa, a negociação e o contrato são os da carreira.

Se a semana 16 chegar sem chamado, é a peneira aberta, sem castigo. Ela também está no mural desde a primeira semana ("Ir à peneira").

## 8. O time do coração

O jogo só tem clubes inventados, e continua assim. A ficha de inscrição pergunta **para quem você torce**: um dos vinte, ou um criado por você, com nome, cores, camisa, escudo, estádio e cidade. É para ele que o olheiro trabalha; sem escolher, sai no sorteio. Nome e escudo reais nunca entram no código nem nos arquivos do jogo: ficam só no computador de quem joga. Guia: [clube.md](clube.md).

## 9. As cenas

Escritas em `src/career/historia.js`, no formato de [vida.md](vida.md), com escolha e puláveis como as outras.

| Cena | Quando |
|---|---|
| **Falta um** | abre a fase: o Binho aparece correndo e o Nonato conta dez |
| **A camisa que sobrou** | com 15 de fama: a camisa de titular do Unidos |
| **O Menino de Ouro na quadra** | da quarta semana em diante, com três jogos de futsal |
| **O homem do boné** | com 45 de fama |
| **Final no terrão** | antes da final da Copa |
| **O cartão riscado** | quando um clube pequeno liga |
| **O telefone da padaria** | com o caderno cheio |

## 10. A conta fecha?

Dezesseis fases por jeito de jogar, quatro em cada uma de quatro posições, no simulador (`tools/carreira.html?teste&so=rua&n=4`):

| Jeito de jogar | É chamado | Semana, em média | Geral no fim | No bolso |
|---|---|---|---|---|
| Joga de tudo | 100% | 8 | 55 | R$ 1.900 |
| Só quadra | 94% | 12 | 57 | R$ 1.600 |
| Só terrão | 75% | 13 | 60 | R$ 1.500 |
| A semana sugerida | 100% | 10 | 58 | R$ 1.600 |
| Só treina | nunca: vai à peneira aberta | – | 61 | R$ 60 |
| Bico toda semana | 25% | 15 | 54 | R$ 5.100 |

Todo jeito chega a algum lugar, e nenhum é o melhor em tudo. No simulador, uma em cada quatro carreiras chega à final da Copa e uma em vinte leva a taça; quem joga as partidas decide isso no pé.

Jogar ou pedir **só o resultado** rende o mesmo. Na quadra, com quatro minutos de jogo, em 240 partidas de cada (`medirQuadra`):

| | Gols por jogo, jogado e sorteado | Nota média, jogado e sorteado |
|---|---|---|
| Futsal, só o computador | 6,3 e 5,9 | 6,7 e 6,7 |
| Futsal, com um robô no lugar do personagem | 6,2 e 5,9 | 7,0 e 6,7 |
| Pelada, só o computador | 7,5 e 7,2 | 6,8 e 6,9 |
| Pelada, com o robô | 7,5 e 7,2 | 6,4 e 6,8 |

O time do robô, que só sabe o básico, vence 36% no futsal e 20% na pelada; no sorteio, 50% e 44%.

No sorteio, o pedido do olheiro sai de 25% a 75% das vezes: decidir o jogo é o mais difícil, e recuperar bola, o mais fácil.

## 11. Onde mora e como conferir

| Onde | O quê |
|---|---|
| `src/data/bairro.js` | cartazes, turnos, feira, degraus de fama, fases da Copa, times e as frases de depois do jogo |
| `src/career/rua.js` | a semana, a experiência, a fama, o caderno, a Copa, o teste e a saída da fase (`c.me.rua`) |
| `src/career/quadra.js` | a conta dos jogos curtos |
| `src/ui/screens/carreira/rua/` | `mural.js`, `dia.js` (antes e depois do jogo, taça), `placar.js` (resumo da semana), `feira.js`, `pecas.js` |
| `src/ui/arte/lugares/terra.js` | os desenhos: padaria, ginásio, terrão, rua, entrega e taça |
| `src/ui/css/rua.css` | o estilo dessas telas |

As paradas e funções estão em [carreira.md](carreira.md). Frase de depois do jogo que só cabe em certo placar vai como `[frase, (nós, eles) => cabe]`.

- `tools/carreira.html?teste&so=rua`: a economia da tabela acima, da rua ao meio do primeiro ano, recusas, salvar e mesma semente.
- `tools/carreira.html?teste&so=quadra`: futsal, pelada e várzea pedidos pelo mural e jogados até o fim ou pela metade, e a distância entre o jogado e o sorteado, só com a máquina em campo. No console, `medirQuadra('futsal', { n: 40 })` põe os dois lado a lado, por posição.
- `tools/carreira-telas.html`, no console: `T.rua(7)` começa no bairro, `T.ate('mural')` anda até uma parada, e `T.bairro(7)` joga a fase inteira apertando botões e devolve o que ficou cortado ou fora de alcance em cada tela.

**Partes.** 1, o mural, 2, o chamado, e 3, o campo no mural: prontas.
