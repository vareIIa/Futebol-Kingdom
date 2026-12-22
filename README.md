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
- **Carreira de técnico**: elenco, tática, mercado, base e finanças; o jogo pode ser jogado, acompanhado ou simulado.

As carreiras se salvam sozinhas no navegador (`localStorage`), em seis vagas. Com `?teste` no endereço nada é gravado e o som nasce mudo.

## Controles

Teclado, controle (Xbox, PlayStation, Switch e genéricos) e, nos menus, mouse. A lista completa está em *Opções* e na pausa.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/sim/` | Simulação a 60 passos por segundo, separada do desenho: bola, condução, chutes, defesa, goleiro, tática, dribles, regras, banco e notas |
| `src/render/` | Desenho: estádio, luz, rede, jogadores com animação procedural, vitrine dos menus |
| `src/career/` | Motor da carreira, sem tela. Guia em [docs/carreira.md](docs/carreira.md) |
| `src/app/` | A partida em andamento: entrada em campo, regras da sessão e relatório final |
| `src/ui/`, `src/audio/`, `src/core/` | Menus e placar, som e trilha sintetizados, entrada e armazenamento. Formatos em [docs/contrato.md](docs/contrato.md) |
| `tools/` | Páginas de teste: partidas inteiras (`validate.html`), tiras de quadros (`filmstrip.html`), condução e dribles (`conducao.html`), motor e telas da carreira (`carreira.html`, `carreira-telas.html`) |
| `docs/` | Dribles, formatos entre as partes, guia da carreira, auditoria com capturas e roteiro de validação |
| `estavel/` | Cópia do jogo conferida por último |

O estado do projeto e o que falta estão em [PLANO.md](PLANO.md).
