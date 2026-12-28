# Regras para quem trabalha neste projeto

## Esta pasta é a única

- O jogo inteiro mora aqui, em `Documentos/FUTEBOL MANIA`, na branch `main` de `vareIIa/Futebol-Kingdom`. As pastas antigas (`scratch-2026-11-24-363b71`, `futebol-junto`, `futebol`, `code/futebol-*`) pararam em 28/12/2026: não edite nem copie nada delas.
- **Não faça cópia do jogo em outra pasta.** Para isolar uma mudança grande: `git worktree add .claude/worktrees/<nome> -b <nome>`, teste em outra porta e junte na `main` ao terminar.
- `modelos/` (originais da IA e a malha do MakeHuman) e `.sessoes/` ficam só neste computador, fora do git.
- O visual do jogador (corpo, rosto, uniforme e tela de criação) foi aprovado pelo usuário em 28/12/2026: não mude sem ele pedir.

Várias sessões (Claude e Codex) editam **esta mesma pasta ao mesmo tempo**, na branch `main`. O que você não reconhece no `git status` provavelmente é trabalho de outra sessão em andamento.

## Quadro: `.sessoes/`

Cada sessão tem um arquivo só dela, `.sessoes/<nome>.md` (exemplo: `codex.md`). Só o dono edita. Modelo:

```
Tarefa: o que estou fazendo
Estado: trabalhando | pausado | terminado
Atualizado: AAAA-MM-DD HH:MM
Mexendo em: arquivos ou pastas que estou editando
Aviso: o que os outros precisam saber (nome mudado, formato novo)
```

1. **Antes de editar**, leia todos os arquivos de `.sessoes/` e rode `git status`. Depois escreva o seu.
2. **Arquivo que está no quadro de outra sessão não se edita.** Faça outra parte, ou peça ao usuário para combinar.
3. Se passar a mexer em outro lugar, atualize o quadro antes de editar. Atualize também a cada etapa.
4. Ao terminar, marque `terminado` e esvazie `Mexendo em`.
5. `Atualizado` há mais de 3 horas: a sessão pode ter parado. Pergunte ao usuário antes de assumir os arquivos dela.

## Editar

- Releia o arquivo logo antes de mudar e troque só o trecho necessário. Nunca regrave o arquivo inteiro a partir de uma leitura antiga.
- Arquivos que todos usam (`index.html`, `src/main.js`, `src/config.js`, `src/app/`, `src/core/`, `docs/contrato.md`, `README.md`, `PLANO.md`): mudança pequena e rápida.
- Não apague nem "conserte" arquivo que você não criou. Erro no trabalho de outra sessão se avisa, não se desfaz.
- `estavel/` é a versão que o usuário joga: só se atualiza quando ele pedir ou ao fim de uma entrega testada.

## Git

- Proibido: `git reset --hard`, `git checkout -- .`, `git restore .`, `git clean`, `git stash`, trocar de branch, `rebase` e `--force`. Tudo isso apaga o trabalho dos outros.
- Commit só quando o usuário pedir, e só com os seus arquivos: `git add <arquivos>` e `git commit -m "..." -- <arquivos>`. Nada de `git add -A`, a não ser que ele peça tudo.
- Push só quando o usuário pedir. Ele abre o Windows Hello: rode por `~/.claude/scripts/push_na_4k.py`, nunca `git push` direto.

## Rodar

- O jogo fica em `http://localhost:5184` (`node tools/servidor.mjs 5184`, ou o servidor `futebol` de `.claude/launch.json`). Não troque a porta: as carreiras do usuário ficam guardadas no navegador por endereço. O servidor é compartilhado: não pare nem reinicie se estiver no ar.
- Este PC não tem `node` no PATH. Ele fica em `~/.venvs/node-oficial/node-v24.23.0-win-x64/node.exe`.
- Não abra janela nem navegador na frente do usuário. Um teste pesado de cada vez.
- Jogo em módulos ES, sem etapa de build. Visão geral no `README.md`; formatos entre as partes em `docs/contrato.md`.
- Tudo original: nada de marcas, clubes, jogadores ou aparência de outros jogos.
