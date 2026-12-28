// Pós-jogo em duas folhas: a sua partida (nota, objetivos, o que mudou) e a rodada (os
// outros jogos e o salto na tabela). Tudo entra em tempos, mas nada prende: confirmar
// sempre passa adiante.
import { esc, button, crest, fact, nameLines } from '../../../kit.js';
import { themeOf, hex } from '../../../theme.js';
import { teamOf, me, beats, change, gameLine, money, comma, plural, phaseOf } from '../pecas.js';
import { eleNaSumula } from '../dupla/pecas.js';

const WORD = { V: 'Vitória', E: 'Empate', D: 'Derrota' };
const COUNT = [0.25, 1.05]; // s: a nota sobe de zero ao valor
const STAMP = 1.2, STEP = 0.28; // s: o primeiro objetivo carimbado e o intervalo

// A posição por extenso: em letra de cartaz, "2º" se lê "20".
const ORDINAL = ['', 'PRIMEIRO', 'SEGUNDO', 'TERCEIRO', 'QUARTO', 'QUINTO', 'SEXTO', 'SÉTIMO', 'OITAVO', 'NONO'];
const ordinal = (n) => (n >= 20 ? ['VIGÉSIMO'] : n >= 10 ? ['DÉCIMO', ORDINAL[n - 10]].filter(Boolean) : [ORDINAL[n]]);
function placeLines({ from, to }) {
  if (to === 1) return from === 1 ? ['SEGUE', 'LÍDER'] : ['NOVO', 'LÍDER'];
  return !from || from === to ? [...ordinal(to), 'LUGAR'] : [to < from ? 'SUBIU PARA' : 'CAIU PARA', ...ordinal(to)];
}

// O placar com os escudos e quem marcou (f: a ficha do jogo).
export function placarDoJogo(f) {
  const side = (s, i) => `<div class="pos-time${i ? ' direita' : ''}">${crest(teamOf(s.id), 64)}<b>${esc(s.name)}</b></div>`;
  // Um nome por linha, com todos os minutos dele: goleada não empurra o resto da folha.
  const list = (i) => {
    const by = new Map();
    for (const g of f.goals) if (g.team === i) { const k = `${g.name}${g.own ? ' (contra)' : ''}`; by.set(k, [...(by.get(k) || []), `${g.min}’${g.vale > 1 ? ' (2)' : ''}`]); }
    const all = [...by], shown = all.length > 4 ? all.slice(0, 3) : all;
    return shown.map(([k, mins]) => `<li>${esc(k)} <span class="num">${mins.join(', ')}</span></li>`).join('') + (all.length > 4 ? `<li>e mais ${all.length - 3}</li>` : '');
  };
  return `<div class="pos-placar">${side(f.home, 0)}<p class="num"><b>${f.score[0]}</b><i>×</i><b>${f.score[1]}</b>${f.pens ? `<small>${f.pens[0]} a ${f.pens[1]} nos pênaltis</small>` : ''}</p>${side(f.away, 1)}
    ${f.goals.length ? `<ul>${list(0)}</ul><span></span><ul class="direita">${list(1)}</ul>` : ''}</div>`;
}
// A nota subindo de zero ao valor ([data-nota]); p.t é o relógio da tela.
export function sobeNota(p, root) {
  const el = root.querySelector('[data-nota]'), k = Math.min(1, Math.max(0, (p.t - COUNT[0]) / (COUNT[1] - COUNT[0])));
  if (el) el.textContent = comma(Number(el.dataset.nota) * (1 - (1 - k) ** 3));
}

export function registerAfter(flow, app, run) {
  const { K } = run;
  const own = (f) => (f.mine === 1 ? 1 : 0);
  const resultOf = (out) => { const i = own(out.fixture), [a, b] = [out.fixture.score[i], out.fixture.score[1 - i]], P = out.fixture.pens; return a > b ? 'V' : a < b ? 'D' : P ? (P[i] > P[1 - i] ? 'V' : 'D') : 'E'; };
  const pages = (out) => (out.table || (out.round && out.round.length) ? 2 : 1);

  // ---------- folha 1: jogador ----------

  function mineSheet(out) {
    const m = out.me, l = m.line;
    const nums = l && m.played ? [[l.minutes, 'minutos'], [l.goals, l.goals === 1 ? 'gol' : 'gols'], [l.assists, 'passes para gol'], [`${l.onTarget}/${l.shots}`, 'chutes no gol'], [`${l.passesOk}/${l.passes}`, 'passes certos'], [l.dribbles, 'dribles'], [l.tackles + l.interceptions, 'recuperadas']] : [];
    const extra = [m.learned.length ? `Leva para o treino: ${m.learned.map((x) => `<b>${esc(x.label.toLowerCase())}</b> (${esc(x.amount)})`).join(', ')}.` : '', m.cash > 0 ? `Bônus de <b>${money(m.cash)}</b>.` : ''].filter(Boolean).join(' ');
    return `<div class="pos-numeros">${nums.map(([v, k]) => fact(k, v)).join('')}</div>
      ${m.objectives.length ? `<ul class="metas pos-metas">${m.objectives.map((o, i) => `<li class="${o.done ? 'feito' : 'nao'}" data-em="${(STAMP + i * STEP).toFixed(2)}"${o.done ? ' data-som="stamp"' : ''}><span class="caixa"></span><p><b>${esc(o.label)}</b></p>${o.done ? '<em class="cumprido">Cumprido</em>' : '<em class="falhou">Não deu</em>'}</li>`).join('')}</ul>` : ''}
      <div class="estados">${change({ label: 'Confiança', from: m.trust[0], to: m.trust[1], at: 2 })}${change({ label: 'Torcida', from: m.fans[0], to: m.fans[1], at: 2.1 })}</div>${eleNaSumula(run, out, 2.2)}${extra ? `<p class="aparte" data-em="2.4">${extra}</p>` : ''}`;
  }
  // ---------- folha 1: técnico ----------

  function bossSheet(out) {
    const b = out.board, rows = (out.report.players[own(out.fixture)] || []).filter((q) => q.minutes > 0).sort((x, y) => y.rating - x.rating);
    return `<div class="pos-notas">${rows.slice(0, 3).map((q, i) => `<p><b>${esc(q.name)}</b><span>${[q.goals ? plural(q.goals, 'gol', 'gols') : '', q.assists ? plural(q.assists, 'passe', 'passes') : ''].filter(Boolean).join(', ') || (i ? '' : 'o melhor do time')}</span><i class="num">${comma(q.rating)}</i></p>`).join('')}</div>
      ${b ? `<div class="estados">${change({ label: 'Diretoria', from: b.board[0], to: b.board[1], at: 1 })}</div>` : ''}
      ${care(out)}`;
  }
  const care = (out) => [...out.hurt.map((h) => `<p class="alerta" data-em="1.6"><b>${esc(h.name)}</b> ${esc(h.injury.name.toLowerCase())}: ${plural(h.injury.weeks, 'semana', 'semanas')} fora.</p>`), ...out.suspended.map((s) => `<p class="alerta" data-em="1.6"><b>${esc(s.name)}</b> suspenso por ${plural(s.games, 'jogo', 'jogos')}.</p>`)].join('');

  // ---------- folha 2: a rodada ----------

  function roundSheet(out) {
    const c = run.c, div = c.clubs[c.clubId].div, league = !!out.table, T = league ? K.table(c, div).rows : [], from = out.table ? out.table.from : 0, to = out.table ? out.table.to : 0;
    const rows = T.map((t) => `<li class="${t.mine ? 'meu' : ''}"${t.mine ? ` data-em="0.55" style="--salto:${from && to ? from - to : 0}"` : ''}><b class="num">${t.pos}</b>${crest(teamOf(t.id), 26)}<span>${esc(t.name)}</span>${t.mine && from && from !== to ? `<em class="${to < from ? 'sobe' : 'cai'}">${to < from ? '▲' : '▼'} ${Math.abs(from - to)}</em>` : ''}<i class="num">${t.pts}</i></li>`).join('');
    const news = out.news.filter((n) => n.kind !== 'jogo').slice(0, 2);
    return `<header class="pos-cab"><h2>${esc(league ? out.fixture.stage : 'Outros jogos')}</h2><span>${esc(out.fixture.comp.name)}</span></header>
      <div class="liga-rodada">${(out.round || []).slice(0, 5).map((g) => gameLine(g, { date: false })).join('') || '<p class="aparte">Nenhum outro jogo hoje.</p>'}</div>
      ${rows ? `<ol class="trecho trecho-inteiro">${rows}</ol>` : ''}
      ${news.length ? `<div class="pos-noticias">${news.map((n) => `<p><b>${esc(n.title)}</b> ${esc(n.text)}</p>`).join('')}</div>` : ''}`;
  }

  const next = (p) => { if (p.page < pages(p.out)) { p.page++; p.t = 0; flow.draw(null); flow.dress(); flow.arrive(); } else run.step(); };

  flow.add('car-pos-jogo', {
    enter: (p) => {
      const outra = p.out.tryout ? 'car-peneira-resultado' : p.out.rua ? 'car-rua-fim' : null; // peneira e jogo de bairro têm a folha deles
      if (outra) { flow.replace(outra, { out: p.out }); return; }
      p.page = p.page || 1; p.t = 0;
    },
    render: (p) => {
      const { out } = p, f = out.fixture, m = out.me, res = resultOf(out), last = p.page >= pages(out), T = themeOf(run.team);
      const nota = m && m.played ? `<div class="pos-nota"><b class="num" data-nota="${m.line.rating}"></b><span>${m.best ? 'melhor em campo' : 'sua nota'}</span></div>` : '';
      return `<section class="tela tela-pos pos-${p.page}${nota ? '' : ' pos-sem-nota'}"><div class="pos-cartaz"><p class="tira papel"><b>${WORD[res]}</b> ${esc([f.comp.name, phaseOf(f)].filter(Boolean).join(', '))}</p>${p.page === 1 ? `${nota}<p class="pos-frase">${esc(m ? m.headline : out.news.length ? out.news[out.news.length - 1].text : '')}</p>` : ''}</div>
        <article class="folha papel pos-folha" style="--clube:${hex(T.main)}">${p.page === 1 ? placarDoJogo(f) + (m ? mineSheet(out) : bossSheet(out)) : roundSheet(out)}
          ${button({ id: 'next', act: 'next', label: last ? 'Seguir' : 'Ver a rodada', strong: true, first: true, ok: 'Seguir', cls: 'botao-cheio' })}</article></section>`;
    },
    mount: (p, el) => { beats(p, 0, el); sobeNota(p, el); },
    tick: (dt, p) => { if ((flow.wipe && !flow.wipe.done) || p.t > 3.5) return; beats(p, dt, flow.box, (s) => flow.play(s)); sobeNota(p, flow.box); },
    act: { next: (_, p) => next(p) },
    start: (p) => next(p), startLabel: 'Seguir',
    back: () => run.step(), backLabel: 'Pular',
    theme: (p) => (p.out.fixture.comp.id === 'NAT' ? teamOf('sel') : run.team),
    scene: ({ out, page }) => {
      const res = resultOf(out), m = out.me, good = m ? (m.played ? m.line.rating >= 7 || (res === 'V' && m.line.rating >= 6.3) : res === 'V') : res === 'V', club = out.fixture.comp.id === 'NAT' ? 'sel' : undefined;
      const models = [me(run, { club, pose: good ? 'comemora' : res === 'D' ? 'maos_cintura' : 'bracos_cruzados' })];
      if (page === 1) return { print: m && m.played ? null : { kind: 'letras', lines: [WORD[res].toLocaleUpperCase('pt-BR')], box: [0.042, 0.13, 0.4, 0.4] }, models, view: 'corpo', side: m && m.played ? -0.375 : -0.165, cut: false };
      const lines = out.table ? placeLines(out.table) : nameLines(out.fixture.comp.name, 3);
      // Menor e mais embaixo: a cabeça não tampa a palavra que importa.
      return { print: { kind: 'letras', lines, box: [0.042, 0.13, 0.4, 0.9] }, models, view: 'corpo', side: -0.17, up: -0.145, zoom: 0.65, cut: false };
    },
  });
}
