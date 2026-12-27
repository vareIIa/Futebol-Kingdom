# Futebol Arcade

Jogo de futebol 11 contra 11 em three.js, feito do zero: código, times, nomes e visual próprios. Sem build e sem dependências instaladas — são módulos ES servidos como arquivos estáticos.

## Rodar

Sirva a pasta com qualquer servidor estático e abra no navegador:

```
python -m http.server 5173
```

- `http://localhost:5173/index.html` — jogo em desenvolvimento
- `http://localhost:5173/estavel/index.html` — última cópia conferida
- `?demo` no fim do endereço — IA contra IA

O three.js e a fonte vêm do jsDelivr, então a primeira carga precisa de internet.

## O que dá para jogar

- **Partida rápida**: 20 clubes em duas divisões, uniforme, horário, duração, dificuldade e escalação.
- **Meu craque**: criação de personagem (rosto, corpo, uniforme, posição, estilo e comemoração), com até oito guardados.
- **Carreira de jogador**: peneira, contrato, treino, disputa por vaga, propostas, seleção e aposentadoria. Em campo, só com o personagem ou com o time todo.
- **Vida fora de campo**, dentro da carreira de jogador: uma cidade para gastar as folgas, casa, carro, celular, roupa e barbearia, amigos e família que chamam, e uma história em 33 cenas que se pulam com um botão. Três programas se jogam em 3D: kart (corrida com o elenco e recorde da pista), a baliza da carteira de motorista e a altinha na laje.
- **Carreira de técnico**: elenco, tática, mercado, base e finanças; o jogo pode ser jogado, acompanhado ou simulado.

As carreiras se salvam sozinhas no navegador (`localStorage`), em seis vagas. Com `?teste` no endereço nada é gravado e o som nasce mudo.

## Controles

Teclado, controle (Xbox, PlayStation, Switch e genéricos) e, nos menus, mouse. A lista completa está em *Opções* e na pausa.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/sim/` | Simulação a 60 passos por segundo, separada do desenho: bola, condução, passes, cruzamentos, chutes, jogadas no ar, defesa, goleiro, tática, dribles, regras, banco e notas |
| `src/render/` | Desenho: estádio, torcida, gramado que se gasta, rede, luz, jogadores com animação procedural e roupa com peso, vitrine dos menus. Guia em [docs/grafico.md](docs/grafico.md) |
| `assets/modelos/` | Modelos prontos (torcida, técnico, banco, câmera, luva, taça, vestiário), feitos na oficina a partir de malhas geradas por IA. Lista em [docs/modelos-ia.md](docs/modelos-ia.md) |
| `src/career/` | Motor da carreira, sem tela. Guias em [docs/carreira.md](docs/carreira.md) e, da vida fora de campo, em [docs/vida.md](docs/vida.md) |
| `src/jogos/` | Os jogos da cidade: kart, baliza e altinha, cada um com a conta, a cena e o som. Guia em [docs/jogos.md](docs/jogos.md) |
| `src/app/` | A partida em andamento: entrada em campo, regras da sessão e relatório final |
| `src/ui/`, `src/audio/`, `src/core/` | Menus e placar, som e trilha sintetizados, entrada e armazenamento. Formatos em [docs/contrato.md](docs/contrato.md) |
| `tools/` | Páginas de teste: partidas inteiras (`validate.html`), tiras de quadros (`filmstrip.html`), condução, viradas e dribles (`conducao.html`, `giro.html`), o campo visto de cima (`tatico.html`), motor e telas da carreira (`carreira.html`, `carreira-telas.html`), desenhos da cidade e roupas (`arte.html`, `roupas.html`), jogos da cidade (`jogos.html`, `baliza.html`, `altinha.html`, `jogo3d.html`), antes e depois do gráfico (`grafico.html`), oficina dos modelos (`modelos/oficina.html`) |
| `docs/` | Movimento e inteligência em campo ([docs/movimento.md](docs/movimento.md)), dribles, formatos entre as partes, guias da carreira, da vida fora de campo, dos jogos da cidade e da história ([docs/historia.md](docs/historia.md)), auditoria com capturas e roteiro de validação |
| `estavel/` | Cópia do jogo conferida por último |

O estado do projeto e o que falta estão em [PLANO.md](PLANO.md).
