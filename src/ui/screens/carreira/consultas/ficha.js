// A ficha de um jogador: a carteirinha presa no alto e, embaixo, o que se sabe dele.
// Na carreira de técnico o que não foi observado aparece como faixa ou "?".
//
// run.playerActions(p) → [{ id, label, sub, act(), off }]: o que dá para fazer com ele.
// Quem registra é a carreira de técnico (tecnico/acoes.js).
import { carteirinha, radar, button, esc } from '../../../kit.js';
import { teamOf, doll, narrow, longName } from '../pecas.js';
import { band, shown, axes, dec, plural } from './comum.js';
import { nameLines } from '../../../palco.js';

export const heightText = (h) => `${h.toFixed(2).replace('.', ',')} m`;

export function playerCarta(p, { w = 33, seal, cls = '' } = {}) {
  const t = p.clubId ? teamOf(p.clubId) : null;
  return carteirinha({
    player: { look: p.look, number: p.number, kit: t && t.kit, gk: p.pos === 'GOL', height: p.height }, team: t, title: 'Atleta', name: p.name, number: p.clubId ? p.number : null, sign: p.fullName, w, seal, cls: `${cls} ${longName(p.name)}`,
    fields: [['Posição', p.posLabel], ['Pé', p.footLabel], ['Idade', plural(p.age, 'ano', 'anos')], ['Altura', heightText(p.height)]],
  });
}

const stars = (n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;

export function registerFicha(flow, app, run) {
  const { K } = run;
  const TABS = [{ id: 'jogo', label: 'Em campo' }, { id: 'contrato', label: 'Contrato' }, { id: 'numeros', label: 'Números' }];

  function skills(p) {
    const A = axes(p), group = (main) => p.attrs.filter((a) => a.main === main).map((a) => band({ label: a.label, value: a.value, range: a.range, main })).join('');
    return `<div class="ficha-campo"><div class="ficha-radar">${A ? radar({ values: A, size: 380 }) : '<p class="nada">Ninguém do clube viu este jogador de perto. Mande um observador.</p>'}
        ${A && A[0].compare != null ? '<p class="ficha-nota">A nota real está entre as duas linhas.</p>' : ''}
        ${p.traits.length || p.personality ? `<ul class="ficha-tracos">${p.personality ? `<li><b>${esc(p.personality.label)}</b> ${esc(p.personality.desc)}</li>` : ''}${p.traits.map((t) => `<li><b>${esc(t.label)}</b> ${esc(t.desc)}</li>`).join('')}</ul>` : ''}</div>
      <div><h3 class="secao">Contam na posição</h3>${group(true)}<h3 class="secao">Outros</h3>${group(false)}</div></div>`;
  }
  function contract(p) {
    const loan = p.loanFrom ? teamOf(p.loanFrom) : null;
    const rows = [
      ['Clube', p.clubName], loan && ['Emprestado por', loan.name], p.clubId && ['Contrato até', `dezembro de ${p.until}`], p.clubId && ['Salário', `${K.money(p.wage)} por mês`], p.clubId && ['Papel no elenco', p.roleLabel],
      ['Valor de mercado', K.money(p.value)], p.release && ['Multa', K.money(p.release)], p.price && p.clubId !== run.c.clubId && ['O clube pediria', `perto de ${K.money(p.price)}`], p.listed && ['Situação', p.listed.loan ? 'Disponível para empréstimo' : `À venda${p.listed.price ? ` por ${K.money(p.listed.price)}` : ''}`],
    ].filter(Boolean);
    const now = [['Moral', `${p.morale}`, p.moraleLabel], ['Forma', dec(p.form), 'média das últimas notas'], ['Fôlego', `${p.energy}%`, '']];
    return `<dl class="dados dados-grandes">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <div class="fatos">${now.map(([n, v, s]) => `<div class="fato"><b>${v}</b><span>${n}${s ? `: ${esc(s.toLocaleLowerCase('pt-BR'))}` : ''}</span></div>`).join('')}</div>
      ${p.injury ? `<p class="ficha-alerta"><b>${esc(p.injury.name)}</b> Volta em ${plural(p.injury.weeks, 'semana', 'semanas')}.</p>` : ''}${p.suspended ? '<p class="ficha-alerta"><b>Suspenso</b> Cumpre no próximo jogo.</p>' : ''}`;
  }
  function numbers(p) {
    const row = (n, s) => `<tr><th>${n}</th><td>${s.apps}</td><td>${s.goals}</td><td>${s.assists}</td><td>${s.yellow}</td><td>${s.red}</td><td>${s.avg ? dec(s.avg, 2) : '–'}</td></tr>`;
    return `<table class="numeros"><thead><tr><th>Neste ano</th><td>Jogos</td><td>Gols</td><td>Passes</td><td>Amarelos</td><td>Vermelhos</td><td>Média</td></tr></thead><tbody>${row('Liga', p.league)}${row('Copa', p.cup)}</tbody></table>
      <h3 class="secao">Na carreira</h3><div class="fatos">${[['jogos', p.career.apps], ['gols', p.career.goals], ['passes para gol', p.career.assists]].map(([n, v]) => `<div class="fato"><b>${v}</b><span>${n}</span></div>`).join('')}</div>
      ${p.national ? `<p class="ficha-nota">Fila da seleção: ${p.national.place}º, para ${p.national.spots} vagas.</p>` : ''}`;
  }

  run.screen('car-jogador', {
    enter: (p) => { p.tab = p.tab || 'jogo'; },
    tabs: (p) => ({ items: TABS, current: p.tab }),
    render: (p) => {
      const P = (p.data = K.playerCard(run.c, p.id));
      if (!P) return '<section class="tela tela-folha"><div class="folha papel"><p class="nada">Este jogador se aposentou.</p></div></section>';
      const acts = run.playerActions ? run.playerActions(P) : [];
      const pot = P.promise ? P.promise : P.pot != null || P.potRange ? `pode chegar a ${shown(P, 'pot')}` : '';
      return `<section class="tela tela-ficha"><div class="ficha-lado"><div class="ficha-acoes" data-group="acoes" data-wrap>${acts.map((a, i) => button({ id: `acao:${a.id}`, act: 'do', label: a.label, sub: a.sub, off: a.off, small: true, first: i === 0, data: { do: a.id } })).join('')}</div></div>
        <div class="folha papel"><div class="ficha-topo">${playerCarta(P, { w: narrow() ? 27 : 33 })}
          <div class="ficha-geral"><b class="num${P.ovr == null ? ' incerta' : ''}">${shown(P)}</b><span>nota geral${pot ? `<br>${esc(pot)}` : ''}</span><p>${stars(P.stars)}<small>dribles</small></p><p>${stars(P.weakFoot)}<small>pé ruim</small></p>${P.knownLabel && P.known < 3 ? `<em>${esc(P.knownLabel)}</em>` : ''}</div></div>
        <!--abas--><div class="conteudo" data-nav="ler" data-reader data-scroll="ficha-${p.tab}"${acts.length ? '' : ' data-default'}>${p.tab === 'jogo' ? skills(P) : p.tab === 'contrato' ? contract(P) : numbers(P)}</div></div></section>`;
    },
    act: { do: (el, p) => { const a = run.playerActions(p.data).find((x) => x.id === el.dataset.do); if (a) a.act(); } },
    theme: (p) => { const P = p.data || K.playerCard(run.c, p.id); return (P && P.clubId && teamOf(P.clubId)) || null; },
    scene: (p) => {
      const P = p.data;
      if (!P) return null;
      return { print: { kind: 'letras', lines: nameLines(P.name), box: [0.042, 0.05, 0.4, 0.42] }, models: [doll(run, P.id, { pose: P.pos === 'GOL' ? 'luvas' : 'bracos_cruzados' })], view: 'corpo', side: -0.28, up: -0.02 };
    },
  });
}
