// Telas do jogo registradas na máquina de estados (flow.js): início, menu
// principal, times, opções, controles, pausa, intervalo e fim de jogo.
// Não conhecem a partida nem o three.js: falam com main.js pelo objeto "app".
import { TEAM_DB, teamById, matchKits } from '../data/teams.js';
import { MODES } from './flow.js';
import { hex, esc, scoreLine, statsTable } from './panel.js';
import { LABELS, DEVICE_NAMES, controlSections } from './hud.js';

// ---------- configuração da partida ----------

export const OPTIONS = [
  { key: 'duration', label: 'Duração', values: [[180, '3 min'], [360, '6 min'], [600, '10 min']] },
  { key: 'difficulty', label: 'Dificuldade', values: [['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']] },
  { key: 'time', label: 'Horário', values: [['day', 'Dia'], ['dusk', 'Entardecer'], ['night', 'Noite']] },
  { key: 'quality', label: 'Qualidade gráfica', values: [['low', 'Baixa'], ['medium', 'Média'], ['high', 'Alta']] },
];

export const DEFAULT_SETUP = {
  home: TEAM_DB[0].id, away: TEAM_DB[4].id, side: 0,
  duration: 360, difficulty: 'normal', time: 'dusk', quality: 'high',
};

const STORE = 'futebol.setup.v1';

// Última escolha fica salva; valor estranho (versão antiga, time removido) volta ao padrão.
export function loadSetup() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { s = {}; }
  const out = { ...DEFAULT_SETUP };
  if (teamById(s.home)) out.home = s.home;
  if (teamById(s.away)) out.away = s.away;
  if (s.side === 0 || s.side === 1) out.side = s.side;
  for (const o of OPTIONS) if (o.values.some(([v]) => v === s[o.key])) out[o.key] = s[o.key];
  return out;
}

export function storeSetup(setup) {
  try { localStorage.setItem(STORE, JSON.stringify(setup)); } catch { /* modo privado: só não salva */ }
}

const cycle = (list, cur, dir) => {
  const i = Math.max(0, list.indexOf(cur));
  return list[(i + dir + list.length) % list.length];
};

// ---------- pedaços de HTML ----------

const L = (app) => app.labels();

// Rodapé com os botões de navegação do dispositivo em uso.
function navHint(app, { adjust = false, back = true } = {}) {
  const l = L(app), pad = l !== LABELS.keyboard;
  const dir = pad ? 'Direcional' : 'Setas';
  return `<p class="sc-hint">${dir}: escolher${adjust ? ' · ←→ mudar' : ''} · <b>${l.ok}</b> confirmar${back ? ` · <b>${l.back}</b> voltar` : ''}</p>`;
}

const arrows = (inner) =>
  `<button class="arr" data-adjust="-1" aria-label="Anterior" tabindex="-1">‹</button>${inner}<button class="arr" data-adjust="1" aria-label="Próximo" tabindex="-1">›</button>`;

function optRow(id, label, value) {
  return `<div class="sc-opt" data-nav="${id}" data-adj="${id}" role="option">
    <span class="sc-opt-k">${label}</span><span class="sc-opt-v">${arrows(`<b>${value}</b>`)}</span></div>`;
}

// Uniforme desenhado (camisa, calção e meião): mostra o kit inteiro de relance.
function kitIcon(kit) {
  return `<svg class="tm-shirt" viewBox="0 0 40 52" aria-hidden="true">
    <path d="M12 2 L4 7 L1 17 L8 19 L9 13 L9 30 L31 30 L31 13 L32 19 L39 17 L36 7 L28 2 Q20 7 12 2 Z" fill="${hex(kit.shirt)}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
    <path d="M9 30 L31 30 L32 40 L22 40 L20 36 L18 40 L8 40 Z" fill="${hex(kit.shorts)}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
    <rect x="10" y="42" width="7" height="9" rx="1" fill="${hex(kit.socks)}"/><rect x="23" y="42" width="7" height="9" rx="1" fill="${hex(kit.socks)}"/>
  </svg>`;
}

// Cor de destaque do cartão: a camisa, ou outra cor do uniforme se ela for escura
// demais para ler sobre o fundo do menu (camisa preta, segundo uniforme marrom).
const luma = (c) => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
const accent = (kit) => [kit.shirt, kit.socks, kit.shorts].find((c) => luma(c) > 0.3) ?? 0xcfd8e3;

const BAR_NAMES = [['attack', 'Ataque'], ['midfield', 'Meio'], ['defense', 'Defesa'], ['pace', 'Velocidade']];

function teamCard(id, role, team, kit, opts) {
  const sw = (label, c) => `<span class="tm-sw"><i style="background:${hex(c)}"></i>${label}</span>`;
  const bars = BAR_NAMES.map(([k, n]) => {
    const v = team.ratings[k];
    return `<div class="tm-bar"><span>${n}</span><i><em style="width:${v}%"></em></i><b>${v}</b></div>`;
  }).join('');
  const idx = TEAM_DB.indexOf(team);
  const dots = TEAM_DB.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('');
  return `<div class="tm-card${opts.you ? ' you' : ''}" data-nav="${id}" data-adj="${id}" data-act="next" role="option" style="--team:${hex(accent(kit))}">
    <div class="tm-top"><span class="tm-role">${role}</span><span class="tm-ctl">${opts.you ? 'Você' : 'CPU'}</span></div>
    <div class="tm-pick">${arrows(`<div class="tm-name"><b>${esc(team.name)}</b><small>${team.short}</small></div>`)}</div>
    <div class="tm-body">
      ${kitIcon(kit)}
      <div class="tm-info">
        <div class="tm-kit">${sw('Camisa', kit.shirt)}${sw('Calção', kit.shorts)}${sw('Meião', kit.socks)}${sw('Goleiro', kit.gk)}</div>
        <p class="tm-note">${opts.alt ? 'Segundo uniforme (cores parecidas com a casa)' : '&nbsp;'}</p>
        <div class="tm-form">Formação <b>${team.formation}</b></div>
      </div>
    </div>
    ${bars}
    <div class="tm-dots">${dots}</div>
  </div>`;
}

// ---------- telas ----------

export function registerScreens(flow, app) {
  const S = app.setup;

  flow.add('title', {
    render: () => `
      <h1>Futebol Arcade</h1>
      <p class="sc-sub">11 contra 11 · oito times</p>
      <div class="sc-btns"><button class="primary" data-nav="go" data-act="go">Começar</button></div>
      <p class="sc-hint">aperte <b>${[...new Set([app.startLabel(), L(app).ok])].join('</b> ou <b>')}</b></p>`,
    act: { go: () => flow.go('main') },
    back: () => {},
  });

  flow.add('main', {
    render: () => {
      const modes = MODES.filter((m) => m.ready).map((m, i) =>
        `<button class="mn-item" data-nav="mode-${m.id}" data-act="mode" data-mode="${m.id}"${i === 0 ? ' data-default' : ''}>
          <b>${m.label}</b><small>${m.desc}</small></button>`).join('');
      return `<h2>Menu principal</h2>
        <div class="mn-list">${modes}
          <button class="mn-item" data-nav="controls" data-act="controls"><b>Controles</b><small>Teclado e controles</small></button>
        </div>${navHint(app)}`;
    },
    act: {
      mode: (el) => { const m = el.dataset.mode; if (m === 'quick') flow.go('teams'); },
      controls: () => flow.go('controls'),
    },
    back: () => flow.reset('title'),
  });

  flow.add('teams', {
    render: () => {
      const home = teamById(S.home), away = teamById(S.away);
      const k = matchKits(home, away);
      return `<h2>Escolha os times</h2>
        <div class="tm-row">
          ${teamCard('home', 'Casa', home, k.home, { you: S.side === 0 })}
          <span class="tm-vs">×</span>
          ${teamCard('away', 'Visitante', away, k.away, { you: S.side === 1, alt: k.awayAlt })}
        </div>
        ${optRow('side', 'Você controla', `${esc((S.side ? away : home).name)} <small>(${S.side ? 'visitante' : 'casa'})</small>`)}
        <div class="sc-btns">
          <button class="primary" data-nav="next" data-act="ok">Continuar</button>
          <button data-nav="back" data-act="back">Voltar</button>
        </div>${navHint(app, { adjust: true })}`;
    },
    adjust: (key, dir) => {
      const ids = TEAM_DB.map((t) => t.id);
      if (key === 'home') S.home = cycle(ids, S.home, dir);
      else if (key === 'away') S.away = cycle(ids, S.away, dir);
      else if (key === 'side') S.side = S.side ? 0 : 1;
      app.saveSetup();
    },
    act: {
      next: () => flow.panel.move(1), // Enter num time passa para o próximo campo
      ok: () => flow.go('options'),
      back: () => flow.back(),
    },
  });

  flow.add('options', {
    render: () => {
      const home = teamById(S.home), away = teamById(S.away), k = matchKits(home, away);
      const rows = OPTIONS.map((o) => {
        const v = o.values.find(([x]) => x === S[o.key]) || o.values[0];
        return optRow(o.key, o.label, v[1]);
      }).join('');
      return `<h2>Opções da partida</h2>
        <div class="sc-line">
          <span class="sc-team"><i style="background:${hex(k.home.shirt)}"></i>${esc(home.name)}</span>
          <span class="sc-vs">×</span>
          <span class="sc-team">${esc(away.name)}<i style="background:${hex(k.away.shirt)}"></i></span>
        </div>
        <div class="sc-opts">${rows}</div>
        <div class="sc-btns">
          <button class="primary" data-nav="play" data-act="play" data-default>Jogar</button>
          <button data-nav="back" data-act="back">Voltar</button>
        </div>${navHint(app, { adjust: true })}`;
    },
    adjust: (key, dir) => {
      const o = OPTIONS.find((x) => x.key === key);
      if (!o) return;
      S[key] = cycle(o.values.map(([v]) => v), S[key], dir);
      app.saveSetup();
      app.preview(key); // horário e qualidade aparecem na hora, atrás do menu
    },
    act: { play: () => app.startMatch(), back: () => flow.back() },
  });

  flow.add('controls', {
    render: (p) => {
      const dev = p.dev || app.family();
      const tabs = Object.keys(DEVICE_NAMES).map((d) => `<span class="${d === dev ? 'on' : ''}">${DEVICE_NAMES[d]}</span>`).join('');
      const secs = controlSections(LABELS[dev], dev).map(([title, rows]) =>
        `<section><h3>${title}</h3><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></section>`).join('');
      return `<h2>Controles</h2>
        <div class="sc-opt sc-tabs" data-nav="dev" data-adj="dev" role="option">${arrows(`<span class="tabs">${tabs}</span>`)}</div>
        <div class="ct-grid">${secs}</div>
        <div class="sc-btns"><button class="primary" data-nav="back" data-act="back">Voltar</button></div>
        ${navHint(app, { adjust: true })}`;
    },
    adjust: (key, dir, p) => { p.dev = cycle(Object.keys(DEVICE_NAMES), p.dev || app.family(), dir); },
    act: { back: () => flow.back() },
  });

  const board = () => {
    const b = app.board();
    return scoreLine(b.left, b.right, b.a, b.b) + statsTable(b.rows);
  };

  flow.add('pause', {
    render: () => `<h2>Pausado</h2>${board()}
      <div class="sc-btns sc-col">
        <button class="primary" data-nav="resume" data-act="resume">Continuar</button>
        <button data-nav="restart" data-act="restart">Reiniciar partida</button>
        <button data-nav="controls" data-act="controls">Controles</button>
        <button data-nav="quit" data-act="quit">Sair para o menu</button>
      </div>${navHint(app)}`,
    act: {
      resume: () => app.resume(), restart: () => app.restart(),
      controls: () => flow.go('controls'), quit: () => app.quitToMenu(),
    },
    back: () => app.resume(),
    start: () => app.resume(),
  });

  flow.add('halftime', {
    render: () => `<h2>Intervalo</h2>${board()}
      <div class="sc-btns"><button class="primary" data-nav="resume" data-act="resume">Segundo tempo</button></div>
      <p class="sc-hint">aperte <b>${L(app).ok}</b></p>`,
    act: { resume: () => app.resume() },
    back: () => {},
    start: () => app.resume(),
  });

  flow.add('fulltime', {
    render: () => {
      return `<h2>Fim de jogo</h2><p class="sc-sub">${esc(app.result())}</p>${board()}
        <div class="sc-btns">
          <button class="primary" data-nav="again" data-act="again">Revanche</button>
          <button data-nav="teams" data-act="teams">Trocar times</button>
          <button data-nav="menu" data-act="menu">Menu principal</button>
        </div>${navHint(app, { back: false })}`;
    },
    act: { again: () => app.rematch(), teams: () => app.changeTeams(), menu: () => app.quitToMenu() },
    back: () => {},
    start: () => app.rematch(),
  });
}
