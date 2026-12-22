// Aba Semana: o cartaz do próximo adversário, com o personagem na frente, e a folha com
// o que mudou. Um botão só segue a semana.
import { esc, nav, button, nameLines } from '../../../kit.js';
import { themeOf, hex } from '../../../theme.js';
import { teamOf, me, gauge, tableCut, newsItem, tip, comma, phaseOf, narrow, soon, goLabel } from '../pecas.js';

export const weekTab = ({ flow, run, K }) => {
  const view = () => K.hub(run.c);
  const rival = (g) => (g ? teamOf(g.mine === 0 ? g.away.id : g.home.id) : null);

  function poster(h) {
    const g = soon(h);
    if (!g) return `<div class="semana-cartaz"><p class="tira papel"><b>${esc(h.weekLabel)}</b> Semana sem jogo</p><div class="semana-quando"><b class="titulo">${h.next ? `Próximo jogo em ${esc(h.next.date.label.split(', ')[1])}` : 'A temporada acabou'}</b><span>Tempo de treinar e recuperar o fôlego.</span></div></div>`;
    const where = g.neutral ? 'campo neutro' : g.mine === 0 ? 'em casa' : 'fora de casa';
    return `<div class="semana-cartaz"><p class="tira papel"><b>${esc(g.derby || g.comp.name)}</b> ${esc([g.derby ? g.comp.name : '', phaseOf(g)].filter(Boolean).join(', '))}</p>
      <div class="semana-quando"><b class="titulo">${esc(g.date.weekday)}, ${esc(g.kick)}</b><span>${esc(g.venue)}, ${where}</span></div></div>`;
  }

  function sheet(h) {
    const m = h.me, p = m.player, g = soon(h), n = h.news[0];
    const mine = themeOf(run.team), hurt = p.injury, hint = tip(run, 'semana', 'Toda semana é assim: treino, às vezes um acontecimento, e jogo. Seguir a semana leva você até a próxima decisão.');
    const doing = `${K.FOCUS[m.plan.focus].label}, ${K.INTENSITY[m.plan.intensity].label.toLowerCase()}`;
    return `<aside class="folha papel semana-folha" style="--clube:${hex(mine.main)};--clube-letra:${hex(mine.onMain)}">
      <header><h2>${esc(h.weekLabel)}</h2><span>Semana ${h.week} de 28</span></header>
      ${hint}
      ${hurt ? `<p class="alerta"><b>${esc(hurt.name)}</b> ${hurt.weeks === 1 ? 'Volta na semana que vem.' : `Fora por ${hurt.weeks} semanas.`}</p>` : ''}
      <div class="estados">${gauge({ label: 'Fôlego', value: p.energy, note: `${p.energy}%`, low: p.energy < 60 })}${gauge({ label: 'Confiança', value: m.trust, note: m.trustLabel, low: m.trust < 35 })}
        ${gauge({ label: 'Moral', value: p.morale, note: p.moraleLabel, low: p.morale < 40 })}${gauge({ label: 'Forma', value: p.form - 4, max: 5, note: comma(p.form) })}</div>
      <button type="button" class="bloco"${nav({ id: 'tabela', act: 'toTable', ok: 'Ver o campeonato' })}>${tableCut(h.table, 5)}</button>
      <button type="button" class="bloco bloco-linha"${nav({ id: 'treino', act: 'toTraining', ok: 'Mudar o treino' })}><small>Treino da semana</small><b>${esc(doing)}</b>${m.report ? `<span>${esc(m.report.note)}</span>` : ''}</button>
      ${n && !hint ? `<button type="button" class="bloco"${nav({ id: 'noticia', act: 'toNews', ok: 'Ler as notícias' })}>${newsItem(n)}</button>` : ''}
      ${button({ id: 'go', act: 'go', label: goLabel(h), ok: goLabel(h), strong: true, first: true, cls: 'botao-cheio' })}</aside>`;
  }

  return {
    html: (p) => { const h = (p.hub = view()); return poster(h) + sheet(h); },
    act: { toTable: () => flow.setTab('campeonato'), toTraining: () => flow.setTab('treino'), toNews: () => flow.setTab('noticias') },
    // As tintas são as do adversário: a cada semana o cartaz muda de cor, e a camisa do
    // personagem aparece contra ele.
    theme: (p) => rival(soon(p.hub || view())) || run.team,
    scene: (p) => {
      const h = p.hub || view(), t = rival(soon(h)), hurt = h.me.player.injury;
      return {
        print: { kind: 'letras', lines: t ? nameLines(t.name) : ['SEMANA', 'DE TREINO'], box: [0.042, 0.19, narrow() ? 0.51 : 0.6, 0.755] },
        models: [me(run, { pose: hurt ? 'espera' : h.me.player.morale >= 45 ? 'bola_no_braco' : 'maos_cintura' })], view: 'corpo', side: narrow() ? -0.13 : -0.015, cut: false,
      };
    },
  };
};
