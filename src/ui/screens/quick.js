// Partida rápida: o confronto, a escolha de cada time e o cartaz de abertura.
import { button, item, crest, kitArt, duelBar, glyph, optionGrid, describe, esc } from '../kit.js';
import { TEAM_DB, teamById } from '../../data/teams.js';
import { destaquesDe } from '../../sim/squad.js';
import { quickTeams, quickSpec, optionLabel, step, FORMATION_NAMES, CRAQUE_MODES } from '../setup.js';
import { lastCraque, withCraque } from '../../data/craques.js';
import { doll } from './craque/carta.js';
import { themeOf, hex } from '../theme.js';
import { captain } from '../cast.js';
import { nameLines } from '../palco.js';

const RATINGS = [['attack', 'Ataque'], ['midfield', 'Meio-campo'], ['defense', 'Defesa'], ['pace', 'Velocidade']];
const DIVISIONS = [[1, 'Primeira divisão'], [2, 'Segunda divisão']];
const divisionOf = (t) => t.division || 1;
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

// Clássico entre os dois, se houver, e onde se joga.
export function fixture(home, away) {
  const derby = home.derby && (home.rival === away.id || away.rival === home.id) ? home.derby : '';
  return { derby, place: home.stadium ? `${home.stadium.name}, ${home.city}` : '' };
}

export function registerQuick(flow, app) {
  const S = app.setup;
  const ids = TEAM_DB.map((t) => t.id);
  const setTeam = (side, id) => {
    const other = side === 'home' ? 'away' : 'home';
    // Clube contra ele mesmo não existe: quem já estava escolhido troca de lado.
    if (S[other] === id) { S[other] = S[side]; S[`${other}Kit`] = 'auto'; S[`${other}Form`] = ''; }
    S[side] = id; S[`${side}Kit`] = 'auto'; S[`${side}Form`] = '';
    if (side === 'home') S.awayKit = 'auto';
  };
  const cycle = (side, what, dir) => {
    if (what === 'team') { let id = step(ids, S[side], dir); if (id === S[side === 'home' ? 'away' : 'home']) id = step(ids, id, dir); setTeam(side, id); }
    else if (what === 'kit') { const T = quickTeams(S)[side], db = teamById(S[side]); if (db.alt) S[`${side}Kit`] = T.kit === db.alt ? 'kit' : 'alt'; }
    else if (what === 'form') S[`${side}Form`] = step(FORMATION_NAMES, quickTeams(S)[side].formation, dir);
    app.saveSetup();
  };
  // Personagem criado: fora, no time ou só ele controlado. Sem nenhum, o botão cria.
  const inTeam = () => (S.craque !== 'nao' ? lastCraque() : null);
  const cycleCraque = (dir) => { S.craque = step(CRAQUE_MODES, S.craque, dir); app.saveSetup(); };
  const craqueButton = () => {
    const c = lastCraque();
    return button({ id: 'craque', act: 'craque', label: c ? 'Meu craque' : 'Criar craque', sub: !c ? 'Ele entra no seu time' : { nao: 'Não joga', time: 'Joga no time', solo: 'Controlo só ele' }[S.craque], ok: c ? 'Trocar' : 'Criar' });
  };
  const part = (el) => (el && /^(home|away)-(team|kit|form)$/.exec(el.dataset.nav)) || null;

  const sideHTML = (side, T) => {
    const db = teamById(S[side]), you = (S.side === 1) === (side === 'away');
    return `<div class="rapida-lado" data-group="${side}" data-geo>
      ${item({ id: `${side}-team`, act: 'team', data: { side }, ok: 'Ver todos', title: T.name, sub: side === 'home' ? 'Em casa' : 'Visitante', media: crest(T, 56), end: you ? '<span class="voce"><i>Você</i></span>' : '' })}
      ${item({ id: `${side}-kit`, act: 'kit', data: { side }, ok: 'Trocar', off: db.alt ? null : 'Este clube só tem um uniforme.', title: T.kit === db.kit ? 'Uniforme principal' : 'Uniforme reserva', sub: 'Uniforme', media: kitArt(T.kit, { h: 4 }) })}
      ${item({ id: `${side}-form`, act: 'form', data: { side }, ok: 'Próxima', title: T.formation, sub: 'Formação', media: formationArt(T.formation, themeOf(T)) })}</div>`;
  };

  flow.add('quick', {
    music: 'meio',
    render: () => {
      const { home, away, clash } = quickTeams(S), f = fixture(home, away);
      return `<section class="tela tela-rapida">
        <div class="rapida-folha papel"><header class="rapida-topo"><b>${esc(f.derby || 'Amistoso')}</b><span>${esc(f.place)}</span></header>
        <div class="rapida-times">${sideHTML('home', home)}
          <div class="rapida-notas" style="--a-club:${hex(themeOf(home).main)};--b-club:${hex(themeOf(away).main)}">${RATINGS.map(([k, n]) => duelBar({ label: n, a: home.ratings[k], b: away.ratings[k], na: home.ratings[k] - 35, nb: away.ratings[k] - 35 })).join('')}
            ${clash ? '<p class="aviso-cor">As camisas estão parecidas: troque um dos uniformes.</p>' : ''}</div>
          ${sideHTML('away', away)}</div>
        <div class="rapida-acoes" data-group="acoes" data-geo>
          ${button({ id: 'play', act: 'play', label: 'Jogar', strong: true, first: true, ok: 'Jogar' })}
          ${craqueButton()}
          ${button({ id: 'side', act: 'side', label: S.side ? 'Jogar em casa' : 'Jogar fora', sub: `Você está ${S.side ? 'fora' : 'em casa'}`, ok: 'Trocar de lado' })}
          ${button({ id: 'draw', act: 'draw', label: 'Sortear rival', sub: 'Da mesma divisão', ok: 'Sortear' })}
          ${button({ id: 'opts', act: 'opts', label: 'Mudar regras', sub: `${optionLabel(S, 'difficulty')}, ${optionLabel(S, 'duration')}`, ok: 'Mudar' })}
        </div></div></section>`;
    },
    act: {
      play: () => app.startMatch(withCraque(quickSpec(S), S.craque)),
      team: (el) => flow.go('teams', { side: el.dataset.side }),
      kit: (el) => { cycle(el.dataset.side, 'kit', 1); flow.refresh(); },
      form: (el) => { cycle(el.dataset.side, 'form', 1); flow.refresh(); },
      craque: () => { if (!lastCraque()) { flow.go('criar'); return; } cycleCraque(1); flow.refresh(); },
      side: () => { S.side = S.side ? 0 : 1; app.saveSetup(); flow.refresh(); },
      draw: () => { drawRival(); flow.refresh(); },
      opts: () => flow.go('options', { tab: 'jogo' }),
    },
    shoulder: (dir, p, el) => { const m = part(el); if (m) cycle(m[1], m[2], dir); else if (el && el.dataset.nav === 'craque' && lastCraque()) cycleCraque(dir); },
    extra: () => ({ north: { label: 'Sortear rival', run: drawRival } }),
    hints: (p, el, base) => {
      const m = part(el), what = m ? { team: 'time', kit: 'uniforme', form: 'formação' }[m[2]] : el && el.dataset.nav === 'craque' && lastCraque() ? 'escalação dele' : '';
      return what ? [{ btn: 'prev', plain: true, label: '' }, { btn: 'next', plain: true, label: `Trocar ${what}` }, ...base] : base;
    },
    theme: () => quickTeams(S).home,
    scene: () => {
      // Em tela mais quadrada os capitães encolhem para não tapar os nomes; `up` põe a
      // cabeça sempre à mesma altura.
      const { home, away } = quickTeams(S), v = S.side === 1, c = inTeam(), zoom = window.innerWidth / window.innerHeight < 1.5 ? 0.9 : 1.1;
      return {
        print: { kind: 'duelo', a: slim(home), b: slim(away), box: [0.05, 0.5], w: 0.325 },
        models: [poser(home, v ? null : c, { x: -0.27, yaw: 0.55 }), poser(away, v ? c : null, { x: 0.27, yaw: -0.55 })],
        view: 'duelo', side: 'center', up: 0.525 - 0.385 * zoom - (c ? Math.max(0, c.height - 1.78) * 0.7 : 0), zoom, // craque alto não perde o cabelo na borda
      };
    },
  });

  // Adversário da mesma divisão, para o sorteio dar jogo.
  function drawRival() {
    const side = S.side ? 'home' : 'away', me = teamById(S.side ? S.away : S.home);
    const pool = TEAM_DB.filter((t) => t.id !== me.id && t.id !== S[side] && divisionOf(t) === divisionOf(me));
    if (pool.length) setTeam(side, pool[Math.floor(Math.random() * pool.length)].id);
    app.saveSetup();
  }

  // ---------- todos os clubes ----------

  let idle = 0;
  flow.add('teams', {
    music: 'meio',
    enter: (p) => { p.at = p.at || S[p.side]; p.shown = p.at; },
    render: (p) => {
      const t = teamById(p.at), other = S[p.side === 'home' ? 'away' : 'home'];
      const grid = DIVISIONS.map(([d, name]) => {
        const list = TEAM_DB.filter((x) => divisionOf(x) === d);
        return list.length ? `<h3 class="secao">${name}</h3>${optionGrid({ id: `d${d}`, cols: 5, value: S[p.side], options: list.map((x) => ({ value: x.id, label: x.name, media: crest(x, 72), desc: x.id === other ? 'Já está do outro lado: escolher troca os dois.' : '' })) })}` : '';
      }).join('');
      return `<section class="tela tela-times"><div class="times-grade">${grid}${describe()}</div>
        <aside class="times-ficha papel">${clubFile(t)}</aside></section>`;
    },
    focus: (id, p) => {
      const at = id.split(':')[1];
      if (!at || at === p.at) return;
      p.at = at;
      const box = flow.box.querySelector('.times-ficha');
      if (box) box.innerHTML = clubFile(teamById(at));
      // O boneco só troca quando o foco para: montar um a cada passo engasga a lista.
      clearTimeout(idle);
      idle = setTimeout(() => { p.shown = p.at; if (flow.cur === 'teams' && !flow.wipe) flow.dress(); }, 160);
    },
    leave: () => clearTimeout(idle),
    act: { pick: (el, p) => { setTeam(p.side, el.dataset.value); app.saveSetup(); p.done = true; flow.back(); } },
    theme: (p) => teamById(p.at),
    scene: (p) => {
      const t = teamById(p.at);
      return { print: { kind: 'letras', lines: nameLines(t.name), box: [0.6, 0.06, 0.965, 0.3] }, models: [captain(teamById(p.shown), { pose: 'apresenta' })], view: 'corpo', side: 0.283, up: -0.155, zoom: 1.1 };
    },
  });

  const clubFile = (t) => `<p class="linha-local">${esc([t.city, t.founded && `fundado em ${t.founded}`, t.stadium && `${t.stadium.name}, ${thousands(t.stadium.capacity)} lugares`].filter(Boolean).join(' · '))}</p>
    ${t.intro ? `<p class="frase">${esc(t.intro)}</p>` : ''}
    <div style="--clube:${hex(themeOf(t).main)}">${RATINGS.map(([k, n]) => `<div class="medida"><span class="medida-nome">${n}</span><span class="medida-barra" style="--k:${(t.ratings[k] / 99).toFixed(3)}"><i></i></span><b class="medida-num">${t.ratings[k]}</b></div>`).join('')}</div>
    <ul class="times-destaques">${destaquesDe(t).map((p) => `<li><b>${esc(p.name)}</b><span>${esc(p.jeito)}</span><em>${p.nota.nome} ${p.nota.nota}</em></li>`).join('')}</ul>`;

  // ---------- cartaz da partida ----------

  // Quem pede a partida pode dizer o que o cartaz anuncia: spec.poster = { title, info }
  // ("Final da Copa", "Rodada 12, primeira divisão").
  flow.add('opening', {
    music: 'abertura',
    render: ({ spec }) => {
      const [l, r] = (spec.order || [0, 1]).map((i) => spec.teams[i]), f = fixture(l, r), P = spec.poster || {};
      return `<section class="tela tela-abertura">
        <header class="abertura-topo papel"><b>${esc(P.title || f.derby || 'Amistoso')}</b>${esc(P.info || f.place)}</header>
        <span class="abertura-escudo abertura-escudo-a">${crest(l, 200)}</span><span class="abertura-escudo abertura-escudo-b">${crest(r, 200)}</span>
        <i class="carregando-barra"></i>
        <footer class="abertura-pe"><span>${esc(HORAS[spec.hora] || optionLabel({ time: spec.time }, 'time'))}</span><span>${Math.round(spec.duration / 60)} minutos de jogo</span></footer></section>`;
    },
    any: () => app.skipPoster(),
    theme: ({ spec }) => spec.teams[(spec.order || [0, 1])[0]],
    scene: ({ spec }) => { const [l, r] = (spec.order || [0, 1]).map((i) => spec.teams[i]); return { print: { kind: 'duelo', a: slim(l), b: slim(r), box: [0.16, 0.64] } }; },
  });
}

// Quem posa por cada lado: o capitão ou, no time do jogador, o craque dele.
function poser(T, craque, at) {
  const o = { pose: 'bracos_cruzados', z: 0, ...at };
  return craque ? { ...doll(craque), kit: T.kit, ...o } : captain(T, o);
}

// Fora do estádio a hora é a do lugar (data/campos.js).
const HORAS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
// Só o que o cartaz usa: a cena é comparada em texto para saber se mudou.
const slim = (t) => ({ id: t.id, name: t.name, kit: t.kit });

// Miniatura da formação: as linhas de jogadores vistas de cima.
function formationArt(name, theme) {
  const rows = name.split('-').map(Number), n = rows.length;
  const dots = rows.map((k, i) => Array.from({ length: k }, (_, j) => `<circle cx="${((j + 1) * 48) / (k + 1)}" cy="${42 - ((i + 1) * 40) / (n + 0.6)}" r="3.1"/>`).join('')).join('');
  return `<svg viewBox="0 0 48 50" style="height:3.6rem" aria-hidden="true"><rect x=".8" y=".8" width="46.4" height="48.4" fill="${hex(theme.main)}" stroke="currentColor" stroke-width="1.4"/><g fill="${hex(theme.onMain)}"><circle cx="24" cy="44" r="3.1"/>${dots}</g></svg>`;
}
