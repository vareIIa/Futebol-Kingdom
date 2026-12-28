// O time na prancheta: os onze desenhados no campo, o banco e a tática. A mesma tela
// serve à partida em andamento (pausa e intervalo) e à carreira antes do jogo; o que
// muda é a fonte dos dados, um objeto com esta forma:
//
//   flow.go('time', { source })
//
//   read() → {
//     team, formation, tactics: { mentality -1..1, press, line, width 0..1 }, locked: '' | motivo,
//     slots: [{ id, x, z, pos, name, number, value, energy 0..1, gk, me, captain, yellow, red, hurt, tag, note, off }],
//     bench: [{ id, pos, name, number, value, energy, gk, note, off }], benchTitle, benchInfo,
//     rest:  [ igual ao banco ], restTitle        // opcional: quem está fora da lista
//     paper: [{ out, in, state }], paperInfo      // opcional: a papeleta de substituição
//     issues: [texto]                             // opcional
//   }
//   x e z: lugar na formação, na escala de sim/squad.js. value: nota, já em texto.
//   swap(a, b), sub(vaga, reserva), trade(a, b)  → '' ou o motivo de não poder
//   setFormation(nome), setTactics(parcial)       → '' ou o motivo
//   commit() ao sair da tela · undo · auto() · armband(vaga)   opcionais
//   plans: [{ id, label, desc, tactics }]          estilos prontos (sem eles, PLANS)
import { selector, item, describe, kitArt, esc, nav } from '../kit.js';
import { FORMATION_NAMES, step } from '../setup.js';
import { notasDe, perfilDe } from '../../sim/attributes.js';

export const POS_NAME = { GOL: 'Goleiro', ZAG: 'Zagueiro', LD: 'Lateral-direito', LE: 'Lateral-esquerdo', VOL: 'Volante', MC: 'Meia', MEI: 'Meia-atacante', PD: 'Ponta-direita', PE: 'Ponta-esquerda', ATA: 'Centroavante' };
const LINE = { GOL: 0, ZAG: 1, LD: 1, LE: 1, VOL: 2, MC: 2, MEI: 2, PD: 3, PE: 3, ATA: 3 }; // setor, para sugerir o reserva

// Cada medida da tática em cinco passos, com nome de gente.
const DIALS = [
  { key: 'mentality', label: 'Postura', at: [-1, -0.5, 0, 0.5, 1], names: ['Segurar o jogo', 'Com cautela', 'Equilibrada', 'Buscar o gol', 'Partir para cima'], desc: ['Quase ninguém passa da bola: passe para trás e relógio correndo.', 'Só sobe quem tem cobertura.', 'Ataca e volta na mesma medida.', 'Mais gente na frente da linha da bola.', 'Todo mundo no ataque. Atrás fica no mano a mano.'] },
  { key: 'press', label: 'Marcação', at: [0, 0.25, 0.5, 0.75, 1], names: ['Esperar atrás', 'Dar espaço', 'Normal', 'Apertar', 'Sufocar a saída'], desc: ['Deixa o adversário tocar e fecha a porta da área.', 'Começa a apertar perto do meio-campo.', 'Um vai na bola e os outros fecham os passes.', 'Dois vão na bola assim que ela é perdida.', 'Marca a saída de bola deles. Gasta muito fôlego.'] },
  { key: 'line', label: 'Linha de zaga', at: [0, 0.25, 0.5, 0.75, 1], names: ['Na área', 'Recuada', 'Normal', 'Adiantada', 'No meio-campo'], desc: ['Ninguém corre nas costas, mas o adversário chega perto.', 'Protege contra ponta veloz.', 'Acompanha a bola sem se expor.', 'Encurta o campo e deixa atacante impedido.', 'O goleiro fica sozinho com o campo às costas da zaga.'] },
  { key: 'width', label: 'Largura', at: [0, 0.25, 0.5, 0.75, 1], names: ['Pelo meio', 'Mais fechada', 'Normal', 'Mais aberta', 'Pelas pontas'], desc: ['Todos perto para tabelar por dentro.', 'Passe curto e jogadores juntos.', 'Usa o campo como a jogada pedir.', 'Abre o jogo para os lados.', 'Pontas na linha lateral e cruzamento na área.'] },
];
const PLANS = [
  { id: 'retranca', label: 'Retranca', desc: 'Linha baixa, time junto e passe sem pressa.', tactics: { mentality: -1, press: 0.25, line: 0.25, width: 0.25 } },
  { id: 'contra', label: 'Contra-ataque', desc: 'Espera atrás e abre o campo quando rouba a bola.', tactics: { mentality: -0.5, press: 0.25, line: 0.25, width: 0.75 } },
  { id: 'equilibrado', label: 'Equilibrado', desc: 'Tudo no meio-termo.', tactics: { mentality: 0, press: 0.5, line: 0.5, width: 0.5 } },
  { id: 'pressao', label: 'Pressão alta', desc: 'Marca no campo do adversário e corre o risco nas costas.', tactics: { mentality: 0.5, press: 1, line: 0.75, width: 0.5 } },
  { id: 'tudo', label: 'Tudo no ataque', desc: 'Gente na área e pontas abertos, para virar o placar.', tactics: { mentality: 1, press: 0.75, line: 0.75, width: 0.75 } },
];
const NEUTRAL = { mentality: 0, press: 0.5, line: 0.5, width: 0.5 };
const nearest = (list, v) => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b] - v) ? i : b), 0);
const samePlan = (p, t) => Object.keys(NEUTRAL).every((k) => Math.abs(p.tactics[k] - (t[k] ?? NEUTRAL[k])) < 1e-6);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- o campo ----------

// Em metros, com o time atacando para cima: 36 para cada lado do meio e do gol da
// casa até 30 além da linha do meio, com a formação escrita no espaço que sobra em cima.
const VIEW = { w: 72, top: -30, h: 86 };
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// Onde a peça fica com a tática de agora: o desenho mostra o que se está mudando.
function spot(s, t) {
  const m = t.mentality ?? 0, line = ((t.line ?? 0.5) - 0.5) * 2, wide = ((t.width ?? 0.5) - 0.5) * 2;
  const back = s.x < -0.5 ? 1 : s.x < -0.3 ? 0.55 : 0.2; // a linha de zaga puxa mais quem está atrás
  const x = s.gk ? s.x : s.x + 0.05 * m + 0.075 * line * back;
  const z = s.z * (1 + 0.14 * wide);
  return { left: ((clamp(z, -0.92, 0.92) * 34 + VIEW.w / 2) / VIEW.w) * 100, top: ((clamp(-x * 52.5, -17, 48) - VIEW.top) / VIEW.h) * 100 };
}

function pitchArt(t, slots) {
  const def = slots.filter((s) => !s.gk && s.x < -0.5), top = def.length ? Math.min(...def.map((s) => spot(s, t).top)) : 60;
  const line = VIEW.top + (top / 100) * VIEW.h - 4.2, press = 20 - 36 * (t.press ?? 0.5), side = 25.5 * (1 + 0.14 * ((t.width ?? 0.5) - 0.5) * 2);
  return `<svg class="campo-linhas" viewBox="${-VIEW.w / 2} ${VIEW.top} ${VIEW.w} ${VIEW.h}" aria-hidden="true">
    <defs><pattern id="hachura" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.2" stroke-width=".7"/></pattern></defs>
    <g class="ver ver-press"><rect x="-34" y="${press}" width="68" height="${52.5 - press}" fill="url(#hachura)"/><path d="M-34 ${press}H34"/></g>
    <path d="M-34 ${VIEW.top - 30}V52.5H34V${VIEW.top - 30}M-34 0H34M-20.15 52.5V36H20.15V52.5M-9.15 52.5V47H9.15V52.5M-7.3 36A9.15 9.15 0 0 1 7.3 36M-3.66 52.5V54.4H3.66V52.5"/><circle r="9.15"/><circle r=".5" fill="currentColor"/><circle cy="41.5" r=".5" fill="currentColor"/>
    <g class="ver ver-line"><path d="M-34 ${line}H34" stroke-dasharray="2.4 1.5"/></g>
    <g class="ver ver-width"><path d="M${-side} ${VIEW.top + 2}V50M${side} ${VIEW.top + 2}V50" stroke-dasharray="2.4 1.5"/></g></svg>`;
}

// Nome e sobrenome não cabem embaixo da camisa: U. Marinho.
const short = (name) => { const w = String(name || '').split(' '); return w.length > 1 && name.length > 11 ? `${w[0][0]}. ${w[w.length - 1]}` : name; };

const bar = (k) => `<i class="folego${k < 0.35 ? ' folego-baixo' : ''}" style="--k:${clamp(k, 0, 1).toFixed(2)}"><i></i></i>`;

// Uma peça da prancheta: camisa, nome, fôlego e o que o juiz já anotou.
function piece(s, kit, t, { held = null, lock = true, first = null, active = false } = {}) {
  const at = spot(s, t), on = held && held.kind === 'slot' && held.id === s.id;
  const flags = `${s.yellow ? '<i class="cartao"></i>' : ''}${s.red ? '<i class="cartao cartao-v"></i>' : ''}${s.hurt ? '<i class="lesao"></i>' : ''}`;
  const tag = on ? 'Sai' : s.tag || (s.me ? 'Você' : s.captain ? 'Capitão' : '');
  const cls = `class="peca${on ? ' peca-na-mao' : ''}${s.red ? ' peca-fora' : ''}" style="left:${at.left.toFixed(2)}%;top:${at.top.toFixed(2)}%"`, tagName = active ? 'button' : 'div';
  const focus = active ? nav({ id: `s:${s.id}`, act: lock ? null : 'pick', first: s === first, off: s.off, ok: on ? 'Desistir' : held ? (held.kind === 'slot' ? 'Trocar de lugar' : 'Tirar este') : 'Trocar', data: { desc: s.note } }) : '';
  return `<${tagName}${active ? ' type="button"' : ''} ${cls}${focus}>
    <span class="peca-camisa">${kitArt(kit, { h: 3.7, number: s.number ?? '', gk: s.gk, shirt: true })}${flags ? `<span class="peca-sinais">${flags}</span>` : ''}${s.value ? `<b class="peca-nota">${esc(s.value)}</b>` : ''}${tag ? `<em>${esc(tag)}</em>` : ''}</span>
    <span class="peca-nome">${esc(short(s.name))}</span>${s.energy != null && !s.red ? bar(s.energy) : ''}</${tagName}>`;
}

// A prancheta inteira: a formação em letra de cartaz, o campo e as peças. R é o objeto
// de read(). Sem active é só desenho (nada recebe foco), para outras telas mostrarem o
// time; ocupa a altura e a largura que o elemento tiver.
export const boardArt = (R, opt = {}) => `<div class="prancha"><span class="caber prancha-letra" data-fit="19" data-fit-max="19">${esc(R.formation)}</span>
  <div class="campo-mesa" data-group="campo" data-geo>${pitchArt(R.tactics, R.slots)}${R.slots.map((s) => piece(s, R.team.kit, R.tactics, opt)).join('')}</div></div>`;

function reserve(b, kit, held, kind, lock) {
  const on = held && held.kind === kind && held.id === b.id;
  return item({
    id: `${kind}:${b.id}`, act: lock ? null : 'pick', off: b.off, cls: `reserva${on ? ' reserva-na-mao' : ''}`, ok: on ? 'Desistir' : held && held.kind === 'slot' ? 'Pôr em campo' : 'Escolher',
    media: kitArt(kit, { h: 3, number: b.number ?? '', gk: b.gk, shirt: true }), title: b.name, sub: b.state || POS_NAME[b.pos] || '', data: { desc: b.note },
    end: `${b.energy != null ? bar(b.energy) : ''}${b.value ? `<b class="reserva-nota">${esc(b.value)}</b>` : ''}`,
  });
}

// A papeleta que vai para o quarto árbitro: quem sai e quem entra.
function slip(R, held) {
  const name = (k) => { const w = held && held.kind === k && (k === 'slot' ? R.slots : R.bench).find((x) => x.id === held.id); return w ? `<b>${esc(w.number ?? '')}</b> ${esc(w.name)}` : ''; };
  const rows = R.paper.map((r) => `<li><span>Sai</span><u>${esc(r.out)}</u><span>Entra</span><u>${esc(r.in)}</u><em>${esc(r.state)}</em></li>`);
  if (held || !rows.length) rows.push(`<li class="aberta"><span>Sai</span><u>${name('slot')}</u><span>Entra</span><u>${name('bench')}</u><em></em></li>`);
  return `<div class="papeleta"><header><b>Papeleta de substituição</b><span>${esc(R.paperInfo || '')}</span></header><ul>${rows.join('')}</ul></div>`;
}

// ---------- a tela ----------

export function registerTeam(flow, app) {
  const listOf = (R, kind) => (kind === 'slot' ? R.slots : kind === 'bench' ? R.bench : R.rest) || [];
  const hasBench = (R) => !!((R.bench && R.bench.length) || (R.rest && R.rest.length));
  const plansOf = (p) => p.source.plans || PLANS;
  const refuse = (why) => { if (why) flow.panel.onBlocked(why); return !!why; };

  const tactic = (R, p) => {
    const t = R.tactics, plans = plansOf(p), at = plans.findIndex((x) => samePlan(x, t)), plan = plans[at], lock = R.locked ? { adj: null } : {};
    return selector({ id: 'formation', label: 'Formação', value: R.formation, at: FORMATION_NAMES.indexOf(R.formation), count: FORMATION_NAMES.length, ...lock, first: true, desc: R.locked ? '' : 'Cada um vai para o lugar mais parecido com o que já fazia.' })
      + selector({ id: 'plan', label: 'Jeito de jogar', value: plan ? plan.label : 'Do seu jeito', at, count: plans.length, ...lock, desc: plan ? plan.desc : R.locked ? '' : 'Você ajustou por conta própria. Mudar aqui volta para um jeito pronto.' })
      + DIALS.map((d) => { const i = nearest(d.at, t[d.key] ?? NEUTRAL[d.key]); return selector({ id: d.key, label: d.label, value: d.names[i], at: i, count: 5, ...lock, desc: d.desc[i] }); }).join('');
  };
  const squad = (R, p) => {
    const kit = R.team.kit, lock = !!R.locked;
    return `${R.bench && R.bench.length ? `<div data-group="banco"><h3 class="secao">${esc(R.benchTitle || 'Banco')}<span>${esc(R.benchInfo || '')}</span></h3>${R.bench.map((b) => reserve(b, kit, p.held, 'bench', lock)).join('')}</div>` : ''}
      ${R.rest && R.rest.length ? `<div data-group="fora"><h3 class="secao">${esc(R.restTitle || 'Fora da lista')}</h3>${R.rest.map((b) => reserve(b, kit, p.held, 'rest', lock)).join('')}</div>` : ''}`;
  };

  // Escolher dois resolve tudo: titular e reserva é troca, dois titulares mudam de
  // lugar. A ordem não importa e escolher o mesmo de novo desiste.
  function pick(el, p) {
    const [k, ...raw] = el.dataset.nav.split(':'), kind = k === 's' ? 'slot' : k, R = p.data, h = p.held;
    const me = listOf(R, kind).find((x) => String(x.id) === raw.join(':')), at = { kind, id: me.id, gk: !!me.gk };
    let to = el.dataset.nav;
    if (h && h.kind === at.kind && h.id === at.id) p.held = null;
    else if (!h || (h.kind !== 'slot' && at.kind !== 'slot' && !p.source.trade)) {
      p.held = at;
      // No controle, quem escolheu o titular já cai no reserva da mesma posição.
      if (!h && at.kind === 'slot' && hasBench(R)) {
        p.tab = 'banco';
        const list = (R.bench || []).filter((b) => !b.off && !!b.gk === at.gk), b = list.find((x) => x.pos === me.pos) || list.find((x) => LINE[x.pos] === LINE[me.pos]) || list[0];
        if (b) to = `bench:${b.id}`;
      }
    } else {
      const S = p.source, slot = h.kind === 'slot' ? h : at.kind === 'slot' ? at : null, other = slot === h ? at : h;
      const why = h.gk !== at.gk ? 'Goleiro só troca com goleiro.' : h.kind === 'slot' && at.kind === 'slot' ? S.swap(h.id, at.id) : slot ? S.sub(slot.id, other.id) : S.trade(h, at);
      if (refuse(why)) return;
      p.held = null;
      to = slot ? `s:${slot.id}` : to;
    }
    flow.refresh();
    flow.panel.focusId(to);
  }

  flow.add('time', {
    enter: (p) => { p.source = p.source || matchSource(app, flow); p.held = null; p.pos = null; },
    leave: (p) => { if (p.source.commit) p.source.commit(); },
    tabs: (p) => {
      const R = (p.data = p.source.read());
      if (!hasBench(R)) { p.tab = 'tatica'; return null; }
      return { items: [{ id: 'banco', label: 'Escalação' }, { id: 'tatica', label: 'Tática' }], current: (p.tab = p.tab || 'banco') };
    },
    render: (p) => {
      const R = (p.data = p.source.read()), lock = !!R.locked;
      if (!hasBench(R)) p.tab = 'tatica';
      // Começa em quem mais precisa sair.
      const out = R.slots.filter((s) => !s.gk && !s.off), first = p.tab === 'banco' && out.reduce((a, s) => ((s.energy ?? 1) < (a.energy ?? 1) - 0.02 ? s : a), out[out.length - 1]);
      const head = hasBench(R) ? '<!--abas-->' : '<h3 class="secao time-so">Tática</h3>';
      const issues = [R.locked, ...(R.issues || [])].filter(Boolean).slice(0, 2).map((x) => `<p class="time-aviso">${esc(x)}</p>`).join('');
      return `<section class="tela tela-time${lock ? ' so-ver' : ''}">
        ${boardArt(R, { held: p.held, lock, first, active: true })}
        <div class="folha papel">${head}<div class="conteudo" data-scroll="time-${p.tab}">${p.tab === 'tatica' ? tactic(R, p) : squad(R, p)}</div>${issues}${describe()}${p.tab === 'banco' && R.paper && !lock ? slip(R, p.held) : ''}</div></section>`;
    },
    // As peças deslizam do lugar antigo para o novo (o HTML é refeito a cada mudança).
    mount: (p, el) => {
      const now = {};
      for (const e of el.querySelectorAll('.peca')) {
        const id = e.dataset.nav, a = p.pos && p.pos[id], b = (now[id] = { left: e.style.left, top: e.style.top });
        if (a && !calm.matches && (a.left !== b.left || a.top !== b.top)) e.animate([a, b], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
      }
      p.pos = now;
      show(p);
    },
    focus: (id, p) => { p.at = id; show(p); },
    act: { pick },
    adjust: (key, dir, p) => {
      const R = p.data, S = p.source;
      if (key === 'formation') { p.held = null; refuse(S.setFormation(step(FORMATION_NAMES, R.formation, dir))); return; }
      if (key === 'plan') {
        const plans = plansOf(p), i = plans.findIndex((x) => samePlan(x, R.tactics)), n = plans.length;
        refuse(S.setTactics({ ...plans[i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n].tactics }));
        return;
      }
      const d = DIALS.find((x) => x.key === key), i = nearest(d.at, R.tactics[key] ?? NEUTRAL[key]);
      refuse(S.setTactics({ [key]: d.at[clamp(i + dir, 0, 4)] }));
    },
    back: (p) => { if (!p.held) return true; p.held = null; flow.refresh(); return false; },
    extra: (p, el) => {
      const S = p.source, R = p.data, out = {}, id = el && el.dataset.nav.startsWith('s:') ? el.dataset.nav.slice(2) : null;
      if (!R || R.locked) return out;
      if (S.undo && S.undo.can()) out.west = { label: 'Desfazer trocas', run: () => { p.held = null; S.undo.run(); } };
      else if (S.armband && id !== null) out.west = { label: 'Dar a braçadeira', run: () => refuse(S.armband(id)) };
      if (S.auto) out.north = { label: 'Escalar os melhores', run: () => { p.held = null; refuse(S.auto()); } };
      return out;
    },
    hints: (p, el, base) => base.map((h) => (h.btn === 'back' ? { ...h, label: p.held ? 'Desistir' : p.source.undo && p.source.undo.can() ? 'Entregar a papeleta' : 'Voltar' } : h)),
    theme: (p) => (p.data || p.source.read()).team,
    scene: () => (app.inMatch() ? 'field' : null),
  });

  // Com uma medida da tática em foco, o campo desenha o que ela muda.
  function show(p) {
    const el = flow.box.querySelector('.campo-mesa');
    if (el) el.dataset.ver = p.tab === 'tatica' ? p.at || '' : '';
  }
}

// ---------- partida em andamento ----------

const pct = (k) => `${Math.round(clamp(k, 0, 1) * 100)}%`;
const comma = (v) => v.toFixed(1).replace('.', ',');

// O time do jogador na partida que está na tela. As trocas ficam na papeleta e só
// são entregues ao sair da tela: até lá dá para desistir sem gastar nenhuma.
export function matchSource(app, flow) {
  const M = () => app.session.match, draft = [];
  const lock = () => (app.session.spec.lock ? 'Quem escala é o treinador.' : '');
  const queued = () => (M().subQueue || []).filter((q) => q.team === 0);
  const full = (n, name) => `${n ?? ''} ${name}`.trim();

  const slotOf = (p) => {
    const m = M(), d = draft.find((x) => x.slot === p.slot), q = queued().find((x) => x.slot === p.slot), who = d && m.bench[0][d.bi].who;
    const now = m.ledger.now[p.id], pos = m.posOf(p), rate = m.ledger.rating(p), base = { id: p.slot, x: p.homeX, z: p.homeZ, pos, gk: p.role === 'GK' };
    if (who) return { ...base, name: who.name, number: who.number, energy: who.stamina ?? 1, tag: 'Entra', note: `${who.name} entra no lugar de ${m.nameOf(p)} (${POS_NAME[pos].toLowerCase()}).` };
    const goals = now && now.goals ? `${now.goals} ${now.goals === 1 ? 'gol' : 'gols'}` : '', me = !!m.lock && m.lock.slot === p.slot;
    const facts = [`Nota ${comma(rate)}`, `${pct(p.stamina)} de fôlego`, goals, p.hurt && 'machucado', p.yellow && 'tem cartão amarelo'].filter(Boolean).join(', ');
    return {
      ...base, name: m.nameOf(p), number: p.number ?? p.slot + 1, value: comma(rate), energy: p.stamina, me, yellow: !!p.yellow && !p.sentOff, red: p.sentOff, hurt: p.hurt, tag: q ? 'Vai sair' : '',
      off: p.sentOff ? 'Foi expulso: ninguém entra no lugar.' : null,
      note: p.sentOff ? `${m.nameOf(p)} foi expulso.` : `${POS_NAME[pos]}${perfilDe(p) ? `, ${perfilDe(p).toLowerCase()}` : ''} (${notasDe(p).slice(0, 3).map((n) => `${n.nome} ${n.nota}`).join(', ')}). ${facts}.`,
    };
  };

  return {
    read() {
      const m = M(), T = m.teams[0], left = m.subsLeft(0) - draft.length, line = m.players.slice(0, 11);
      const outName = (slot) => { const p = m.players[slot]; return full(p.number, m.nameOf(p)); }, inName = (bi) => { const w = m.bench[0][bi].who; return full(w.number, w.name); };
      const bench = m.bench[0].map((b, i) => {
        const d = draft.some((x) => x.bi === i), q = queued().some((x) => x.bi === i), w = b.who;
        return { id: i, pos: w.pos, name: w.name, number: w.number, value: w.ovr ? String(w.ovr) : '', energy: w.stamina ?? 1, gk: w.pos === 'GOL',
          state: b.used ? 'Já entrou' : d ? 'Na papeleta' : q ? 'Entra quando a bola parar' : '',
          off: b.used ? 'Já entrou na partida.' : null, note: `${POS_NAME[w.pos] || ''}${b.used ? '. Já entrou.' : `, ${pct(w.stamina ?? 1)} de fôlego.`}` };
      });
      return {
        team: T, formation: T.formation, tactics: { ...NEUTRAL, ...T.tactics }, locked: lock(), slots: line.map(slotOf), bench,
        benchInfo: lock() ? '' : left > 1 ? `Restam ${left} trocas` : left === 1 ? 'Resta uma troca' : 'Sem trocas',
        paper: [...queued().map((q) => ({ out: outName(q.slot), in: inName(q.bi), state: 'esperando a bola parar' })), ...draft.map((d) => ({ out: outName(d.slot), in: inName(d.bi), state: '' }))],
        paperInfo: draft.length ? 'Entregue ao sair desta tela' : '',
      };
    },
    swap: (a, b) => (M().swapSlots(0, a, b) ? '' : 'Esses dois não podem trocar de lugar.'),
    sub(slot, bi) {
      const m = M(), same = (x) => x.slot === slot || x.bi === bi, was = draft.slice();
      // Mudou de ideia sobre alguém já anotado: vale a última escolha.
      for (const q of queued().filter(same)) m.cancelSub(0, q.slot);
      draft.splice(0, draft.length, ...was.filter((d) => !same(d)));
      if (m.subsLeft(0) - draft.length <= 0) { draft.splice(0, draft.length, ...was); return 'Não sobrou nenhuma troca.'; }
      draft.push({ slot, bi });
      return '';
    },
    setFormation: (name) => (M().setFormation(0, name) ? '' : 'Agora não dá para mudar a formação.'),
    setTactics: (t) => { M().setTactics(0, t); return ''; },
    undo: {
      can: () => draft.length > 0 || queued().length > 0,
      run: () => { draft.length = 0; for (const q of queued()) M().cancelSub(0, q.slot); },
    },
    commit() {
      if (!draft.length) return;
      const m = M(), now = m.ballStopped();
      const n = draft.splice(0).filter((d) => m.substitute(0, d.slot, d.bi)).length;
      if (n) flow.toast(now ? (n === 1 ? 'Troca feita.' : `${n} trocas feitas.`) : n === 1 ? 'Ele entra quando a bola parar.' : 'Eles entram quando a bola parar.', { title: 'Papeleta entregue', type: 'ok' });
    },
  };
}

// ---------- carreira de técnico, antes do jogo ----------

// E: o módulo src/career/index.js (quem chama já o carregou) · c: a carreira aberta
// team: como o clube aparece nas telas ({ id, name, kit }) · saved(): gravar depois de mudar.
export function careerSource(E, c, { team, saved = () => {} } = {}) {
  const done = (r) => { if (r && r.ok === false) return r.message; saved(); return ''; };
  const ids = (list) => list.map((x) => (x && x.id ? x.id : x));
  const lineup = () => { const L = E.lineupView(c); return { slots: ids(L.slots.map((s) => s.player)), bench: ids(L.bench) }; };
  return {
    plans: Object.entries(E.STYLES).map(([id, s]) => ({ id, label: s.label, desc: '', tactics: s.tactics })),
    read() {
      const L = E.lineupView(c), all = new Map(E.squad(c).map((p) => [p.id, p]));
      const person = (id, extra) => {
        const p = all.get(id);
        const bad = p.injury ? `Machucado: volta em ${p.injury.weeks === 1 ? 'uma semana' : `${p.injury.weeks} semanas`}.` : p.suspended ? 'Suspenso.' : '';
        return { id, pos: p.pos, name: p.name, number: p.number, value: String(p.ovr), energy: p.energy / 100, gk: p.pos === 'GOL', hurt: !!p.injury, red: false,
          state: bad ? bad.replace(/[.:].*$/, '') : '', off: bad || null, note: `${POS_NAME[p.pos]}. Nota ${p.ovr}, ${p.energy}% de fôlego, forma ${comma(p.form)}.${bad ? ` ${bad}` : ''}`, ...extra };
      };
      return {
        team, formation: L.formation, tactics: { ...NEUTRAL, ...L.tactics }, locked: '',
        slots: L.slots.map((s) => {
          if (!s.player) return { id: `vaga${s.slot}`, x: s.x, z: s.z, pos: s.pos, name: 'Vaga aberta', gk: s.pos === 'GOL', note: `Falta um ${POS_NAME[s.pos].toLowerCase()}: escolha alguém do banco.` };
          const p = all.get(s.player), v = E.ovrFor(c, s.player, s.pos), out = p.pos !== s.pos;
          return { ...person(s.player), x: s.x, z: s.z, pos: s.pos, gk: s.pos === 'GOL', off: null, value: String(v), captain: L.captain === s.player,
            note: `${out ? `Improvisado de ${POS_NAME[s.pos].toLowerCase()}: nota ${v} aqui, ${p.ovr} na posição dele` : `${POS_NAME[s.pos]}. Nota ${v}`}, ${p.energy}% de fôlego, forma ${comma(p.form)}.` };
        }),
        bench: ids(L.bench).map((id) => person(id)), benchInfo: 'Até sete', rest: ids(L.out).map((id) => person(id)), restTitle: 'Fora da lista', issues: (L.issues || []).map((x) => x.text || x),
      };
    },
    swap(a, b) { const L = lineup(), i = L.slots.indexOf(a), j = L.slots.indexOf(b); [L.slots[i], L.slots[j]] = [L.slots[j], L.slots[i]]; return done(E.setLineup(c, L)); },
    // Quem sai fica com o lugar de quem entrou, no banco ou fora dele.
    sub(slot, id) {
      const L = lineup(), hole = /^vaga(\d+)$/.exec(slot), i = hole ? +hole[1] : L.slots.indexOf(slot), j = L.bench.indexOf(id);
      L.slots[i] = id;
      if (j >= 0) L.bench.splice(j, 1, ...(hole ? [] : [slot]));
      return done(E.setLineup(c, L));
    },
    trade(a, b) {
      const L = lineup(), i = L.bench.indexOf(a.id), j = L.bench.indexOf(b.id);
      if (i < 0 && j < 0) return 'Os dois estão fora da lista: escolha alguém do banco.';
      if (i >= 0 && j >= 0) [L.bench[i], L.bench[j]] = [L.bench[j], L.bench[i]]; else if (i >= 0) L.bench[i] = b.id; else L.bench[j] = a.id;
      return done(E.setLineup(c, L));
    },
    setFormation: (formation) => done(E.setLineup(c, { formation })),
    setTactics: (t) => { E.setTactics(c, t); return done(); },
    auto: () => done(E.setLineup(c, { auto: true })),
    armband: (id) => done(E.setLineup(c, { captain: id })),
  };
}
