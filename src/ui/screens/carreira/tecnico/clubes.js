// Escolher o clube da carreira de técnico: a parede de cartazes. Um clube por vez toma a
// tela inteira nas suas tintas, com o craque de camisa vestida; embaixo, os vinte
// escudos. Assinar é no papel, com caneta e carimbo.
//
//   flow.go('car-clubes', { seed, manager, onPick(clubId) })
import { crest, nav, nameLines, signature, stamp, esc } from '../../../kit.js';
import { Signing } from '../../../assinar.js';
import { teamOf, money, narrow } from '../pecas.js';
import { repaint } from '../consultas/comum.js';

const PATIENCE = { Curta: [1, 'curta: resultado para ontem'], Média: [2, 'média: um tropeço passa'], Longa: [3, 'longa: há tempo para montar'] };
const beads = (n, max) => `<i class="contas">${Array.from({ length: max }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</i>`;

// O que o clube oferece e cobra, em linhas de contrato. Serve também aos convites.
export function clubPaper(K, k) {
  const pos = (id) => K.POS[id].label.toLocaleLowerCase('pt-BR');
  return `<dl class="proposta"><div class="forte"><dt>A diretoria quer</dt><dd>${esc(k.goal)}</dd></div>
      <div><dt>Paciência</dt><dd>${beads(PATIENCE[k.patience][0], 3)}${PATIENCE[k.patience][1]}</dd></div>
      <div><dt>Para contratar</dt><dd><b>${esc(money(k.budget))}</b></dd></div><div><dt>Nota do time</dt><dd><b>${k.level}</b>, ${esc(k.style.toLocaleLowerCase('pt-BR'))}</dd></div>
      <div><dt>Craque</dt><dd><b>${esc(k.star.name)}</b>, ${pos(k.star.pos)}, nota ${k.star.ovr}</dd></div>${k.gem ? `<div><dt>Joia</dt><dd><b>${esc(k.gem.name)}</b>, ${pos(k.gem.pos)}, ${k.gem.age} anos</dd></div>` : ''}</dl>`;
}

export function registerClubes(flow, app, run) {
  const { K } = run;
  const clubOf = (p) => p.clubs.find((k) => k.id === p.at);
  const boss = (p) => { const m = p.manager || {}; return m.nick || `${m.first || ''} ${m.last || ''}`.trim() || 'Professor'; };

  function poster(p) {
    const k = clubOf(p), t = teamOf(k.id);
    return `<p class="clubes-onde">${esc(k.city)}, desde ${k.founded}</p><p class="clubes-frase">${esc(k.intro)}</p>${crest(t, 210)}`;
  }
  const paper = (p) => {
    const k = clubOf(p);
    return `<header><b>${esc(k.name)}</b><span>${k.div === 1 ? 'Primeira divisão' : 'Divisão de acesso'}</span></header>${clubPaper(K, k)}
      <footer class="clubes-assina"><span class="linha-assina">${p.signed ? signature(boss(p), { h: 4 }) : ''}<i>${esc(boss(p))}, técnico</i></span>${p.signed ? stamp({ around: 'FEDERAÇÃO DE FUTEBOL ARCADE · ', center: 'CONTRATADO', r: 4.6 }) : ''}</footer>`;
  };
  const row = (p, div) => `<div class="clubes-fila"><span>${div === 1 ? 'Primeira' : 'Acesso'}</span>${p.clubs.filter((k) => k.div === div).map((k) => `<button type="button" class="clubes-escudo"${nav({ id: `clube:${k.id}`, act: 'choose', ok: 'Assinar o contrato', first: k.id === p.at, data: { id: k.id } })} aria-label="${esc(k.name)}">${crest(teamOf(k.id), 66)}</button>`).join('')}</div>`;

  flow.add('car-clubes', {
    music: 'meio',
    enter: (p) => {
      if (p.clubs) return;
      p.clubs = K.worldPreview(p.seed).clubs;
      // A prévia só tem nomes; o mundo de verdade, com a mesma semente, tem os rostos.
      p.world = K.newCareer({ mode: 'manager', seed: p.seed, manager: {}, clubId: p.clubs[0].id }).players;
      p.at = p.clubs[Math.floor(p.clubs.length / 4)].id; p.signed = false;
    },
    render: (p) => `<section class="tela tela-clubes${p.signed ? ' assinado' : ''}"><div class="clubes-lado">${poster(p)}</div><div class="clubes-papel papel">${paper(p)}</div>
        <div class="clubes-parede" data-group="clubes" data-geo>${row(p, 1)}${row(p, 2)}</div></section>`,
    focus: (id, p) => { const [g, at] = id.split(':'); if (g !== 'clube' || at === p.at || p.signed) return; p.at = at; repaint(flow, '.clubes-lado', poster(p)); repaint(flow, '.clubes-papel', paper(p)); },
    act: {
      // Assina, carimba e só então a carreira abre: o gesto tem de ser visto.
      choose: (_, p) => {
        if (p.signed) return;
        p.signed = true; p.t = 0; p.signing = new Signing({ sign: [0.1, 0.95], hit: 1.2, flow, shake: [flow.box], onHit: () => app.input.rumble(180, 0.9, 0.4) });
        flow.refresh();
      },
    },
    mount: (p, el) => { if (p.signing) p.signing.bind(el); },
    tick: (dt, p) => { if (!p.signing || p.gone) return; p.signing.at(p.t += Math.min(dt, 0.05)); if (p.t > 1.9) { p.gone = true; p.onPick(p.at); } },
    leave: (p) => { if (p.signing) p.signing.rest(); },
    back: (p) => !p.signed,
    theme: (p) => teamOf(p.at),
    scene: (p) => {
      const k = clubOf(p), t = teamOf(k.id), one = (x, more) => { const q = p.world[x.id]; return { look: q.look, kit: t.kit, gk: q.pos === 'GOL', number: q.num, name: q.name, height: q.height, foot: q.foot, ...more }; };
      return { print: { kind: 'letras', lines: nameLines(t.name), box: [0.042, 0.05, narrow() ? 0.55 : 0.6, 0.4] }, models: [one(k.star, { pose: p.signed ? 'comemora' : k.star.pos === 'GOL' ? 'luvas' : 'bola_no_braco' })], view: 'corpo', side: narrow() ? -0.07 : -0.02, cut: false };
    },
  });
}
