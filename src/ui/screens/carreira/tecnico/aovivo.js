// A partida acompanhada em texto, nos dois modos: o relógio corre, a súmula se escreve
// sozinha e o campinho mostra quem está cansando. Gol toma a tela. O técnico mexe no
// time sem sair daqui.
//
//   flow.go('car-aovivo', { onEnd(out) })     out: retorno de K.closeLive
import { button, selector, crest, esc } from '../../../kit.js';
import { boardArt } from '../../team.js';
import { teamOf, plural } from '../pecas.js';

// Minutos de jogo por segundo.
const SPEEDS = [['Com calma', 1.5], ['Normal', 3.5], ['Correndo', 9]];
let speed = 1; // vale para a próxima partida também
const GOAL = 1.9; // s em que o gol fica na tela
const BIG = new Set(['gol', 'vermelho', 'penPerde', 'penaltis', 'lesao']);
const NEUTRAL = { mentality: 0, press: 0.5, line: 0.5, width: 0.5 };

// O time da simulação ao vivo no formato da prancheta (screens/team.js).
function liveSource(run, p) {
  const { K } = run, view = () => K.liveView(p.L), no = 'Com a bola rolando dá para trocar por alguém do banco ou mudar o jeito de jogar.';
  return {
    plans: Object.entries(K.STYLES).map(([id, s]) => ({ id, label: s.label, desc: '', tactics: s.tactics })),
    read() {
      const v = view(), on = v.on[v.mine];
      return {
        team: p.sides[v.mine].team, formation: p.sides[v.mine].formation, tactics: { ...NEUTRAL, ...v.tactics }, locked: run.mode === 'manager' ? '' : 'Quem escala é o treinador.',
        slots: on.map((x) => ({ id: x.id, x: x.x, z: x.z, pos: x.pos, name: x.name, number: x.number, value: String(x.ovr), energy: x.energy / 100, gk: x.pos === 'GOL', yellow: x.yellow, red: x.off, me: !!run.c.me && run.c.me.id === x.id, off: x.off ? 'Foi expulso: ninguém entra no lugar.' : null, note: `${K.POS[x.pos].label}. ${x.energy}% de fôlego.` })),
        bench: v.bench.map((b) => ({ id: b.id, pos: b.pos, name: b.name, number: (run.c.players[b.id] || {}).num, value: String(b.ovr), energy: b.energy / 100, gk: b.pos === 'GOL', note: `${K.POS[b.pos].label}, nota ${b.ovr}, ${b.energy}% de fôlego.` })), paper: p.slips, paperInfo: v.subs ? `restam ${plural(v.subs, 'troca', 'trocas')}` : 'sem trocas',
      };
    },
    swap: () => no, setFormation: () => no,
    sub(out, into) {
      const name = (id) => run.c.players[id].name, min = view().minute, r = K.subLive(p.L, out, into);
      if (r.ok) p.slips.push({ out: name(out), in: name(into), state: `aos ${min}’` });
      return r.ok ? '' : r.message;
    },
    setTactics: (t) => { K.tacticsLive(p.L, t); return ''; },
  };
}

export function registerLive(flow, app, run) {
  const { K } = run;
  const $ = (s) => flow.box.querySelector(s);
  const plans = Object.entries(K.STYLES), planAt = (t) => plans.findIndex(([, s]) => Object.keys(s.tactics).every((k) => Math.abs(s.tactics[k] - t[k]) < 1e-6));

  const line = (x) => `<li class="lance lance-${x.type}${BIG.has(x.type) ? ' lance-forte' : ''}"><b class="num">${x.min}’</b><i></i><p>${esc(x.text)}</p>${x.type === 'gol' ? `<em class="num">${x.score[0]} × ${x.score[1]}</em>` : ''}</li>`;
  const board = (p) => boardArt(p.source.read());
  const clock = (p) => (p.v.over ? 'Fim' : `${p.v.minute}’`);

  // Avança um minuto por vez, para o gol parar o relógio na hora certa.
  function play(p, to) {
    while (p.v.minute < to && !p.v.over && !p.goal) {
      p.v = K.playLive(p.L, p.v.minute + 1);
      for (const x of p.v.fresh) {
        p.log.unshift(x);
        if (x.type === 'gol') { p.goal = { ...x, left: GOAL }; p.t = p.v.minute; }
      }
      if (p.v.fresh.length) p.fresh = p.v.fresh;
    }
  }
  // Mexe só no que mudou: refazer a tela a cada minuto custaria o quadro.
  function patch(p) {
    const s = $('.vivo-placar');
    if (!s || p.goal) return;
    s.querySelector('.vivo-gols').textContent = `${p.v.score[0]} × ${p.v.score[1]}`; s.querySelector('.vivo-relogio').textContent = clock(p);
    if (p.fresh) { $('.vivo-lances').insertAdjacentHTML('afterbegin', p.fresh.slice().reverse().map(line).join('')); $('.vivo-lances').scrollTop = 0; }
    const on = p.v.on[p.v.mine], sig = on.map((x) => x.id + x.off + x.yellow).join();
    if (sig !== p.sig) { p.sig = sig; $('.vivo-campo').innerHTML = board(p); } else $('.vivo-campo').querySelectorAll('.folego').forEach((el, i) => { const k = on.filter((x) => !x.off)[i]; if (k) { el.style.setProperty('--k', (k.energy / 100).toFixed(2)); el.classList.toggle('folego-baixo', k.energy < 35); } });
    p.fresh = null;
  }

  function end(p) {
    if (p.closed) return;
    p.closed = true;
    const out = K.closeLive(run.c, p.L);
    if (!out.ok) { flow.toast(out.message, { type: 'erro' }); run.step(); return; }
    (p.onEnd || run.result)(out);
  }

  run.screen('car-aovivo', {
    music: 'fora',
    enter: (p, back) => {
      if (back) { p.v = { ...K.liveView(p.L), fresh: [] }; p.sig = ''; return; }
      const s = K.now(run.c);
      p.fx = s.fixture; p.L = K.openLive(run.c); p.log = []; p.slips = []; p.t = 0; p.goal = null; p.closed = false;
      p.sides = [p.fx.home, p.fx.away].map((x, i) => ({ team: teamOf(x.id), formation: s.sides[i].formation }));
      p.v = K.playLive(p.L, 0); p.log.unshift(...p.v.fresh.slice().reverse()); p.source = liveSource(run, p);
    },
    render: (p) => {
      const v = p.v, [a, b] = p.sides.map((x) => x.team), boss = run.mode === 'manager', i = planAt({ ...NEUTRAL, ...v.tactics }), g = p.goal;
      if (g) {
        const t = p.sides[g.team].team, who = run.c.players[g.id];
        return `<section class="tela tela-gol"><div class="gol-placar papel">${crest(a, 60)}<b class="num">${g.score[0]} × ${g.score[1]}</b>${crest(b, 60)}</div><div class="gol-quem"><b>${esc(who ? who.name : t.name)}</b><span>${g.min} minutos${g.assist ? `, passe de ${esc((run.c.players[g.assist] || {}).name || g.assist)}` : ''}</span></div></section>`;
      }
      return `<section class="tela tela-aovivo"><header class="vivo-placar">${crest(a, 120)}<div class="vivo-meio papel"><span>${esc(p.fx.derby || p.fx.comp.name)}</span><b class="vivo-gols num">${v.score[0]} × ${v.score[1]}</b><span class="vivo-relogio num">${clock(p)}</span></div>${crest(b, 120)}</header>
        <div class="vivo-corpo"><div class="vivo-sumula papel"><h3 class="secao">Súmula</h3><ol class="vivo-lances" data-scroll="lances">${p.log.map(line).join('')}</ol></div>
        <div class="vivo-campo">${board(p)}</div>
        <div class="vivo-banco papel"><div data-group="controles">${v.over ? button({ id: 'end', act: 'end', label: 'Ver o pós-jogo', strong: true, first: true }) : button({ id: 'skip', act: 'end', label: 'Ir para o fim', strong: true, ok: 'Pular' })}
          ${selector({ id: 'speed', label: 'Ritmo', value: SPEEDS[speed][0], at: speed, count: SPEEDS.length, first: !v.over })}
          ${boss ? selector({ id: 'plan', label: 'Jogar', value: i < 0 ? 'Do seu jeito' : plans[i][1].label, at: i, count: plans.length }) + button({ id: 'subs', act: 'subs', label: 'Trocar jogador', sub: v.subs ? `restam ${plural(v.subs, 'troca', 'trocas')}` : 'sem trocas', off: v.over ? 'O jogo acabou.' : v.subs ? null : 'As cinco trocas já foram usadas.' }) : ''}</div>
          <p class="vivo-legenda">As barrinhas são o fôlego de cada um${run.c.me ? '. Você está marcado' : ''}.</p></div></div></section>`;
    },
    tick: (dt, p) => {
      if (p.closed || (flow.wipe && !flow.wipe.done) || flow.modals.length) return;
      if (p.goal) { if ((p.goal.left -= dt) > 0) return; p.goal = null; p.fresh = null; p.sig = ''; flow.refresh(); return; }
      if (p.v.over) return;
      p.t = Math.min(90, p.t + Math.min(dt, 0.1) * SPEEDS[speed][1]);
      if (Math.floor(p.t) <= p.v.minute) return;
      play(p, Math.floor(p.t));
      if (p.goal) { flow.play('match'); flow.refresh(); } else if (p.v.over) { p.fresh = null; flow.refresh(); } else patch(p);
    },
    adjust: (key, dir, p) => {
      if (key === 'speed') speed = Math.min(SPEEDS.length - 1, Math.max(0, speed + dir));
      else { const i = planAt({ ...NEUTRAL, ...p.v.tactics }), n = plans.length; K.tacticsLive(p.L, plans[i < 0 ? 0 : (i + dir + n) % n][1].tactics); p.v = { ...K.liveView(p.L), fresh: [] }; }
    },
    act: { end: (_, p) => end(p), subs: (_, p) => flow.go('time', { source: p.source }) },
    // No gol, qualquer confirmação volta para o jogo; fora dele, Start resolve tudo.
    start: (p) => { if (p.goal) p.goal.left = 0; else end(p); }, startLabel: 'Ir para o fim',
    hints: (p, el, base) => (p.goal ? base.map((h) => (h.act === '__start' ? { ...h, label: 'Voltar ao jogo' } : h)) : base),
    back: false,
    theme: (p) => (p.goal ? p.sides[p.goal.team].team : p.sides[p.v.mine].team),
    scene: (p) => {
      const g = p.goal, slim = (t) => ({ id: t.id, name: t.name, kit: t.kit });
      if (!g) return { print: { kind: 'duelo', a: slim(p.sides[0].team), b: slim(p.sides[1].team), box: [0.045, 0.24], w: 0.25 } };
      const x = run.c.players[g.id], t = p.sides[g.team].team;
      return { print: { kind: 'letras', lines: g.team === p.v.mine ? ['GOL'] : ['GOL', 'DELES'], box: [0.042, 0.06, 0.958, 0.9] }, models: x ? [{ look: x.look, kit: t.kit, gk: x.pos === 'GOL', number: x.num, name: x.name, height: x.height, foot: x.foot, pose: 'comemora', celebration: x.celebration }] : [], view: 'corpo', side: 0.12, cut: false };
    },
  });
}
