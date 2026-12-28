// Dirige os dois jogos de tools/dupla.html: o tempo é simulado (o navegador para os quadros de
// página escondida), a rede também, e cada lado joga pelo robô ou pelo que se mandar.
//
//   await D.abre({ ida: 80, treme: 20, perde: 2 })    espera os jogos carregarem e os liga
//   const r = D.comeca({ modo: 'golzinho', lugar: 'rua' })   os dois entram; r[0] e r[1]: o resultado
//   D.comeca({}, D.carreira({ slots: [9, 7] }))   os dois no mesmo time, cada um na sua vaga, no estádio
//   await D.passa(ms, { desenha })   anda o tempo dos dois (desenha: 0 não desenha)
//   D.estado()                       onde cada um está, para conferir
//   D.robo[i] = (jogo, inp) => inp   quem segura o controle de cada lado (null: ninguém)
import { par } from './rede/par.js';

const F = [...document.querySelectorAll('iframe')];
export const T = { agora: 5000 };
let filas = [], n = 0;
const relogio = { agora: () => T.agora, depois: (ms, fn) => { filas.push({ em: T.agora + Math.max(0, ms), n: n++, fn }); } };
export const jogo = [null, null];
export let elos = null, salas = null;
export const robo = [null, null];
export const erros = [];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let semente = 7;
const sorteia = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };

// Prende um jogo ao tempo daqui: sem o laço do navegador, com o relógio e o controle nossos.
export async function prende(i) {
  const w = F[i].contentWindow;
  for (let k = 0; k < 200 && !(w.__game && !w.document.body.classList.contains('carregando')); k++) await espera(100);
  const g = jogo[i] = w.__game;
  g.dela = w;
  g.renderer.setAnimationLoop(null);
  w.requestAnimationFrame = (fn) => w.setTimeout(() => fn(T.agora), 4); // a montagem da quadra espera quadros
  w.performance.now = () => T.agora;
  w.addEventListener('error', (e) => erros.push([i, e.message]));
  w.addEventListener('unhandledrejection', (e) => erros.push([i, String(e.reason && e.reason.stack || e.reason)]));
  const lido = g.input.sample.bind(g.input);
  g.input.sample = () => { const inp = lido(); return robo[i] ? robo[i](g, inp, w) || inp : inp; };
  g.desenho = g.session.draw;
  return g;
}

export async function abre(rede = {}) {
  await Promise.all([prende(0), prende(1)]);
  elos = par({ ida: 60, treme: 10, perde: 0, ...rede, relogio, sorteia });
  const pessoa = ['Ana', 'Beto'];
  salas = elos.map((elo, eu) => ({ codigo: 'TESTE', nome: 'Bancada', eu, elo, jogador: pessoa[eu], outro: { nome: pessoa[1 - eu] }, estado: 'aberta', onestado() {}, convite: () => 'x', resumo() {}, sai() {} }));
  return 'ligados';
}

// Recarrega a página do lado i no meio do jogo, como quem apertou F5, e o liga de novo. O recado
// de volta do outro lado chega como chegaria ao lobby.
export async function recarrega(i) {
  elos[0].derruba();
  const carregou = new Promise((r) => F[i].addEventListener('load', r, { once: true }));
  F[i].contentWindow.location.reload();
  await carregou; await prende(i);
  fim[i] = null;
  elos[i].onestado = () => {};
  elos[i].onmsg = (m) => { if (m.j === 'volta') jogo[i].app.online.volta(salas[i], m).then((r) => { fim[i] = r; }); };
  elos[1 - i].religa({ novo: true }); // é o outro que vê a página nova
}

export const S0 = (mais = {}) => ({
  fase: 'partida', juntos: false, modo: 'golzinho', lugar: 'rua', hora: 'tarde', regra: { gols: 5, tempo: 180, moral: true }, nivel: 'normal', rival: 'cactos',
  gente: [{ nome: 'Ana', craque: null, time: 'mare', uniforme: 'auto' }, { nome: 'Beto', craque: null, time: 'trovao', uniforme: 'auto' }], ...mais,
});
export const fim = [null, null];
export function comeca(mais, receita) {
  fim[0] = fim[1] = null;
  jogo.forEach((g, i) => { g.app.online.comeca(salas[i], S0(mais), receita && receita(g)).then((r) => { fim[i] = r; }); });
  return fim;
}
// A partida da carreira em dupla. fora: por que cada um assiste ('lesionado', ...), ou nada.
export const carreira = ({ slots = [9, 7], fora = [], duration = 120 } = {}) => () => ({
  confere: (S) => S,
  descreve: (S, seed) => ({
    seed, difficulty: 'normal', duration, time: 'day', campo: null, regra: null, poster: { title: 'Carreira', info: 'Em dupla' }, endScreen: null,
    users: slots.map((slot, i) => (fora[i] ? { team: 0, fora: fora[i] } : { team: 0, lock: { slot } })), gente: [{ nome: 'Ana', cor: '#ffe14a' }, { nome: 'Beto', cor: '#4ad2ff' }],
  }),
});

// Joga de verdade, o bastante para sair gol: vai na bola, corre para o gol e chuta de perto.
export function boneco(g, inp) {
  const m = g.match, c = m.controlled, k = m.tick, b = m.ball;
  if (!c || g.state !== 'play') return inp;
  const C = m.campo, dir = (c.team === 0 ? 1 : -1) * (m.half === 2 ? -1 : 1), dela = m.owner === c, gx = dir * C.halfLength, longe = Math.hypot(gx - c.x, c.z);
  const x = dela ? gx - c.x : b.x + b.vx * 0.25 - c.x, z = dela ? -c.z + Math.sin(k / 40 + c.team) * 3 : b.z + b.vz * 0.25 - c.z, d = Math.hypot(x, z) || 1, chuta = dela && longe < Math.max(6, C.zona ? C.halfLength - C.zona : 9);
  const f = k % 26;
  return { ...inp, moveX: x / d, moveZ: z / d, sprint: k % 200 < 120, shootHeld: chuta && f < 9, shootPressed: chuta && f === 0, shootReleased: f === 9, passPressed: dela && !chuta && k % 97 === 0, moralPressed: k % 131 === 0 };
}

// Um quadro (60 por segundo) de cada jogo. desenha: 1 em cada tantos quadros é desenhado.
export async function passa(ms, { desenha = 0, folego = 60 } = {}) {
  const fimEm = T.agora + ms;
  let k = 0;
  while (T.agora < fimEm) {
    T.agora += 1000 / 60;
    for (;;) {
      let m = -1;
      for (let q = 0; q < filas.length; q++) if (filas[q].em <= T.agora && (m < 0 || filas[q].em < filas[m].em || (filas[q].em === filas[m].em && filas[q].n < filas[m].n))) m = q;
      if (m < 0) break;
      filas.splice(m, 1)[0].fn();
    }
    k++;
    for (const g of jogo) {
      g.session.draw = desenha && k % desenha === 0 ? g.desenho : () => {};
      g.loopFrame(1 / 60);
    }
    if (k % folego === 0) await espera(0); // as promessas dos jogos andam
  }
  jogo.forEach((g) => { g.session.draw = g.desenho; });
  return estado();
}
// Um quadro desenhado dos dois, para a foto.
export function desenha() { jogo.forEach((g) => { g.session.draw = g.desenho; g.renderFrame(1 / 60); }); return estado(); }

export function estado() {
  return jogo.map((g) => {
    const J = g.app.online.atual, P = J && J.P, m = g.match;
    return { state: g.state, tela: g.flow.cur, tick: m.tick, placar: m.score.join('x'), fase: m.phase, t: P && P.t, atraso: P && P.atraso, ritmo: P && +P.ritmo.toFixed(3), confere: P && P.conferidos, espera: P && Math.round(P.esperando), vezes: P && P.vezes, parou: J && J.parou && J.parou.onde, conta: J && +J.conta.toFixed(1), diz: (g.dela.document.querySelector('#junto.show b') || {}).textContent };
  });
}
