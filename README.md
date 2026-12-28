# Futebol Arcade

Jogo de futebol 11 contra 11 em three.js, feito do zero: código, times, nomes e visual próprios. Sem build e sem dependências instaladas — são módulos ES servidos como arquivos estáticos.

## Rodar

Com Node 22 ou mais novo, na pasta do projeto:

```
node tools/servidor.mjs 5184
```

No aplicativo do Claude, o servidor `futebol` de `.claude/launch.json` faz isso sozinho. Use sempre a porta 5184: as carreiras ficam guardadas no navegador por endereço.

- `http://localhost:5184/index.html` — jogo em desenvolvimento
- `http://localhost:5184/estavel/index.html` — última cópia conferida
- `?demo` no fim do endereço — IA contra IA

O jogo a dois precisa das salas, que esse servidor já tem e um servidor só de arquivos não. Neste PC: `http://localhost:5184/index.html` em dois navegadores (ou uma janela normal e uma anônima). Para jogar com quem está longe, publique: [docs/multiplayer.md](docs/multiplayer.md), seção 9.

O three.js e a fonte vêm do jsDelivr, então a primeira carga precisa de internet.

## O que dá para jogar

- **Partida rápida**: 20 clubes em duas divisões, uniforme, horário, duração, dificuldade e escalação.
- **Futebol de rua**: futsal, gaiola 4x4, golzinho 3x3, 2x2 e mano a mano, em cinco lugares, contra a máquina.
- **Jogar online**: sala com código, senha ou aberta na lista; os dois votam no jogo, no lugar e na hora, e jogam um contra o outro ou no mesmo time.
- **Carreira em dupla**: a carreira de jogador inteira com dois personagens, da primeira semana no bairro à aposentadoria.
- **Meu craque**: criação de personagem (rosto, corpo, uniforme, posição, estilo e comemoração), com até oito guardados.
- **Carreira de jogador**: peneira, contrato, treino, disputa por vaga, propostas, seleção e aposentadoria. Em campo, só com o personagem ou com o time todo.
- **Vida fora de campo**, dentro da carreira de jogador: uma cidade para gastar as folgas, casa, carro, celular, roupa e barbearia, amigos e família que chamam, e uma história em 33 cenas que se pulam com um botão. Três programas se jogam em 3D: kart (corrida com o elenco e recorde da pista), a baliza da carteira de motorista e a altinha na laje.
- **Carreira de técnico**: elenco, tática, mercado, base e finanças; o jogo pode ser jogado, acompanhado ou simulado.

As carreiras se salvam sozinhas no navegador (`localStorage`), em seis vagas. O navegador guarda por endereço: para passar tudo a outro computador ou ao site publicado, *Opções*, *Arquivo* (`src/data/bagagem.js`). Com `?teste` no endereço nada é gravado e o som nasce mudo.

## Controles

Teclado, controle (Xbox, PlayStation, Switch e genéricos) e, nos menus, mouse. A lista completa está em *Opções* e na pausa.

Depois do gol, o controle segue com quem marcou: cada botão é uma comemoração, sozinho ou com o time. Quais são está em *Opções*, *Controles*; dá para desligar em *Opções*, *Jogo*.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/sim/` | Simulação a 60 passos por segundo, separada do desenho: bola, condução, passes, cruzamentos, chutes, jogadas no ar, defesa, goleiro, tática, dribles, regras, banco e notas |
| `src/render/` | Desenho: estádio, torcida, gramado que se gasta, rede, luz, jogadores com animação procedural e roupa com peso, vitrine dos menus. Guia em [docs/grafico.md](docs/grafico.md) |
| `assets/modelos/` | Modelos prontos (torcida, técnico, banco, câmera, luva, taça, vestiário), feitos na oficina a partir de malhas geradas por IA. Lista em [docs/modelos-ia.md](docs/modelos-ia.md) |
| `src/rede/`, `servidor/`, `api/`, `netlify/` | O jogo a dois: a ligação entre os navegadores e as salas. Guia em [docs/multiplayer.md](docs/multiplayer.md) |
| `src/career/` | Motor da carreira, sem tela. Guias em [docs/carreira.md](docs/carreira.md) e, da vida fora de campo, em [docs/vida.md](docs/vida.md) |
| `src/jogos/` | Os jogos da cidade: kart, baliza e altinha, cada um com a conta, a cena e o som. Guia em [docs/jogos.md](docs/jogos.md) |
| `src/app/` | A partida em andamento: entrada em campo, regras da sessão, câmera da comemoração e relatório final |
| `src/ui/`, `src/audio/`, `src/core/` | Menus e placar, som e trilha sintetizados, entrada e armazenamento. Formatos em [docs/contrato.md](docs/contrato.md) |
| `tools/` | Páginas de teste: partidas inteiras (`validate.html`), tiras de quadros (`filmstrip.html`), condução, viradas e dribles (`conducao.html`, `giro.html`), o campo visto de cima (`tatico.html`), motor e telas da carreira (`carreira.html`, `carreira-telas.html`), desenhos da cidade e roupas (`arte.html`, `roupas.html`), jogos da cidade (`jogos.html`, `baliza.html`, `altinha.html`, `jogo3d.html`), antes e depois do gráfico (`grafico.html`), oficina dos modelos (`modelos/oficina.html`) |
| `docs/` | Movimento e inteligência em campo ([docs/movimento.md](docs/movimento.md)), dribles, formatos entre as partes, guias da carreira, da vida fora de campo, dos jogos da cidade e da história ([docs/historia.md](docs/historia.md)), auditoria com capturas e roteiro de validação |
| `estavel/` | Cópia do jogo conferida por último |

O estado do projeto e o que falta estão em [PLANO.md](PLANO.md).
