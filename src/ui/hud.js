// Tela da partida: placar, radar, ficha do jogador, força do chute e mensagens de
// lance. Mesma linguagem dos menus: blocos com as tintas dos clubes, letra de cartaz e papel.
//
// Nenhum botão aparece aqui, nunca: a lista deles mora em Opções, Controles.
//
// Tudo aqui roda a cada quadro, então nada é escrito no DOM sem ter mudado (put) e
// o radar é um canvas redesenhado a 20 Hz. O que só existe na quadra está em hud-quadra.js.
import { MATCH, TEAMS } from '../config.js';
import { attackDir } from '../sim/match.js';
import { notasDe, perfilDe } from '../sim/attributes.js';
import { crestURL } from '../data/crests.js';
import { themeOf, themeVars, hex, contrast, PAPER, INK } from './theme.js';
import { esc } from './html.js';
import { HudQuadra } from './hud-quadra.js';

const $ = (id) => document.getElementById(id);

const RESTART = { corner: 'Escanteio', goalkick: 'Tiro de meta', throwin: 'Lateral', foul: 'Falta', offside: 'Impedimento', penalty: 'Pênalti' };

const MARKUP = `
  <div id="board"><span class="pl-time" id="pl0"></span><span class="pl-gols"><b id="s0">0</b><b id="s1">0</b></span><span class="pl-time" id="pl1"></span><span class="pl-relogio"><b id="clock">00:00</b><i id="added"></i></span></div>
  <div id="ficha"></div>
  <div id="tarja"></div>
  <div id="msg"></div>
  <div id="gol"></div>
  <div id="replayTag"><b>Repetição</b><span id="replayDe"></span></div>
  <div id="plabel"></div>
  <div id="jogador"><div id="forca"><i></i></div><b id="jgNum"></b><span id="jgNome"></span><span id="jgJeito"></span><i id="folego"><i></i></i></div>
  <canvas id="radarCampo"></canvas>`;

export class Hud {
  constructor() {
    this.root = $('hud');
    this.root.innerHTML = MARKUP;
    this.el = {};
    for (const id of ['board', 's0', 's1', 'clock', 'added', 'ficha', 'tarja', 'msg', 'gol', 'replayDe', 'jogador', 'forca', 'jgNum', 'jgNome', 'jgJeito', 'folego', 'radarCampo']) this.el[id] = $(id);
    this.fill = this.el.forca.firstElementChild; this.breath = this.el.folego.firstElementChild;
    this.now = new Map();    // última coisa escrita em cada elemento
    this.msgT = 0; this.golT = 0;
    this.opt = { radar: true };
    // Times como a simulação os vê e a ordem na tela: a casa fica sempre à esquerda.
    this.teams = TEAMS.map((t) => ({ ...t, kit: t }));
    this.order = [0, 1]; this.themes = this.teams.map(themeOf);
    this.session = null; this.match = null;
    this.radarT = 0; this.clockT = 0;
    this.dots = null;
    this.quadra = new HudQuadra(this);
  }

  // Escreve só se mudou. kind: 'text' | 'html' | 'class' | nome de propriedade de estilo.
  put(el, kind, v) {
    let m = this.now.get(el);
    if (!m) this.now.set(el, (m = {}));
    if (m[kind] === v) return;
    m[kind] = v;
    if (kind === 'text') el.textContent = v; else if (kind === 'html') el.innerHTML = v; else if (kind === 'class') el.className = v; else el.style.setProperty(kind, v);
  }

  // ---------- montagem ----------

  // Chamado pela sessão (nome, sigla e camisa); setMatch completa com o time inteiro.
  setTeams(teams, order = [0, 1]) { this.order = order; this.teams = teams.map((t) => ({ ...t, kit: t.kit || { shirt: t.shirt } })); }

  setMatch(session) {
    const m = this.match = session.match, gente = session.spec.gente || [];
    this.session = session;
    this.teams = session.teams; this.order = session.order;
    this.themes = this.teams.map(themeOf);
    const rivais = m.users.length > 1 && m.hum.every((L) => L.length === 1); // um contra o outro: o nome de cada um no time dele
    this.order.forEach((t, k) => {
      const el = $(`pl${k}`), T = this.teams[t], dono = rivais && gente[m.hum[t][0].n];
      el.style.cssText = themeVars(this.themes[t]);
      el.innerHTML = `<img src="${crestURL(T, 72)}" alt=""><b>${esc(T.short)}${dono ? `<small>${esc(dono.nome)}</small>` : ''}</b>`;
    });
    this.dots = this.dotColors();
    this.now.clear();
    // Quadra de 30 m para baixo cabe inteira na tela: ali o radar só atrapalha.
    this.campo = m.campo; this.mudaRadar();
    this.quadra.monta(m);
    this.clear();
  }

  mudaRadar() {
    const C = this.campo, el = this.el.radarCampo;
    this.rx = null;
    el.classList.toggle('some', !this.opt.radar || !C || C.halfLength < 20);
    el.classList.toggle('de-quadra', !!C && C.pequeno);
  }

  // Cores dos pontos do radar: a camisa de cada um, clareada se sumir no fundo escuro.
  dotColors() {
    const pick = (T) => [T.kit.shirt, T.kit.p2, T.kit.trim, T.kit.socks].find((c) => c != null && contrast(c, INK) > 3) ?? PAPER;
    const a = pick(this.teams[0]);
    let b = pick(this.teams[1]);
    if (contrast(a, b) < 1.25) b = contrast(a, PAPER) > 1.6 ? PAPER : 0xff6b4a; // iguais de longe
    return [hex(a), hex(b)];
  }

  setOptions(o) { Object.assign(this.opt, o); this.mudaRadar(); }

  clear() {
    this.msgT = this.golT = 0;
    this.el.msg.classList.remove('show'); this.el.gol.classList.remove('show');
    this.el.ficha.classList.remove('show');
    this.clockT = 0; this.radarT = 0;
  }

  // Entrada em campo: quem está diante da câmera (session.introFace(), null = ninguém).
  face(p) {
    const el = this.el.tarja, id = p ? p.id : null;
    if (id === this.faceId) return;
    this.faceId = id;
    el.classList.remove('show');
    if (!p) return;
    el.style.cssText = themeVars(this.themes[p.team]);
    el.innerHTML = `<b class="ta-num">${esc(p.number)}</b><span class="ta-nome">${esc(p.name)}</span><span class="ta-pos">${esc(p.pos)}, ${esc(this.teams[p.team].name)}</span>`;
    void el.offsetWidth; el.classList.add('show');
  }

  // Na repetição, só o nome de quem marcou.
  setReplay(on) {
    document.body.classList.toggle('replay', on);
    if (on) { this.golT = this.msgT = 0; this.el.gol.classList.remove('show'); this.el.msg.classList.remove('show'); }
  }

  // ---------- lances ----------

  // team: índice da simulação (pinta a tira com as tintas dele).
  say(title, detail = '', seconds = 1.6, team = -1) {
    const el = this.el.msg;
    el.style.cssText = team >= 0 ? themeVars(this.themes[team]) : '';
    el.innerHTML = `<b>${esc(title)}</b>${detail ? `<span>${esc(detail)}</span>` : ''}`;
    el.className = `show${team >= 0 ? ' do-time' : ''}`;
    this.msgT = seconds;
  }

  nameOf(id) { const m = this.match, p = m && id >= 0 ? m.players[id] : null; return p && m.nameOf ? m.nameOf(p) : ''; }

  // O placar pula e o nome de quem marcou aparece ao lado dele. Com a comemoração ligada
  // (Opções), passa também o cartaz.
  goal(e) {
    const T = this.teams[e.team], m = this.match, el = this.el.gol;
    const who = this.nameOf(e.scorer), last = m.ledger ? m.ledger.events[m.ledger.events.length - 1] : null;
    let help = '';
    if (last && last.type === 'goal' && last.assist != null) { const p = m.players.find((q) => q.pid === last.assist); if (p) help = `Passe de ${m.nameOf(p)}`; }
    const text = e.own ? `Contra, de ${who || 'defensor'}` : who || T.name, quando = e.vale > 1 ? 'Vale 2 · ' : m.campo.pequeno ? '' : `${m.minute()}’ · `;
    const resto = `${quando}${T.name}${help ? ` · ${help}` : ''}`;
    this.put(this.el.replayDe, 'text', text);
    if (m.comemora) {
      el.style.cssText = themeVars(this.themes[e.team]);
      el.innerHTML = `<div class="gol-tinta"></div><div class="gol-letra"><b>Gol</b></div><div class="gol-autor"><img src="${crestURL(T, 160)}" alt=""><p><b>${esc(text)}</b><span>${esc(resto)}</span></p></div>`;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      this.golT = 2.7; this.msgT = 0; this.el.msg.classList.remove('show');
    } else this.say(e.own ? text : who ? `Gol de ${who}` : 'Gol', resto, 2.2, e.team);
    const n = this.el[`s${Math.max(0, this.order.indexOf(e.team))}`];
    n.classList.remove('pula'); void n.offsetWidth; n.classList.add('pula');
  }

  onEvent(e) {
    const team = this.teams[e.team];
    if (this.quadra.evento(e)) return;
    if (e.type === 'goal') this.goal(e);
    else if (e.type === 'post') this.say('Na trave!', '', 1.3);
    else if (e.type === 'stoppage' && e.minutes > 0) this.say(`Mais ${e.minutes | 0}`, 'de acréscimo', 2.2);
    else if (e.type === 'card') this.card(e);
    else if (e.type === 'whistle') this.say(e.half === 1 ? 'Intervalo' : 'Fim de jogo', '', 1.7);
    else if (e.type === 'sub') this.say('Troca', `Entra ${e.in.name || 'reserva'}, sai ${e.out.name || 'titular'}`, 3, e.team);
    else if (e.type === 'injury') this.say('Lesão', this.nameOf(e.id), 2.4, e.team);
    else if (e.type === 'out' && RESTART[e.kind]) this.say(RESTART[e.kind], team ? team.name : '', e.kind === 'penalty' ? 2.4 : 1.4, e.team);
  }

  card(e) {
    this.say(e.color === 'yellow' ? 'Amarelo' : 'Vermelho', `${this.nameOf(e.id)}${e.second ? ', segundo amarelo' : ''}`, 2.6);
    this.el.msg.insertAdjacentHTML('afterbegin', `<i class="cartao cartao-${e.color === 'yellow' ? 'amarelo' : 'vermelho'}"></i>`);
  }

  // ---------- a cada quadro ----------

  update(match, dt) {
    const E = this.el;
    if (match !== this.match) return; // sessão montando outra partida
    if (this.msgT > 0 && (this.msgT -= dt) <= 0) E.msg.classList.remove('show');
    if (this.golT > 0 && (this.golT -= dt) <= 0) E.gol.classList.remove('show');

    if (match.rua) this.quadra.update(match, dt); else this.clock(match);
    this.put(E.s0, 'text', match.score[this.order[0]]);
    this.put(E.s1, 'text', match.score[this.order[1]]);

    this.player(match);
    if (this.opt.radar && (this.radarT -= dt) <= 0) { this.radarT = 0.05; this.radar(match); }
    if (match.lock && (this.fichaT = (this.fichaT || 0) - dt) <= 0) { this.fichaT = 0.25; this.careerCard(); }
  }

  // No acréscimo o relógio para nos 45 (ou 90) e o quadro ao lado mostra quantos minutos vão
  // ser jogados.
  clock(match) {
    const cap = match.half === 1 ? MATCH.displayMinutes / 2 : MATCH.displayMinutes, added = match.addedShown ? match.added[match.half - 1] | 0 : 0;
    const sec = Math.floor(Math.min(cap + added + 1, (match.time / match.duration) * MATCH.displayMinutes) * 60);
    this.put(this.el.clock, 'class', '');
    this.put(this.el.clock, 'text', `${String((sec / 60) | 0).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`);
    this.put(this.el.added, 'text', added ? `+${added}` : '');
  }

  // Jogador controlado: número, nome, o que ele tem de melhor, fôlego e força do chute ou do passe.
  player(match) {
    const E = this.el, c = match.controlled;
    this.put(E.jogador, 'class', c && !match.demo ? 'show' : '');
    if (!c) return;
    if (c !== this.who || c.pid !== this.whoPid) {
      this.who = c; this.whoPid = c.pid;
      this.put(E.jgNum, 'text', c.number ?? c.slot + 1);
      this.put(E.jgNome, 'text', (match.nameOf && match.nameOf(c)) || this.teams[c.team].name);
      const jeito = perfilDe(c), melhor = notasDe(c).slice(0, jeito ? 2 : 3);
      this.put(E.jgJeito, 'html', `${jeito ? `<b>${jeito}</b>` : ''}${melhor.map((n) => `<span>${n.nome} <b>${n.nota}</b></span>`).join('')}`);
      this.put(E.jogador, '--clube', hex(this.themes[c.team].main)); this.put(E.jogador, '--clube-letra', hex(this.themes[c.team].onMain));
    }
    const st = Math.round(c.stamina * 50) / 50;
    this.put(this.breath, 'transform', `scaleX(${st})`);
    this.put(E.folego, 'class', st < 0.3 ? 'cansado' : '');
    const pass = !(match.charge > 0) && match.passCharge > 0, pw = pass ? match.passCharge : match.charge;
    this.put(E.forca, 'class', pw > 0 ? (pass ? 'show passe' : pw > 0.92 ? 'show cheio' : 'show') : '');
    if (pw > 0) this.put(this.fill, 'transform', `scaleX(${pw.toFixed(3)})`);
  }

  // Radar: todos, a bola, quem você controla e para onde ataca.
  radar(match) {
    const cv = this.el.radarCampo, { halfLength: HL, halfWidth: HW } = match.campo;
    if (!this.rx) {
      const r = cv.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); this.rx = cv.getContext('2d');
      if (!this.sizeHook) { this.sizeHook = true; window.addEventListener('resize', () => { this.rx = null; }); }
      this.rbg = null;
    }
    const g = this.rx, W = cv.width, H = cv.height, pad = H * 0.075, sx = (W - 2 * pad) / (2 * HL), sz = (H - 2 * pad) / (2 * HW);
    const X = (x) => pad + (x + HL) * sx, Z = (z) => pad + (z + HW) * sz;
    if (!this.rbg) this.rbg = this.radarField(match.campo, W, H, X, Z, sx, sz);
    g.clearRect(0, 0, W, H);
    // Metade que o jogador ataca, um tom mais clara.
    const dir = attackDir(match.U.team);
    g.fillStyle = 'rgba(243,245,244,.13)'; g.fillRect(dir > 0 ? W / 2 : pad, pad, W / 2 - pad, H - 2 * pad);
    g.drawImage(this.rbg, 0, 0);
    const R = H * 0.036, c = match.controlled;
    for (const p of match.players) {
      if (p.sentOff) continue;
      const x = X(Math.max(-HL, Math.min(HL, p.x))), y = Z(Math.max(-HW, Math.min(HW, p.z)));
      g.beginPath();
      if (p.team === 0) g.arc(x, y, R, 0, 6.3); else { const q = R * 1.25; g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.closePath(); }
      g.fillStyle = this.dots[p.team]; g.fill();
      if (p === c) { g.lineWidth = R * 0.75; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, R * 2, 0, 6.3); g.stroke(); }
    }
    const b = match.ball;
    g.beginPath(); g.arc(X(Math.max(-HL, Math.min(HL, b.x))), Z(Math.max(-HW, Math.min(HW, b.z))), R * 0.85, 0, 6.3);
    g.fillStyle = '#fff'; g.fill(); g.lineWidth = R * 0.6; g.strokeStyle = '#15181c'; g.stroke();
  }

  radarField(C, W, H, X, Z, sx, sz) {
    const { halfLength: HL, halfWidth: HW } = C;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(243,245,244,.62)'; g.lineWidth = Math.max(1, H * 0.009);
    g.strokeRect(X(-HL), Z(-HW), 2 * HL * sx, 2 * HW * sz);
    g.beginPath(); g.moveTo(X(0), Z(-HW)); g.lineTo(X(0), Z(HW)); g.stroke();
    g.beginPath(); g.ellipse(X(0), Z(0), C.centerRadius * sx, C.centerRadius * sz, 0, 0, 6.3); g.stroke();
    for (const s of [-1, 1]) g.strokeRect(s < 0 ? X(-HL) : X(HL - C.boxDepth), Z(-C.boxHalfWidth), C.boxDepth * sx, 2 * C.boxHalfWidth * sz);
    return c;
  }

  // Carreira de jogador: a nota da partida e o que ele já fez.
  careerCard() {
    const L = this.session && this.session.live().lock;
    this.put(this.el.ficha, 'class', L ? 'show' : '');
    if (!L) return;
    const up = L.last && this.match.time - L.last.t < 3 && Math.abs(L.last.delta) >= 0.05 ? (L.last.delta > 0 ? 'sobe' : 'cai') : '';
    this.put(this.el.ficha, 'html', `<span class="fi-nota ${up}"><b>${L.rating.toFixed(1).replace('.', ',')}</b><small>nota</small></span><span class="fi-nome"><b>${esc(L.name)}</b><small>${esc(L.pos)}, camisa ${L.number}</small></span><span class="fi-num"><b>${L.goals}</b><small>${L.goals === 1 ? 'gol' : 'gols'}</small></span><span class="fi-num"><b>${L.assists}</b><small>${L.assists === 1 ? 'passe' : 'passes'} para gol</small></span>`);
  }
}
