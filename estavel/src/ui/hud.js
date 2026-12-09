import { MATCH, TEAMS } from '../config.js';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// Nomes dos botões por dispositivo. No controle a ação segue a POSIÇÃO do botão
// (baixo = passe, direita = chute...), então no Switch o passe fica no B.
const LABELS = {
  keyboard: {
    move: 'WASD / setas', sprint: 'Shift', pass: 'J', through: 'I', shoot: 'K', lob: 'L',
    skill: 'U', close: 'H', switch: 'L', start: 'Enter', finesse: 'O', chip: 'P',
    ok: 'Enter', back: 'Esc', pause: 'Esc',
  },
  xbox: {
    move: 'Analógico esquerdo / direcional', sprint: 'RT', pass: 'A', through: 'Y', shoot: 'B', lob: 'X',
    skill: 'Analógico direito', close: 'LT', switch: 'LB', start: 'Menu', finesse: 'RB', chip: 'LB',
    ok: 'A', back: 'B', pause: 'View',
  },
  ps: {
    move: 'Analógico esquerdo / direcional', sprint: 'R2',
    pass: '<span class="ps ps-x" title="Cruz">✕</span>', through: '<span class="ps ps-t" title="Triângulo">△</span>',
    shoot: '<span class="ps ps-o" title="Círculo">○</span>', lob: '<span class="ps ps-s" title="Quadrado">□</span>',
    skill: 'Analógico direito', close: 'L2', switch: 'L1', start: 'Options', finesse: 'R1', chip: 'L1',
    ok: '<span class="ps ps-x" title="Cruz">✕</span>', back: '<span class="ps ps-o" title="Círculo">○</span>', pause: 'Share',
  },
  nintendo: {
    move: 'Analógico esquerdo / direcional', sprint: 'ZR', pass: 'B', through: 'X', shoot: 'A', lob: 'Y',
    skill: 'Analógico direito', close: 'ZL', switch: 'L', start: '+', finesse: 'R', chip: 'L',
    // Botão pela posição: o de baixo (B) confirma, o da direita (A) volta.
    ok: 'B', back: 'A', pause: '−',
  },
};
export { LABELS };
export const DEVICE_NAMES = { keyboard: 'Teclado', xbox: 'Xbox', ps: 'PlayStation', nintendo: 'Nintendo' };

// Controles completos por dispositivo, em seções, para a tela de controles.
export function controlSections(L, kind = 'keyboard') {
  const kb = kind === 'keyboard';
  const skill = kb ? `<b>${L.skill}</b> + direção` : `<b>${L.skill}</b> (empurre)`;
  return [
    ['Movimento', [
      [`<b>${L.move}</b>`, 'mover'],
      [`<b>${L.sprint}</b>`, 'correr (segure)'],
    ]],
    ['Com a bola', [
      [`<b>${L.pass}</b>`, 'passe'],
      [`<b>${L.through}</b>`, 'passe em profundidade'],
      [`<b>${L.shoot}</b>`, 'chute (segure para dar força)'],
      [`<b>${L.finesse}</b> + <b>${L.shoot}</b>`, 'chute colocado'],
      [`<b>${L.chip}</b> + <b>${L.shoot}</b>`, 'cavadinha'],
      [`<b>${L.lob}</b>`, 'lançamento'],
      [skill, `drible: frente pedalada · diagonal finta · lado corte · trás puxada; com <b>${L.close}</b>, <b>${L.finesse}</b> ou <b>${L.chip}</b> outros dribles`],
      [`<b>${L.close}</b> (segure)`, 'condução curta; com marcador perto, protege a bola'],
      ['Bola chegando', `<b>${L.pass}</b>, <b>${L.through}</b> ou <b>${L.shoot}</b> antes, de primeira`],
    ]],
    ['Sem a bola', [
      [`<b>${L.pass}</b>`, 'bote'],
      [`<b>${L.shoot}</b>`, 'carrinho'],
      [`<b>${L.close}</b> (segure)`, 'cercar: de frente para o atacante, fechando o caminho'],
      [`<b>${L.finesse}</b> (segure)`, 'chama um companheiro para pressionar'],
      [`<b>${L.switch}</b>`, 'trocar de jogador'],
    ]],
    ['Partida', [
      [kb ? `<b>${L.start}</b> ou <b>Esc</b>` : `<b>${L.start}</b> ou <b>${L.pause}</b>`, 'pausa'],
      ...(kb ? [['<b>M</b>', 'liga e desliga o som']] : []),
    ]],
  ];
}

const helpHtml = (L) =>
  `<b>${L.move}</b> mover · <b>${L.sprint}</b> correr<br>` +
  `Com a bola: <b>${L.pass}</b> passe · <b>${L.through}</b> em profundidade · <b>${L.shoot}</b> chute (segure) · <b>${L.lob}</b> lançamento<br>` +
  `Chute: <b>${L.shoot}</b> normal · <b>${L.finesse}</b> + <b>${L.shoot}</b> colocado · <b>${L.chip}</b> + <b>${L.shoot}</b> cavadinha<br>` +
  `Bola chegando: <b>${L.pass}</b>, <b>${L.through}</b> ou <b>${L.shoot}</b> antes para jogar de primeira<br>` +
  `Drible <b>${L.skill}</b>: + frente pedalada · + lado corte · + trás puxada (segure: para e arranca; meia-lua: roleta) · com <b>${L.close}</b>/<b>${L.finesse}</b>/<b>${L.chip}</b> outros · <b>${L.close}</b> (segure) condução curta ou proteção<br>` +
  `Sem a bola: <b>${L.pass}</b> bote · <b>${L.shoot}</b> carrinho · <b>${L.switch}</b> trocar · <b>${L.close}</b> (segure) cercar · <b>${L.finesse}</b> (segure) pressão do companheiro`;

export class Hud {
  constructor() {
    this.score = $('score'); this.clock = $('clock'); this.msg = $('msg');
    this.power = $('power'); this.fill = $('powerFill'); this.stamina = $('staminaFill');
    this.help = $('help'); this.padState = $('padState');
    $('name0').textContent = TEAMS[0].short; $('name1').textContent = TEAMS[1].short;
    $('chip0').style.background = hex(TEAMS[0].shirt); $('chip1').style.background = hex(TEAMS[1].shirt);
    this.board = $('board'); this.replayTag = $('replayTag');
    this.msgT = 0;
    this.last = '';
    this.labels = LABELS.keyboard;
    this.family = 'keyboard';
    // Times como a partida os vê (índice da simulação) e a ordem em que aparecem
    // no placar: a casa fica sempre à esquerda, mesmo quando o jogador é o visitante.
    this.teams = TEAMS.map((t) => ({ name: t.name, short: t.short, shirt: t.shirt }));
    this.order = [0, 1];
  }

  // teams[i] = { name, short, shirt } do time i da simulação; order = [esquerda, direita].
  setTeams(teams, order = [0, 1]) {
    this.teams = teams; this.order = order;
    const set = (id, fn) => { const el = $(id); if (el) fn(el); };
    order.forEach((t, k) => {
      set(`name${k}`, (el) => { el.textContent = teams[t].short; });
      set(`chip${k}`, (el) => { el.style.background = hex(teams[t].shirt); });
    });
    this.last = '';
  }

  // Troca a legenda conforme o dispositivo da última entrada (vem do Input).
  setDevice(info) {
    const L = (info.kind === 'pad' && LABELS[info.family]) || LABELS.keyboard;
    this.family = info.kind === 'pad' && LABELS[info.family] ? info.family : 'keyboard';
    if (L !== this.labels || !this.helpSet) {
      this.labels = L;
      this.helpSet = true;
      if (this.help) this.help.innerHTML = helpHtml(L);
      if (this.msgT === Infinity) this.showFulltime(); // atualiza o "aperte X" na tela final
    }
    if (this.padState) {
      // textContent: o nome vem do driver, não entra como HTML.
      this.padState.textContent = info.pads > 0
        ? `Controle conectado: ${info.name || 'controle'}${info.guessed ? ' (botões estimados)' : ''}`
        : '';
      this.padState.classList.toggle('show', info.pads > 0);
    }
  }

  // Nome do botão de início do dispositivo atual, sem HTML (para as telas).
  get startLabel() { return this.labels.start.replace(/<[^>]*>/g, ''); }
  get helpText() { return helpHtml(this.labels); }

  showFulltime() {
    this.show(`Fim de jogo<small>${this.startLabel} para jogar de novo</small>`, Infinity);
  }

  show(html, seconds, cls = '') {
    this.msg.innerHTML = html;
    this.msg.className = 'show' + (cls ? ' ' + cls : '');
    this.msgT = seconds;
  }

  // Gol: placar pisca e o número do time que marcou "salta"; faixa com a cor do time.
  celebrate(team) {
    const b = this.board;
    if (!b) return;
    b.style.setProperty('--goal', hex(this.teams[team].shirt));
    b.classList.remove('goal'); void b.offsetWidth; b.classList.add('goal'); // reinicia a animação CSS
    const n = $(`s${Math.max(0, this.order.indexOf(team))}`);
    if (n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
    clearTimeout(this.goalTimer);
    this.goalTimer = setTimeout(() => b.classList.remove('goal'), 3200);
  }

  setReplay(on) {
    if (this.replayTag) this.replayTag.classList.toggle('show', on);
    document.body.classList.toggle('replay', on);
  }

  onEvent(e) {
    if (e.type === 'goal') {
      this.msg.style.setProperty('--goal', hex(this.teams[e.team].shirt));
      this.show(`GOL!<small>${this.teams[e.team].name}</small>`, 2.4, 'goal');
      this.celebrate(e.team);
    } else if (e.type === 'fulltime') { /* a tela de fim de jogo cuida disso */ }
    else if (e.type === 'post') this.show('<small>Na trave!</small>', 1.0);
    else if (e.type === 'beaten') this.show('<small>Driblou!</small>', 0.7);
    else if (e.type === 'out') {
      const label = {
        corner: 'Escanteio', goalkick: 'Tiro de meta', throwin: 'Lateral',
        foul: 'Falta', offside: 'Impedimento', penalty: 'Pênalti',
      }[e.kind];
      this.show(`<small>${label} — ${this.teams[e.team] ? this.teams[e.team].name : ''}</small>`, 1.0);
    }
  }

  clear() { this.msgT = 0; this.msg.classList.remove('show'); this.last = ''; }

  update(match, dt) {
    if (this.msgT > 0 && this.msgT !== Infinity) {
      this.msgT -= dt;
      if (this.msgT <= 0) this.msg.classList.remove('show');
    }
    // Duração própria da partida quando a simulação a tiver; senão a do config.
    const dur = match.duration || MATCH.duration;
    const mins = Math.min(MATCH.displayMinutes, (match.time / dur) * MATCH.displayMinutes);
    const mm = String(Math.floor(mins)).padStart(2, '0');
    const ss = String(Math.floor((mins % 1) * 60)).padStart(2, '0');
    const a = match.score[this.order[0]], b = match.score[this.order[1]];
    const text = `${a} – ${b}|${mm}:${ss}`;
    if (text !== this.last) {
      this.last = text;
      // Placar em dois números (para animar o de quem marcou); HTML antigo: texto único.
      const s0 = $('s0'), s1 = $('s1');
      if (s0 && s1) { s0.textContent = a; s1.textContent = b; }
      else this.score.textContent = `${a} – ${b}`;
      this.clock.textContent = `${mm}:${ss}`;
    }
    const c = match.controlled;
    this.stamina.style.width = `${Math.round((c ? c.stamina : 1) * 100)}%`;
    this.stamina.style.background = c && c.stamina < 0.3 ? '#ef4a3a' : '#5fd0ff';
    this.power.classList.toggle('show', match.charge > 0);
    this.fill.style.width = `${Math.round(match.charge * 100)}%`;
  }
}
