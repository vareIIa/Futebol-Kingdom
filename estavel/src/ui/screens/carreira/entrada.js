// A porta da carreira: as seis vagas, "Continuar" no menu principal e o começo de uma
// carreira nova (jogador ou técnico → quem é ele → a ficha de inscrição com as regras).
//
//   continuar   abre a última carreira direto na parada dela
//   carreira    as vagas. params.craque: personagem recém-criado que quer começar
//   car-modo · car-quem · car-regras   o começo. params: { slot, mode, craque | manager }
import { esc, nav, button, selector, photo, carteirinha, nameLines } from '../../kit.js';
import { themeOf, themeVars, GAME_INKS } from '../../theme.js';
import { Signing } from '../../assinar.js';
import { optionOf } from '../../setup.js';
import { listCraques, lastCraque, useCraque, shirtName, fullName, positionOf, styleOf, isFull } from '../../../data/craques.js';
import { lookFromSeed } from '../../../data/looks.js';
import { openCreator } from '../craque/index.js';
import { doll as craqueDoll, meters, footName } from '../craque/carta.js';
import { teamOf, plural, longName, narrow } from './pecas.js';
import { armario, quadro } from './cenario.js';

const MODE = { player: 'Jogador', manager: 'Técnico' };
// Os dois cartazes do começo não são de clube nenhum: tintas do jogo, uma para cada lado.
const POSTER = [
  { id: 'cartaz-jogador', name: 'Jogador', kit: { shirt: GAME_INKS[0], shorts: 0x15181c, socks: GAME_INKS[0], trim: GAME_INKS[1] } },
  { id: 'cartaz-tecnico', name: 'Técnico', kit: { shirt: 0x15181c, shorts: 0x15181c, socks: 0x15181c, trim: GAME_INKS[2] } },
];
const CONTROL = [['jogador', 'Só ele', 'A bola só chega se você pedir. É a carreira pelos olhos dele.'], ['time', 'O time todo', 'Você controla quem está com a bola, como na partida rápida.']];
const SIGN = [0.15, 1.05], HIT = 1.35, DONE = 1.9; // s: assinatura, carimbo e partida

export function registerEntrada(flow, app, run) {
  const { K } = run;
  const saves = () => K.listSaves();
  const last = () => saves().filter((s) => !s.empty).sort((a, b) => b.savedAt - a.savedAt)[0] || null;
  const kitOf = (s) => (s.clubId ? teamOf(s.clubId).kit : undefined);
  const figure = (s, more = {}) => ({ look: s.mode === 'manager' ? { ...s.look, outfit: 'agasalho' } : s.look, kit: kitOf(s), number: s.number || 10, gk: false, name: s.name, height: s.height || 1.8, foot: s.foot || 'R', pose: 'bracos_cruzados', ...more });
  const where = (s) => (s.over ? 'Carreira encerrada' : s.week ? `${s.year}, semana ${s.week}${s.tablePos ? `, ${s.tablePos}º na liga` : ''}` : 'Dia de peneira');

  function load(slot) {
    const r = K.loadCareer(slot);
    if (r.ok) run.open(r.career, slot);
    else flow.toast(r.message, { type: 'erro', seconds: 5 });
    return r.ok;
  }

  // ---------- continuar (menu principal) ----------

  flow.add('continuar', {
    entry: () => { const s = last(); return s && !s.over ? { desc: `${s.name}, ${s.clubName || 'sem clube'}. ${where(s)}.`, theme: s.clubId ? teamOf(s.clubId) : null, models: [figure(s)] } : null; },
    enter: () => { const s = last(); if (!s || !load(s.slot)) flow.replace('carreira'); },
    render: () => '',
  });

  // ---------- as seis vagas ----------

  // Carteirinha de bolso: foto, nome, duas linhas e o número. Serve às vagas e aos craques.
  const card = ({ team, face, name, lines, number = '', seal = '', first, on, ...o }) => `<button type="button" class="vaga papel" style="${themeVars(themeOf(team || POSTER[0]))}"${nav({ first, ...o })}>
    ${photo(face, { w: 6.6 })}<span class="vaga-texto"><b>${esc(name)}</b>${lines.map((l) => `<small>${esc(l)}</small>`).join('')}</span>${number ? `<i class="num">${esc(number)}</i>` : ''}${seal ? `<em>${esc(seal)}</em>` : ''}</button>`;
  const slotCard = (s, first) => (s.empty
    ? `<button type="button" class="vaga vaga-livre"${nav({ id: `vaga:${s.slot}`, act: 'open', ok: 'Começar uma carreira', first, data: { slot: s.slot } })}><b>Vaga ${s.slot}</b><small>Começar uma carreira</small></button>`
    : card({ id: `vaga:${s.slot}`, act: 'open', ok: s.over ? 'Rever' : 'Continuar', first, data: { slot: s.slot }, team: s.clubId && teamOf(s.clubId), face: { look: figure(s).look, kit: kitOf(s), number: s.number || 10 }, name: s.name,
      lines: [`${MODE[s.mode]}, ${s.clubName || 'sem clube'}`, where(s), s.titles ? plural(s.titles, 'taça', 'taças') : s.seasons ? plural(s.seasons + 1, 'temporada', 'temporadas') : 'Primeira temporada'], number: s.number || '', seal: s.over ? 'Encerrada' : '' }));

  const start = (p, slot) => {
    if (!slot) { flow.toast('As seis vagas estão cheias. Apague uma carreira para começar outra.', { type: 'erro', seconds: 5 }); return; }
    if (p.craque) flow.go('car-regras', { slot, mode: 'player', craque: p.craque });
    else flow.go('car-modo', { slot });
  };
  const remove = async (slot) => {
    const s = saves()[slot - 1];
    if (!(await flow.confirm({ title: 'Apagar carreira?', text: `${s.name}, ${s.clubName || 'sem clube'}, ${s.year}. Não dá para recuperar.`, ok: 'Apagar', cancel: 'Manter', danger: true }))) return;
    K.deleteSave(slot); flow.draw(`vaga:${slot}`); flow.dress();
    flow.toast('Carreira apagada. A vaga está livre.', { type: 'ok' });
  };
  const pick = (p) => { const s = saves()[(p.at || 1) - 1]; return s && !s.empty ? s : null; };

  flow.add('carreira', {
    music: 'meio',
    // Sem nenhuma carreira não há o que mostrar: vai direto ao começo.
    enter: (p) => {
      const l = last();
      if (!l) { if (p.craque) flow.replace('car-regras', { slot: 1, mode: 'player', craque: p.craque }); else flow.replace('car-modo', { slot: 1 }); return; }
      p.at = p.at || (p.craque ? K.freeSlot() : 0) || l.slot;
    },
    render: (p) => {
      const list = saves();
      return `<section class="tela tela-vagas"><div class="vagas-lado"><header class="tira papel"><b>Carreiras</b> ${p.craque ? `Escolha uma vaga livre para ${esc(shirtName(p.craque))}` : `${list.filter((s) => !s.empty).length} de 6`}</header>
        <div class="vagas" data-group="vagas" data-geo>${list.map((s) => slotCard(s, s.slot === p.at)).join('')}</div></div></section>`;
    },
    focus: (id, p) => { p.at = Number(id.split(':')[1]) || p.at; },
    act: { open: (el, p) => { const slot = Number(el.dataset.slot), s = saves()[slot - 1]; if (s.empty) start(p, slot); else load(slot); } },
    extra: (p, el) => {
      const slot = el && Number(el.dataset.slot), s = slot && saves()[slot - 1];
      return { ...(s && !s.empty ? { west: { label: 'Apagar', run: () => remove(slot) } } : {}), north: { label: 'Nova carreira', run: () => start(p, K.freeSlot()) } };
    },
    theme: (p) => { const s = pick(p); return s && s.clubId ? teamOf(s.clubId) : null; },
    scene: (p) => {
      const s = pick(p);
      if (s) return { print: { kind: 'letras', lines: nameLines(s.name, 2), box: [0.6, 0.07, 0.965, 0.6] }, models: [figure(s, { pose: s.mode === 'manager' ? 'bracos_cruzados' : 'bola_no_braco' })], view: 'corpo', side: 0.285, cut: false };
      return { print: { kind: 'letras', lines: ['VAGA', 'LIVRE'], box: [0.6, 0.07, 0.965, 0.9] } };
    },
  });

  // ---------- jogador ou técnico ----------

  const sample = () => {
    const c = lastCraque(), look = c ? c.look : { seed: 41 };
    return [{ look, kit: POSTER[0].kit, number: c ? c.number : 10, height: c ? c.height : 1.8, pose: 'bola_no_braco' }, { look: { ...lookFromSeed(32, { age: 56 }), outfit: 'agasalho' }, kit: POSTER[1].kit, height: 1.82, pose: 'bracos_cruzados' }];
  };
  const TEXT = [['player', 'Da peneira à despedida', 'Um personagem, uma camisa de cada vez. Você vive a vida dele dentro e fora do campo.'], ['manager', 'Um clube nas suas mãos', 'Elenco, mercado, tática e a diretoria no pescoço. Quem joga são eles, quem responde é você.']];
  flow.add('car-modo', {
    music: 'meio',
    enter: (p) => { p.at = p.at || 'player'; },
    render: (p) => `<section class="tela tela-modo" data-group="modo" data-geo>${TEXT.map(([id, label, text]) => `<button type="button" class="modo-lado"${nav({ id, act: 'pick', ok: `Ser ${MODE[id].toLowerCase()}`, first: id === p.at })}><b>${label}</b><span>${text}</span></button>`).join('')}</section>`,
    focus: (id, p) => { p.at = id; },
    act: { pick: (el, p) => choose(p, el.dataset.nav) },
    theme: () => null,
    scene: (p) => {
      const on = p.at === 'manager' ? 1 : 0, M = sample();
      return { print: { kind: 'duelo', a: POSTER[0], b: POSTER[1], box: narrow() ? [0.07, 0.4] : [0.035, 0.175], w: 0.38 }, models: M.map((m, i) => ({ ...m, x: i ? 0.48 : -0.48, z: i === on ? 0.25 : -0.25, yaw: i ? -0.5 : 0.5 })), view: 'duelo', side: 'center', ...(narrow() ? { up: 0.05, zoom: 1.1 } : { up: -0.045, zoom: 0.9 }), cut: false,
        props: narrow() ? [] : [...armario(POSTER[0], [], { x: -1.42, z: -0.95, yaw: 0.3 }), quadro({ x: 1.42, z: -0.75, yaw: -0.42 })] };
    },
  });
  function choose(p, mode) {
    if (mode === 'player' && listCraques().length) { flow.go('car-quem', { slot: p.slot }); return; }
    create(p.slot, mode);
  }
  const create = (slot, mode, replace = false) => openCreator(flow, {
    kind: mode === 'manager' ? 'tecnico' : 'jogador', replace,
    onDone: (c) => flow.reset('car-regras', { slot, mode, ...(mode === 'manager' ? { manager: c } : { craque: c }) }, ['main', { name: 'car-modo', params: { slot, at: mode } }]),
  });

  // ---------- quem ele é ----------

  const chosen = (p) => listCraques().find((c) => c.id === p.id) || lastCraque();
  flow.add('car-quem', {
    music: 'meio',
    enter: (p) => { const c = chosen(p); if (c) p.id = c.id; else flow.replace('car-modo', { slot: p.slot }); },
    render: (p) => {
      const list = listCraques();
      return `<section class="tela tela-vagas"><div class="vagas-lado"><header class="tira papel"><b>Quem vai à peneira?</b></header>
        <div class="vagas" data-group="vagas" data-geo>${list.map((c) => card({ id: `craque:${c.id}`, act: 'pick', ok: 'Levar à peneira', first: c.id === p.id, team: teamOf(c.club), face: { look: c.look, kit: teamOf(c.club) && teamOf(c.club).kit, number: c.number }, name: shirtName(c), lines: [(positionOf(c.pos) || {}).label || '', `${footName(c.foot)}, ${meters(c.height)}`], number: c.number })).join('')}
          <button type="button" class="vaga vaga-livre"${nav({ id: 'novo', act: 'create', ok: 'Criar' })}><b>Outro garoto</b><small>Criar um personagem novo</small></button></div></div></section>`;
    },
    focus: (id, p) => { const [k, v] = id.split(':'); if (k === 'craque') p.id = v; },
    act: {
      pick: (_, p) => { useCraque(p.id); flow.go('car-regras', { slot: p.slot, mode: 'player', craque: chosen(p) }); },
      create: (_, p) => { if (isFull()) flow.toast('Seu álbum está cheio. Apague um craque em "Meu craque" para criar outro.', { type: 'erro', seconds: 5 }); else create(p.slot, 'player'); },
    },
    theme: (p) => { const c = chosen(p); return c ? teamOf(c.club) : null; },
    scene: (p) => { const c = chosen(p); return c ? { print: { kind: 'letras', lines: nameLines(shirtName(c), 2), box: [0.6, 0.07, 0.965, 0.6] }, models: [craqueDoll(c, { pose: 'maos_cintura' })], view: 'corpo', side: 0.285, cut: false } : {}; },
  });

  // ---------- a ficha de inscrição ----------

  const values = (key) => optionOf(key).values;
  function rules(p) {
    const row = (key, label) => { const list = key === 'control' ? CONTROL : values(key), i = Math.max(0, list.findIndex(([v]) => v === p.rules[key])); return selector({ id: key, label, value: list[i][1], at: i, count: list.length, desc: list[i][2], first: key === 'difficulty' && !p.done }); };
    return row('difficulty', 'Dificuldade') + row('duration', 'Tempo de cada partida') + (p.mode === 'player' ? row('control', 'Quem você controla') : '');
  }
  const paper = (p) => {
    const x = p.craque || p.manager, P = positionOf(x.pos), S = P && styleOf(x.pos, x.style);
    return carteirinha({ player: { look: x.look, number: x.number || 10, kit: teamOf('coletes').kit }, title: MODE[p.mode], name: shirtName(x), cls: longName(shirtName(x)), number: p.craque ? x.number : null, w: 31, sign: p.signing ? fullName(x) || true : false, seal: p.signing ? { center: 'INSCRITO' } : null,
      fields: p.craque ? [['Posição', P ? P.label : ''], ['Pé', footName(x.foot)], ['Estilo', S ? S.label : ''], ['Altura', meters(x.height)]] : [['Nome', fullName(x)], ['Função', 'Técnico'], ['Clube', ''], ['Categoria', 'Profissional']] });
  };
  function begin(p) {
    if (p.mode === 'manager') {
      p.seed = p.seed || K.newSeed();
      flow.go('car-clubes', { seed: p.seed, manager: p.manager, onPick: (clubId) => run.open(K.newCareer({ mode: 'manager', seed: p.seed, manager: p.manager, clubId, options: p.rules }), p.slot) });
      return;
    }
    p.t = 0; p.signing = new Signing({ sign: SIGN, hit: HIT, flow, shake: [flow.box], onHit: () => app.input.rumble(180, 0.9, 0.4) });
    flow.draw(null);
  }
  const enter = (p) => { if (p.gone) return; p.gone = true; run.open(K.newCareer({ mode: 'player', player: p.craque, options: p.rules }), p.slot); };
  flow.add('car-regras', {
    enter: (p) => { p.rules = p.rules || { difficulty: app.setup.difficulty, duration: app.setup.duration, control: 'jogador' }; p.signing = null; p.gone = false; },
    leave: (p) => { if (p.signing) p.signing.rest(); },
    get any() { return flow.cur === 'car-regras' && flow.params.signing ? enter : undefined; },
    render: (p) => `<section class="tela tela-inscricao"><div></div><article class="folha papel"><header><h2>Ficha de inscrição</h2><span>${p.mode === 'player' ? 'Peneira aberta do Bairro Novo' : 'Curso de treinadores, turma única'}</span></header>
      <div class="inscricao-carta">${paper(p)}</div><div data-group="regras">${rules(p)}</div><p class="descricao" data-describe></p>
      ${button({ id: 'go', act: 'go', label: p.mode === 'player' ? 'Assinar e ir à peneira' : 'Escolher o clube', strong: true, ok: 'Começar', cls: 'botao-cheio' })}</article></section>`,
    adjust: (key, dir, p) => { const list = (key === 'control' ? CONTROL : values(key)).map(([v]) => v), i = list.indexOf(p.rules[key]); p.rules[key] = list[Math.max(0, Math.min(list.length - 1, i + dir))]; },
    act: { go: (_, p) => begin(p) }, start: begin, startLabel: 'Começar',
    mount: (p, el) => { if (p.signing) p.signing.bind(el); },
    tick: (dt, p) => { if (!p.signing || p.gone) return; p.signing.at(p.t += Math.min(dt, 0.05)); if (p.t >= DONE) enter(p); },
    theme: () => null,
    scene: (p) => {
      const x = p.craque || p.manager;
      return { print: { kind: 'letras', lines: nameLines(shirtName(x), 2), box: [0.042, 0.08, 0.42, 0.6] }, models: [craqueDoll(x, { club: p.craque ? x.club : undefined, pose: p.mode === 'player' ? 'bola_no_braco' : 'bracos_cruzados' })], view: 'corpo', side: -0.26, cut: false };
    },
  });
}
