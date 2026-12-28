// Quadra contra a máquina: a mesma parede da sala, com um só pino. Jogo, quadra, confronto, e a
// última escolha guardada para quem só quer entrar e jogar.
import { button, selector, crest, kitArt, esc } from '../../kit.js';
import { fitAll } from '../../type.js';
import { store } from '../../../core/store.js';
import { regraDe, modoDe, lugarDe, cabe } from '../../../data/campos.js';
import { TEAM_DB, teamById } from '../../../data/teams.js';
import { lastCraque, listCraques, craqueById, shirtName } from '../../../data/craques.js';
import { step } from '../../setup.js';
import { goalList } from '../match.js';
import { JOGOS, TANTO, GOLS, TEMPOS, regraBoa, UNIFORMES } from './regras.js';
import { parede, pintaCartazes, dizer } from './pecas.js';
import { dupla, boneco, uniformes, clubeDe, temaDoLugar } from './fundo.js';
import { fimDe, NIVEIS, horaDe, ondeE } from './textos.js';
import { folhaDoPlacar } from './placar.js';
import { meuNome } from './quem.js';

const KEY = 'futebol.quadra.v1', NIVEL = ['easy', 'normal', 'hard'], ids = TEAM_DB.map((t) => t.id);
const um = (l) => l[Math.floor(Math.random() * l.length)];

export function registerQuadra(flow, app) {
  // A última escolha, conferida: um clube ou personagem pode ter deixado de existir.
  let E = null;
  function escolha() {
    if (E) return E;
    const g = store.get(KEY, null) || {}, modo = JOGOS.includes(g.modo) ? g.modo : 'golzinho', lugar = lugarDe(g.lugar) && cabe(modo, g.lugar) ? g.lugar : modoDe(modo).lugares[0], S = app.setup;
    const time = teamById(g.time) ? g.time : S.side ? S.away : S.home, c = 'craque' in g ? craqueById(g.craque) : lastCraque();
    E = {
      jogou: !!g.modo, modo, lugar, hora: lugarDe(lugar).horas.includes(g.hora) ? g.hora : lugarDe(lugar).horas[0], regra: g.regra ? regraBoa(g.regra, modo) : regraDe(modo), mexeu: !!g.mexeu, nivel: NIVEL.includes(g.nivel) ? g.nivel : S.difficulty || 'normal',
      time, uniforme: UNIFORMES.includes(g.uniforme) ? g.uniforme : 'auto', rival: teamById(g.rival) && g.rival !== time ? g.rival : um(ids.filter((id) => id !== time)), craque: c && c.kind !== 'tecnico' ? c.id : null,
    };
    return E;
  }
  const guarda = () => store.set(KEY, { ...E, jogou: undefined });
  const meu = () => { const e = escolha(), c = e.craque && craqueById(e.craque); return { nome: meuNome() || (c ? shirtName(c) : 'Você'), craque: c || null, time: e.time, uniforme: e.uniforme }; };
  // O mesmo formato do estado da sala, para as peças de lá servirem aqui.
  const S = () => ({ ...escolha(), juntos: false, gente: [meu(), null] });

  const poeModo = (id) => { const e = escolha(); if (id !== e.modo && !e.mexeu) e.regra = regraDe(id); e.modo = id; if (!cabe(id, e.lugar)) poeLugar(modoDe(id).lugares[0]); };
  const poeLugar = (id) => { const e = escolha(); if (e.lugar !== id) e.hora = lugarDe(id).horas[0]; e.lugar = id; };
  const sorteiaRival = () => { const e = escolha(); e.rival = um(ids.filter((id) => id !== e.time && id !== e.rival)); };
  function sorteiaTudo() { const e = escolha(); poeModo(um(JOGOS.filter((m) => m !== e.modo))); poeLugar(um(modoDe(e.modo).lugares)); e.hora = um(lugarDe(e.lugar).horas); sorteiaRival(); }

  // ---------- pedaços ----------

  const TRILHA = ['Jogo', 'Quadra', 'Confronto'];
  const topo = (at) => `<header class="on-topo"><b class="marca">Quadra</b><ol class="on-trilha">${TRILHA.map((n, i) => `<li class="${i === at ? 'agora' : i < at ? 'feito' : ''}"${i === at ? ' aria-current="step"' : ''}>${n}</li>`).join('')}</ol><span></span></header>`;
  const placas = () => { const g = meu(), r = teamById(escolha().rival); return `<div class="on-placa on-placa-0">${crest(clubeDe(g), 44)}<span><b>${esc(g.nome)}</b><small>${esc(clubeDe(g).name)}</small></span></div><div class="on-placa on-placa-1">${crest(r, 44)}<span><b>${esc(r.name)}</b><small>Máquina, ${NIVEIS[escolha().nivel].toLowerCase()}</small></span></div>`; };
  const ficha = (tipo, id) => { const d = dizer(tipo, id, 'Sorteia'), e = escolha(), regra = tipo === 'modo' && id !== TANTO ? (e.mexeu ? e.regra : regraDe(id)) : null; return `<b class="caber" data-fit="4.4" data-fit-max="4.4">${esc(d.nome)}</b><p>${esc(d.frase)}</p>${d.fatos.length ? `<ul>${[...d.fatos, ...(regra ? [fimDe(regra)] : [])].map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}`; };
  const cena = (lugar, hora, poses = ['espera', 'maos_cintura']) => {
    const s = S(), kits = uniformes(s);
    return dupla(lugar, hora, [boneco(s.gente[0], { pose: poses[0] }, kits[0]), boneco({ nome: '', craque: null, time: s.rival }, { pose: poses[1] }, kits[1])]);
  };
  const emFoco = (p, senao) => (p.foco && p.foco.startsWith('c:') ? p.foco.slice(2) : senao);
  const naParede = (tipo, at, lista, atual) => ({
    music: 'cheio',
    enter: (p) => { p.foco = ''; },
    render: (p) => { const op = [...lista(), TANTO], id = emFoco(p, atual()); return `<section class="tela on-sala on-so">${topo(at)}<div class="on-palco">${placas()}</div><div class="on-meio"><div class="on-ficha papel" data-ficha>${ficha(tipo, id)}</div><p class="on-recado">${tipo === 'modo' ? 'Escolha o jogo' : 'Escolha onde'}</p></div>${parede(tipo, op.map((v) => ({ id: v })), { act: 'escolhe', primeiro: atual(), sorte: 'Sorteia' })}</section>`; },
    mount: (p, el) => pintaCartazes(el),
    focus: (id, p) => { p.foco = id || ''; const f = flow.box.querySelector('[data-ficha]'); if (f && p.foco.startsWith('c:')) { f.innerHTML = ficha(tipo, p.foco.slice(2)); fitAll(f); } },
    turn: false,
  });

  // ---------- jogo e lugar ----------

  flow.add('quadra', {
    ...naParede('modo', 0, () => JOGOS, () => escolha().modo),
    act: { escolhe: (el) => { const v = el.dataset.v; if (v === TANTO) { sorteiaTudo(); flow.go('quadra-jogo'); return; } poeModo(v); flow.go('quadra-lugar'); } },
    extra: () => { const e = escolha(); return e.jogou ? { west: { label: `Repetir ${modoDe(e.modo).nome} em ${lugarDe(e.lugar).nome}`, run: () => flow.go('quadra-jogo') } } : {}; },
    theme: () => temaDoLugar(escolha().lugar, escolha().hora), scene: () => cena(escolha().lugar, escolha().hora),
  });
  const lugarVisto = (p) => { const id = emFoco(p, escolha().lugar); return id === TANTO ? escolha().lugar : id; };
  flow.add('quadra-lugar', {
    ...naParede('lugar', 1, () => modoDe(escolha().modo).lugares, () => escolha().lugar),
    act: { escolhe: (el) => { poeLugar(el.dataset.v === TANTO ? um(modoDe(escolha().modo).lugares) : el.dataset.v); flow.go('quadra-jogo'); } },
    theme: (p) => temaDoLugar(lugarVisto(p), null), scene: (p) => cena(lugarVisto(p), null),
  });

  // ---------- confronto ----------

  const regraSel = (id, label, value, at, count) => selector({ id, label, value, at, count });
  flow.add('quadra-jogo', {
    music: 'cheio',
    render: () => {
      const e = escolha(), g = meu(), kits = uniformes(S()), T = clubeDe(g), R = teamById(e.rival), horas = lugarDe(e.lugar).horas;
      const cabecalho = (t, kit) => `<header>${crest(t, 62)}<span class="on-cabe"><b class="caber" data-fit="3.4" data-fit-max="3.4">${esc(t.name)}</b></span>${kitArt(kit, { h: 4.4 })}</header>`;
      return `<section class="tela on-sala on-so on-fase-times">${topo(2)}<div class="on-palco">${placas()}</div><div class="on-times">
        <div class="on-time papel" data-group="meu" data-geo>${cabecalho(T, kits[0])}${selector({ id: 'time', label: 'Time', value: T.name })}${selector({ id: 'uniforme', label: 'Uniforme', value: kits[0] === T.alt ? 'Reserva' : 'Principal' })}${selector({ id: 'quem', label: modoDe(e.modo).lados === 1 ? 'Quem joga' : 'Meu jogador', value: g.craque ? shirtName(g.craque) : 'A estrela do time' })}</div>
        <div class="on-time on-acerto papel" data-group="acerto"><header><span class="on-cabe"><b class="caber" data-fit="3.4" data-fit-max="3.4">${esc(modoDe(e.modo).nome)}</b></span></header><p>${esc(lugarDe(e.lugar).nome)}</p>
          ${regraSel('gols', 'Primeiro a', e.regra.gols ? `${e.regra.gols} gols` : 'Sem limite', GOLS.indexOf(e.regra.gols), GOLS.length)}${regraSel('tempo', 'Tempo', e.regra.tempo ? `${e.regra.tempo / 60} minutos` : 'Sem relógio', TEMPOS.indexOf(e.regra.tempo), TEMPOS.length)}
          ${regraSel('moral', 'Bola quente', e.regra.moral ? 'Ligada' : 'Desligada', e.regra.moral ? 1 : 0, 2)}${horas.length > 1 ? regraSel('hora', 'Hora', horaDe(e.hora).replace(/^./, (c) => c.toUpperCase()), horas.indexOf(e.hora), horas.length) : ''}
          ${button({ id: 'joga', act: 'joga', label: 'Jogar', strong: true, first: true, ok: 'Jogar' })}</div>
        <div class="on-time papel" data-group="rival" data-geo>${cabecalho(R, kits[1])}${selector({ id: 'rival', label: 'Rival', value: R.name })}${selector({ id: 'nivel', label: 'Força', value: NIVEIS[e.nivel], at: NIVEL.indexOf(e.nivel), count: 3 })}${button({ id: 'sorteia', act: 'sorteia', label: 'Sortear rival', small: true, ok: 'Sortear' })}</div>
      </div></section>`;
    },
    act: { joga: () => joga(), sorteia: () => { sorteiaRival(); guarda(); flow.refresh(); } },
    adjust: (k, dir) => {
      const e = escolha(), r = e.regra;
      if (k === 'time') { e.time = step(ids, e.time, dir); if (e.time === e.rival) e.time = step(ids, e.time, dir); e.uniforme = 'auto'; } else if (k === 'rival') { e.rival = step(ids, e.rival, dir); if (e.rival === e.time) e.rival = step(ids, e.rival, dir); }
      else if (k === 'uniforme') e.uniforme = uniformes(S())[0] === teamById(e.time).alt ? 'kit' : 'alt';
      else if (k === 'quem') { const L = [null, ...listCraques().filter((c) => c.kind !== 'tecnico').map((c) => c.id)]; e.craque = step(L, e.craque, dir); }
      else if (k === 'hora') e.hora = step(lugarDe(e.lugar).horas, e.hora, dir);
      else if (k === 'nivel') e.nivel = step(NIVEL, e.nivel, dir);
      else {
        e.mexeu = true;
        if (k === 'gols') r.gols = step(GOLS, r.gols, dir); else if (k === 'tempo') r.tempo = step(TEMPOS, r.tempo, dir); else r.moral = !r.moral;
        if (!r.gols && !r.tempo) { if (k === 'gols') r.tempo = TEMPOS[2]; else r.gols = GOLS[2]; } // sem nenhum dos dois o jogo não acaba
      }
      guarda();
    },
    extra: () => ({ west: { label: 'Sortear tudo', run: () => { sorteiaTudo(); guarda(); } } }),
    turn: false,
    theme: () => temaDoLugar(escolha().lugar, escolha().hora), scene: () => cena(escolha().lugar, escolha().hora, ['bola_no_braco', 'bracos_cruzados']),
  });

  // ---------- jogar e voltar ----------

  async function joga() {
    const e = escolha(), antes = ['main', 'quadra', 'quadra-lugar'];
    e.jogou = true; guarda();
    const r = await app.quadra.comeca({ modo: e.modo, lugar: e.lugar, hora: e.hora, regra: { ...e.regra }, nivel: e.nivel, juntos: false, rival: e.rival, gente: [meu()] });
    const gols = r.motivo === 'fim' && r.report ? goalList(app) : [];
    app.toMenu();
    if (r.motivo === 'fim') flow.reset('quadra-fim', { placar: r.placar, gols }, ['main']); else flow.reset('quadra-jogo', {}, antes);
  }
  flow.add('quadra-fim', {
    music: 'cheio',
    render: ({ placar: [a, b], placar, gols }) => {
      const e = escolha(), g = meu(), R = teamById(e.rival);
      return `<section class="tela on-sala on-so on-fase-placar">${folhaDoPlacar({
        titulo: a > b ? 'Vitória' : a < b ? 'Derrota' : 'Empate', lados: [{ nome: g.nome, T: clubeDe(g) }, { nome: R.name, T: R }], placar, gols, noite: null, onde: `${modoDe(e.modo).nome}, ${ondeE(e.lugar, e.hora)}`,
        botoes: button({ id: 'revanche', act: 'revanche', label: 'Revanche', strong: true, first: true, ok: 'Revanche' }) + button({ id: 'muda', act: 'muda', label: 'Mudar o confronto', sub: 'Time, rival e regra' }) + button({ id: 'troca', act: 'troca', label: 'Trocar de jogo' }) + button({ id: 'menu', act: 'menu', label: 'Menu principal' }),
      })}</section>`;
    },
    act: { revanche: () => joga(), muda: () => flow.reset('quadra-jogo', {}, ['main', 'quadra', 'quadra-lugar']), troca: () => flow.reset('quadra', {}, ['main']), menu: () => app.quitToMenu() },
    back: () => app.quitToMenu(), backLabel: 'Menu principal', turn: false,
    theme: () => temaDoLugar(escolha().lugar, escolha().hora),
    scene: ({ placar: [a, b] }) => cena(escolha().lugar, escolha().hora, [a > b ? 'comemora' : 'maos_cintura', b > a ? 'comemora' : 'maos_cintura']),
  });
}
