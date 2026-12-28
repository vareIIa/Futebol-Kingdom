// A porta da carreira: as seis vagas, "Continuar" no menu principal e o começo de uma
// carreira nova (jogador ou técnico → quem é ele → a ficha de inscrição com as regras).
//
//   continuar   abre a última carreira direto na parada dela
//   carreira    as vagas. params.craque: personagem recém-criado que quer começar
//   car-modo · car-quem · car-regras   o começo. params: { slot, mode, craque | manager }
// A carreira em dupla não abre daqui: a vaga dela (ou "Jogar em dupla") abre a sala, e é a sala
// que chama dupla/index.js quando os dois assinam.
import { esc, nav, button, selector, photo, carteirinha, nameLines } from '../../kit.js';
import { themeOf, themeVars, GAME_INKS } from '../../theme.js';
import { Signing } from '../../assinar.js';
import { optionOf } from '../../setup.js';
import { listCraques, lastCraque, useCraque, shirtName, fullName, positionOf, styleOf, isFull } from '../../../data/craques.js';
import { lookFromSeed } from '../../../data/looks.js';
import { coracao } from '../../../data/clubes.js';
import { linhaCoracao, openCoracao } from '../clube/index.js';
import { openCreator } from '../craque/index.js';
import { doll as craqueDoll, meters, footName } from '../craque/carta.js';
import { abreCarreira } from '../online/index.js';
import { teamOf, plural, longName, narrow } from './pecas.js';
import { armario, quadro } from './cenario.js';

const MODE = { player: 'Jogador', manager: 'Técnico' };
// Os dois cartazes do começo não são de clube nenhum: tintas do jogo, uma para cada lado.
const POSTER = [
  { id: 'cartaz-jogador', name: 'Jogador', kit: { shirt: GAME_INKS[0], shorts: 0x15181c, socks: GAME_INKS[0], trim: GAME_INKS[1] } },
  { id: 'cartaz-tecnico', name: 'Técnico', kit: { shirt: 0x15181c, shorts: 0x15181c, socks: 0x15181c, trim: GAME_INKS[2] } },
];
const CONTROL = [['jogador', 'Só ele', 'A bola só chega se você pedir. É a carreira pelos olhos dele.'], ['time', 'O time todo', 'Você controla quem está com a bola, como na partida rápida.']];
// O começo do jogador (docs/terra-batida.md): o que a ficha diz de cada um.
const COMECO = [
  ['rua', 'Pela rua', 'Futsal e várzea no bairro, até o olheiro encher o caderno.'],
  ['peneira', 'Direto na peneira', 'Um jogo de teste e as propostas no mesmo dia.'],
];
const FICHA = { rua: ['Time do Bairro Novo', 'Assinar e ir para a rua'], peneira: ['Peneira aberta do Bairro Novo', 'Assinar e ir à peneira'], tecnico: ['Curso de treinadores, turma única', 'Escolher o clube'] };
const SIGN = [0.15, 1.05], HIT = 1.35, DONE = 1.9; // s: assinatura, carimbo e partida

export function registerEntrada(flow, app, run) {
  const { K } = run;
  const saves = () => K.listSaves();
  const last = () => saves().filter((s) => !s.empty).sort((a, b) => b.savedAt - a.savedAt)[0] || null;
  const kitOf = (s) => (s.clubId ? teamOf(s.clubId).kit : undefined);
  const figure = (s, more = {}) => ({ look: s.mode === 'manager' ? { ...s.look, outfit: 'agasalho' } : s.look, kit: kitOf(s), number: s.number || 10, gk: false, name: s.name, height: s.height || 1.8, foot: s.foot || 'R', pose: 'bracos_cruzados', ...more });
  const where = (s) => (s.over ? 'Carreira encerrada' : !s.clubId ? s.weekLabel : s.week ? `${s.year}, semana ${s.week}${s.tablePos ? `, ${s.tablePos}º na liga` : ''}` : 'Dia de peneira'); // sem clube: no bairro ou na peneira

  // Os bonecos de uma vaga: um, ou os dois da dupla.
  const figures = (s, more = {}) => (s.dupla ? [figure(s, { ...more, x: -0.42, yaw: 0.24 }), figure({ ...s, ...s.ele }, { x: 0.42, z: -0.2, yaw: -0.24 })] : [figure(s, more)]);
  const nome = (s) => (s.dupla ? `${s.name} e ${s.ele.name}` : s.name);

  function load(slot) {
    const s = saves()[slot - 1];
    if (s.dupla && !s.over) { abreCarreira(flow, app, s); return true; }
    const r = K.loadCareer(slot);
    if (r.ok) run.open(r.career, slot);
    else flow.toast(r.message, { type: 'erro', seconds: 5 });
    return r.ok;
  }

  // ---------- continuar (menu principal) ----------

  flow.add('continuar', {
    entry: () => { const s = last(); return s && !s.over ? { desc: `${nome(s)}, ${s.clubName || 'sem clube'}. ${where(s)}.${s.dupla ? ' Abre a sala dos dois.' : ''}`, theme: s.clubId ? teamOf(s.clubId) : null, models: figures(s) } : null; },
    enter: () => { const s = last(); if (s && s.dupla) { flow.pop(); load(s.slot); } else if (!s || !load(s.slot)) flow.replace('carreira'); },
    render: () => '',
  });

  // ---------- as seis vagas ----------

  // Carteirinha de bolso: foto, nome, duas linhas e o número. Serve às vagas e aos craques.
  const card = ({ team, face, face2, name, lines, number = '', seal = '', first, on, ...o }) => `<button type="button" class="vaga papel" style="${themeVars(themeOf(team || POSTER[0]))}"${nav({ first, ...o })}>
    ${face2 ? `<span class="vaga-dupla">${photo(face, { w: 5 })}${photo(face2, { w: 5 })}</span>` : photo(face, { w: 6.6 })}<span class="vaga-texto"><b>${esc(name)}</b>${lines.map((l) => `<small>${esc(l)}</small>`).join('')}</span>${number ? `<i class="num">${esc(number)}</i>` : ''}${seal ? `<em>${esc(seal)}</em>` : ''}</button>`;
  const slotCard = (s, first) => (s.empty
    ? `<button type="button" class="vaga vaga-livre"${nav({ id: `vaga:${s.slot}`, act: 'open', ok: 'Começar uma carreira', first, data: { slot: s.slot } })}><b>Vaga ${s.slot}</b><small>Começar uma carreira</small></button>`
    : card({ id: `vaga:${s.slot}`, act: 'open', ok: s.over ? 'Rever' : 'Continuar', first, data: { slot: s.slot }, team: s.clubId && teamOf(s.clubId), face: { look: figure(s).look, kit: kitOf(s), number: s.number || 10 }, face2: s.dupla && { look: s.ele.look, kit: kitOf(s), number: s.ele.number || 10 }, name: nome(s),
      lines: [`${s.dupla ? 'Em dupla' : MODE[s.mode]}, ${s.clubName || 'sem clube'}`, where(s), s.titles ? plural(s.titles, 'taça', 'taças') : s.seasons ? plural(s.seasons + 1, 'temporada', 'temporadas') : 'Primeira temporada'], number: s.dupla ? '' : s.number || '', seal: s.over ? 'Encerrada' : '' }));

  const start = (p, slot) => {
    if (!slot) { flow.toast('As seis vagas estão cheias. Apague uma carreira para começar outra.', { type: 'erro', seconds: 5 }); return; }
    if (p.craque) flow.go('car-regras', { slot, mode: 'player', craque: p.craque });
    else flow.go('car-modo', { slot });
  };
  const remove = async (slot) => {
    const s = saves()[slot - 1];
    if (!(await flow.confirm({ title: 'Apagar carreira?', text: `${nome(s)}, ${s.clubName || 'sem clube'}, ${s.year}. Não dá para recuperar.${s.dupla ? ` Na máquina de ${s.ele.name} ela continua.` : ''}`, ok: 'Apagar', cancel: 'Manter', danger: true }))) return;
    K.deleteSave(slot); flow.draw(`vaga:${slot}`); flow.dress();
    flow.toast('Carreira apagada. A vaga está livre.', { type: 'ok' });
  };
  // A carreira de dois, na mão de quem ficou sem o outro.
  async function copia(s) {
    const slot = K.freeSlot();
    if (!slot) { flow.toast('As seis vagas estão cheias. Apague uma carreira antes.', { type: 'erro', seconds: 5 }); return; }
    if (!(await flow.confirm({ title: 'Seguir sozinho?', text: `A carreira de vocês fica guardada como está. Na cópia, ${s.ele.name} vira um jogador como os outros.`, ok: 'Fazer a cópia' }))) return;
    const r = K.loadCareer(s.slot);
    if (r.ok) run.open(K.separa(r.career, r.eu), slot); else flow.toast(r.message, { type: 'erro', seconds: 5 });
  }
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
      return { ...(s && !s.empty ? { west: { label: 'Apagar', run: () => remove(slot) } } : {}), north: { label: 'Nova carreira', run: () => start(p, K.freeSlot()) }, ...(s && s.dupla ? { zoom: { label: 'Seguir sozinho', run: () => copia(s) } } : s && !s.empty && s.mode === 'player' && !s.over ? { zoom: { label: 'Chamar alguém', run: () => run.chama(slot) } } : {}) };
    },
    theme: (p) => { const s = pick(p); return s && s.clubId ? teamOf(s.clubId) : null; },
    scene: (p) => {
      const s = pick(p);
      if (s) return { print: { kind: 'letras', lines: s.dupla ? [...nameLines(s.name, 1), ...nameLines(s.ele.name, 1)] : nameLines(s.name, 2), box: [0.6, 0.07, 0.965, 0.6] }, models: figures(s, { pose: s.mode === 'manager' ? 'bracos_cruzados' : 'bola_no_braco' }), view: 'corpo', side: 0.285, cut: false };
      return { print: { kind: 'letras', lines: ['VAGA', 'LIVRE'], box: [0.6, 0.07, 0.965, 0.9] } };
    },
  });

  // ---------- jogador ou técnico ----------

  const sample = () => {
    const c = lastCraque(), look = c ? c.look : { seed: 41 };
    return [{ look, kit: POSTER[0].kit, number: c ? c.number : 10, height: c ? c.height : 1.8, pose: 'bola_no_braco' }, { look: { ...lookFromSeed(32, { age: 56 }), outfit: 'agasalho' }, kit: POSTER[1].kit, height: 1.82, pose: 'bracos_cruzados' }];
  };
  const TEXT = [['player', 'Do terrão à despedida', 'Um personagem, uma camisa de cada vez. Você vive a vida dele dentro e fora do campo.'], ['manager', 'Um clube nas suas mãos', 'Elenco, mercado, tática e a diretoria no pescoço. Quem joga são eles, quem responde é você.']];
  flow.add('car-modo', {
    music: 'meio',
    enter: (p) => { p.at = p.at || 'player'; },
    render: (p) => `<section class="tela tela-modo" data-group="modo" data-geo>${TEXT.map(([id, label, text]) => `<button type="button" class="modo-lado"${nav({ id, act: 'pick', ok: `Ser ${MODE[id].toLowerCase()}`, first: id === p.at })}><b>${label}</b><span>${text}</span></button>`).join('')}
      <button type="button" class="modo-dupla papel"${nav({ id: 'dupla', act: 'dupla', ok: 'Abrir a sala' })}><b>Em dupla</b><span>Dois personagens, o mesmo time e a mesma história, pela internet.</span></button></section>`,
    focus: (id, p) => { if (id !== 'dupla') p.at = id; },
    act: { pick: (el, p) => choose(p, el.dataset.nav), dupla: () => abreCarreira(flow, app) },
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
      return `<section class="tela tela-vagas"><div class="vagas-lado"><header class="tira papel"><b>Quem vai jogar?</b></header>
        <div class="vagas" data-group="vagas" data-geo>${list.map((c) => card({ id: `craque:${c.id}`, act: 'pick', ok: 'Escolher', first: c.id === p.id, team: teamOf(c.club), face: { look: c.look, kit: teamOf(c.club) && teamOf(c.club).kit, number: c.number }, name: shirtName(c), lines: [(positionOf(c.pos) || {}).label || '', `${footName(c.foot)}, ${meters(c.height)}`], number: c.number })).join('')}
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

  const values = (key) => (key === 'control' ? CONTROL : key === 'comeco' ? COMECO : optionOf(key).values);
  const ficha = (p) => FICHA[p.mode === 'player' ? p.rules.comeco : 'tecnico'];
  function rules(p) {
    const gente = p.mode === 'player', row = (key, label, first) => { const list = values(key), i = Math.max(0, list.findIndex(([v]) => v === p.rules[key])); return selector({ id: key, label, value: list[i][1], at: i, count: list.length, desc: list[i][2], first }); };
    return (gente ? row('comeco', 'Começo', true) + linhaCoracao({ desc: p.rules.comeco === 'rua' ? 'O olheiro trabalha para ele. Sem escolher, sai no sorteio.' : 'Quando ele fizer proposta, ela aparece marcada na mesa.' }) : '')
      + row('difficulty', 'Dificuldade', !gente) + row('duration', 'Duração da partida') + (gente ? row('control', 'Quem você controla') : '');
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
  const enter = (p) => { if (p.gone) return; p.gone = true; const { comeco, ...options } = p.rules; run.open(K.newCareer({ mode: 'player', player: { ...p.craque, comeco, coracao: coracao() }, options }), p.slot); };
  flow.add('car-regras', {
    enter: (p) => { p.rules = p.rules || { difficulty: app.setup.difficulty, duration: app.setup.duration, control: 'jogador', comeco: 'rua' }; p.signing = null; p.gone = false; },
    leave: (p) => { if (p.signing) p.signing.rest(); },
    get any() { return flow.cur === 'car-regras' && flow.params.signing ? enter : undefined; },
    render: (p) => `<section class="tela tela-inscricao"><div></div><article class="folha papel"><header><h2>Ficha de inscrição</h2><span>${ficha(p)[0]}</span></header>
      <div class="inscricao-carta">${paper(p)}</div><div data-group="regras">${rules(p)}</div><p class="descricao" data-describe></p>
      ${button({ id: 'go', act: 'go', label: ficha(p)[1], strong: true, ok: 'Começar', cls: 'botao-cheio' })}</article></section>`,
    adjust: (key, dir, p) => { const list = values(key).map(([v]) => v), i = list.indexOf(p.rules[key]); p.rules[key] = list[Math.max(0, Math.min(list.length - 1, i + dir))]; },
    act: { go: (_, p) => begin(p), coracao: () => openCoracao(flow) }, start: begin, startLabel: 'Começar',
    mount: (p, el) => { if (p.signing) p.signing.bind(el); },
    tick: (dt, p) => { if (!p.signing || p.gone) return; p.signing.at(p.t += Math.min(dt, 0.05)); if (p.t >= DONE) enter(p); },
    theme: () => null,
    scene: (p) => {
      const x = p.craque || p.manager;
      return { print: { kind: 'letras', lines: nameLines(shirtName(x), 2), box: [0.042, 0.08, 0.42, 0.6] }, models: [craqueDoll(x, { club: p.craque ? x.club : undefined, pose: p.mode === 'player' ? 'bola_no_braco' : 'bracos_cruzados' })], view: 'corpo', side: -0.26, cut: false };
    },
  });
}
