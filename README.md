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

O three.js vem do jsDelivr pelo import map do `index.html`, então a primeira carga precisa de internet.

## Controles

Teclado e controle (Xbox, PlayStation e genéricos). A legenda completa aparece na tela do jogo.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/sim/` | Simulação a 60 passos por segundo, separada do desenho: bola, condução, chutes, defesa, goleiro, tática, dribles, regras |
| `src/render/` | Desenho: estádio, luz, rede, jogadores com animação procedural |
| `src/ui/`, `src/audio/`, `src/core/` | Menus e placar, som sintetizado, entrada |
| `tools/` | Páginas de teste: partidas inteiras (`validate.html`), tiras de quadros (`filmstrip.html`) |
| `docs/` | Especificação dos dribles, auditoria com capturas e roteiro de validação |
| `estavel/` | Cópia do jogo conferida por último |

O estado do projeto e o que falta estão em [PLANO.md](PLANO.md).
