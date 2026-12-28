// Cabeceio: quem vai na bola alta, onde a testa a encontra e de quem ela é na disputa.
// Métodos da partida.
//
// Como nas finalizações no ar (acrobatics.js), a bola nunca é puxada. A cada passo, quem está
// perto do caminho dela escolhe o melhor ponto: a que altura (saltando ou em pé), para onde a
// cabeçada vai sair e, daí, para onde a testa tem de apontar. O empurrão que a bola leva vai na
// direção da testa: ela fica entre o lado de onde a bola vem e o lado para onde vai. Quando só
// falta o tempo do gesto, ele ajeita os últimos passos, se vira e sobe, e a testa chega lá no
// passo exato em que a bola passa (bateNoAr, que chama header, aerial.js).
//
// Disputa: na hora em que o primeiro vai subir, quem do outro time chega quase junto sobe
// também, e ali se decide de quem ela é. Quem perde salta ao lado e um palmo mais baixo: a bola
// passa por cima dele.
//
// Campos do jogador com p.action 'header': os das finalizações no ar (acrobatics.js) e
//   acroK  'cabeca' (salta) | 'cabecae' (em pé: o tronco busca a bola) · acroL a perna que sobe
//   acroA, acroE  para onde a testa aponta no contato: rumo (mundo) e inclinação (+ para cima)
//   acroOk  1: acertou, -1: não é dele · headOpp  com quem disputa (id; -1: ninguém)
//   headKind  'goal' | 'clear' | 'pass' | 'flick', ou 'raspa': de costas para onde teria de bater,
//             só tira uma casquinha e ela segue
import { Math } from '../core/mat.js';
import { BALL, PLAYER, SIM_DT as DT } from '../config.js';
import { HL } from './campo.js';
import { angleDiff, clamp } from './util.js';
import { attackDir } from './sides.js';
import { PERNA, corridaAte, decola, viraAte } from './acrobatics.js';

const G = BALL.gravity;
const REAGE = 16;     // passos entre a bola sair de alguém e outro poder cabeceá-la
const JUNTO = 5;      // chegam à bola com até tantos passos de diferença: é disputa
const LONGE = 40;     // até quantos passos à frente ele escolhe o ponto
const PREPARA = 12;   // o último passo e o impulso; em pé, armar o tronco (passos)
const PRESSA = 6;     // com a bola em cima, o mínimo
const PESCOCO = 1;    // quanto a cabeça, com os ombros, vira além do quadril (rad)
const SAI = 0.97, POUSA = 0.9; // altura do quadril ao sair do chão e ao pisar de volta (m)
const EM_PE = 0.86;   // e até onde ele alcança sem saltar, na corrida (m)
const VOA = 6.4;      // o mais rápido que ele anda no ar (m/s)

// Em pé, quanto mais baixa a bola, mais o tronco se dobra: [altura dela, distância à frente do quadril] (m).
const DOBRA = [[1.07, 0.849], [1.2, 0.806], [1.32, 0.755], [1.43, 0.695], [1.52, 0.627], [1.6, 0.554], [1.65, 0.475], [1.69, 0.391], [1.72, 0.304], [1.745, 0.215]];
const naDobra = (y) => {
  for (let i = 1; i < DOBRA.length; i++) if (y <= DOBRA[i][0]) { const a = DOBRA[i - 1], b = DOBRA[i]; return a[1] + (b[1] - a[1]) * clamp((y - a[0]) / (b[0] - a[0]), 0, 1); }
  return DOBRA[DOBRA.length - 1][1];
};

// O corpo com a testa, inclinada de e, numa bola à altura y: salta?, a altura do quadril (h) e a
// bola à frente dele, no rumo do corpo (f) e no da cabeça (t) (m).
const B = { salta: false, h: 0, f: 0, t: 0 };
function corpo(y, e) {
  const s = Math.sin(e), c = Math.cos(e), acima = 0.806 + 0.213 * s + 0.037 * c;
  B.t = 0.213 * c - 0.037 * s; B.h = y - acima; B.salta = B.h > EM_PE;
  B.f = B.salta ? 0.157 - 0.37 * Math.max(0, e) : naDobra(y - acima + 0.843) - 0.213;
  return B;
}

// A saída que ele quer dar à bola em (x, y, z), sem o erro de header: a velocidade dela depois.
const S = { x: 0, y: 0, z: 0 };
function saida(m, p, I, x, y, z) {
  const dir = attackDir(p.team);
  let dx = dir, dz = 0.7 * (Math.sign(z) || 1), h = 14, vy = 6;
  if (I.kind === 'goal') { dx = dir * HL - x; dz = -z; const T = Math.hypot(dx, dz) / (h = 11); vy = (0.6 - y) / Math.max(0.2, T) + 0.5 * G * T; }
  else if (I.kind !== 'clear') {
    dx = I.mate ? I.mate.x + I.mate.vx * 0.7 - x : I.ax * 9; dz = I.mate ? I.mate.z + I.mate.vz * 0.7 - z : I.az * 9;
    const d = Math.hypot(dx, dz), T = clamp(d / 13, 0.45, 1.4);
    h = d / T; vy = (0.3 - y) / T + 0.5 * G * T;
  }
  const l = Math.hypot(dx, dz) || 1;
  S.x = dx / l * h; S.y = vy; S.z = dz / l * h;
  return S;
}

// Como o corpo encaixa na bola i do caminho P (passos de dt s), daqui a n passos da simulação, vindo
// virado para facing: para onde a testa aponta (ang, e) e ele fica virado (F), onde (x, z), a que
// altura fica o quadril (h) e quantos passos passa no ar (ar). null: ela sairia para trás dele.
const N = { F: 0, ang: 0, e: 0, resto: 0, raspa: false, ar: 0, h: 0, x: 0, z: 0, vx: 0, vz: 0 };
function encaixe(m, p, I, P, i, dt, facing, n) {
  const x = P.x[i], y = P.y[i], z = P.z[i];
  saida(m, p, I, x, y, z);
  const vx = (x - P.x[i - 1]) / dt, vy = (y - P.y[i - 1]) / dt, vz = (z - P.z[i - 1]) / dt, nx = S.x - vx, nz = S.z - vz;
  let rumo = Math.atan2(nz, nx), e = clamp(Math.atan2(S.y - vy, Math.hypot(nx, nz)), -0.15, 0.7), raspa = false;
  corpo(y, e);
  const ar = noAr(), chao = n - ar;
  if (chao < PRESSA) return null;
  // Vira o corpo até a cabeça, com folga, alcançar o rumo.
  const d = angleDiff(facing, rumo), vira = Math.max(0, viraAte(Math.min(chao, 20) * DT)), giro = Math.sign(d) * Math.min(vira, Math.max(0, Math.abs(d) - 0.35));
  let resto = d - giro;
  if (Math.abs(resto) > PESCOCO) {
    if (Math.abs(angleDiff(Math.atan2(vz, vx), Math.atan2(S.z, S.x))) > 0.8) return null;
    raspa = true; resto = clamp(resto, -0.4, 0.4); rumo = facing + giro + resto;
    corpo(y, e = 0.85);
    if (B.salta !== ar > 0) return null;
  }
  N.F = facing + giro; N.ang = rumo; N.e = e; N.resto = resto; N.raspa = raspa; N.ar = ar; N.h = B.h; N.vx = vx; N.vz = vz;
  N.x = x - B.f * Math.cos(N.F) - B.t * Math.cos(rumo); N.z = z - B.f * Math.sin(N.F) - B.t * Math.sin(rumo);
  return N;
}
// Quantos passos antes do contato ele sai do chão (B: corpo).
const noAr = () => (B.salta ? Math.round(60 * clamp(Math.sqrt(2 * Math.max(0, B.h - SAI) / G), 0.2, 0.37)) : 0);

export const headingMethods = {
  podeCabecear(p) {
    return p.action === 'none' && this.owner !== p && !p.sentOff && !(p.headCd > 0) && !(p.kickT > 0) && !p.volleyQ
      && !(p.id === this.noPickupId && this.noPickupT > 0) && !(p.role === 'GK' && this.inOwnBox(p)) && !this.prefersControl(p)
      && !(this.offside && p.team === this.offsideTeam && this.offside.has(p.id) && !p.hum); // (impedido, a IA deixa passar)
  },

  // De onde p cabeceia melhor a bola que vem, até o passo ate do caminho dela (P). null: não chega.
  // n: passos até o contato · hora: com quantos passos ele tem de começar.
  planoCabeca(p, P, ate = LONGE) {
    const dir = attackDir(p.team);
    let A = null, I = null;
    for (let i = Math.max(PRESSA - 1, REAGE - 1 - this.tick + this.kickTick); i < P.n && i < ate; i++) {
      const x = P.x[i], y = P.y[i], z = P.z[i], T = (i + 1) * DT;
      if (y < PLAYER.headLow || y > PLAYER.headMax || Math.hypot(x - p.x - p.vx * T, z - p.z - p.vz * T) > 3) continue;
      I ||= this.querCabeca(p, x, z);
      const N = encaixe(this, p, I, P, i, DT, p.facing, i + 1);
      if (!N) continue;
      // Quanto da corrida ele tem de mudar para o corpo chegar lá (1: tudo o que as pernas dão).
      const c = Math.min(i + 1 - N.ar, 21) * DT, esforco = Math.hypot(N.x - p.x - p.vx * T, N.z - p.z - p.vz * T) / (PERNA * c * (c / 2 + N.ar * DT));
      if (esforco > 1) continue;
      const nota = -0.9 * T - 0.6 * esforco * esforco - 0.3 * Math.abs(N.resto) - (N.raspa ? 0.4 : 0) - 0.5 * clamp((1.5 - y) / 0.35, 0, 1) - 0.25 * clamp((N.h - 1.3) / 0.3, 0, 1)
        - (I.kind === 'goal' ? 0.05 * Math.hypot(dir * HL - x, z) : 0);
      if (!A || nota > A.nota) A = { ...N, p, n: i + 1, hora: PREPARA + N.ar, k: N.ar ? 'cabeca' : 'cabecae', L: this.pernaQueSobe(p), bx: x, by: y, bz: z, esforco, nota, kind: N.raspa ? 'raspa' : I.kind };
    }
    return A;
  },

  // Correndo para a bola i do caminho P (passos de dt s): onde o corpo tem de estar para a testa
  // acertá-la (crosses.js, contatoAereo). null: ela sairia para trás dele.
  corpoNaBola(p, P, i, dt) {
    const x = P.x[i], z = P.z[i], dx = x - p.x, dz = z - p.z;
    return encaixe(this, p, this.querCabeca(p, x, z), P, i, dt, dx * dx + dz * dz > 0.6 ? Math.atan2(dz, dx) : p.facing, 60);
  },

  // Salta sobre a perna que vai pisar primeiro; a outra sobe. (+1: sobe a direita.)
  pernaQueSobe(p) { return Math.cos(p.stride) >= 0 ? 1 : -1; },

  // Quem é melhor pelo alto, com sorte.
  forcaNoAlto(A) {
    const p = A.p;
    return (1 - A.esforco) * 0.6 + this.rng() * 0.5 + (A.ar ? 0.15 : 0) + this.attr(p, 'heading') * 0.35 + 1.2 * ((p.height || 1.82) - 1.82) + Math.min(6, p.speed) * 0.035 + (this.humanIntent(p) ? 0.12 : 0) + (p.shield ? 0.2 : 0); // (shield: brigou pelo lugar com o corpo, modos.js)
  },

  // Chamada no fim do passo, com a bola solta: quem vai nela, e se já é hora de subir.
  planejaCabeca() {
    if (this.players.some((q) => q.action === 'header' && !q.acroOk)) return; // já é de quem subiu
    const P = this.bolaNoAr(), ks = this.kickSeq || 0;
    let alta = false;
    for (let i = PRESSA - 1; i < P.n && i < LONGE && !alta; i += 3) alta = P.y[i] >= PLAYER.headLow && P.y[i] <= PLAYER.headMax;
    if (!alta) return;
    // Ganhou a disputa, mas ainda era cedo para ele começar.
    const D = this.cabDono;
    if (D && D.seq === ks) {
      const p = this.players[D.id], A = this.podeCabecear(p) ? this.planoCabeca(p, P, D.em - this.tick + JUNTO) : null;
      if (A) { if (A.n <= A.hora) this.sobeCabeca(A, D.opp); return; }
      this.cabDono = null;
    }
    const tiro = this.time < this.tiroAte ? this.lastTouch.team : -1; // a caminho do gol: os companheiros deixam passar
    const noAr = [this.vaiNoAr(0), this.vaiNoAr(1)];                  // e a quem vai nela de bicicleta ou voleio (acrobatics.js)
    const M = [null, null];
    for (const p of this.players) {
      if (p.team === tiro || noAr[p.team] || !this.podeCabecear(p)) continue;
      const A = this.planoCabeca(p, P);
      if (!A) continue;
      A.s = A.nota + 0.25 * this.attr(p, 'heading') + (p.hum ? 0.4 : 0);
      if (!M[p.team] || A.s > M[p.team].s) M[p.team] = A;
    }
    // Para quem o tempo acaba primeiro.
    const A = M[0] && M[1] ? (M[0].n - M[0].hora <= M[1].n - M[1].hora ? M[0] : M[1]) : M[0] || M[1];
    if (!A || A.n > A.hora) return;
    const q = noAr[1 - A.p.team], f = q ? this.faltaNoAr(q) || q.acro.em - this.tick + 1 : 0;
    if (f) { this.contraNoAr(A, q, f, P); return; }
    const O = M[1 - A.p.team];
    if (O && O.n < A.n - JUNTO) return; // o outro chega bem antes
    if (!O || O.n > A.n + JUNTO) { this.sobeCabeca(A, -1); return; }
    const dele = this.forcaNoAlto(A) >= this.forcaNoAlto(O), W = dele ? A : O, L = dele ? O : A;
    if (W.n > W.hora) this.cabDono = { seq: ks, id: W.p.id, opp: L.p.id, em: this.tick + W.n };
    else if (!this.sobeCabeca(W, L.p.id)) return;
    this.sobeJunto(L, W);
  },

  // Com um adversário indo na bola de bicicleta ou voleio, daqui a f passos: só se chegar antes, ou ganhar dele.
  contraNoAr(A, q, f, P) {
    if (A.n > f + JUNTO) return;
    if (A.n >= f - JUNTO) {
      if (this.forcaNoAlto(A) < 0.95 + this.rng() * 0.5 + (q.hum ? 0.2 : 0)) { A.p.headCd = 0.4; return; } // tira a cabeça
      if (A.n >= f) A = this.planoCabeca(A.p, P, f - 1);
    }
    if (A) this.sobeCabeca(A, q.id);
  },

  // Começa o gesto de A. false: daqui o corpo não chega ao ponto.
  sobeCabeca(A, opp) {
    const p = A.p, T = A.n * DT, O = T - A.ar * DT, U = corridaAte(p, A.x, A.z, T, O, VOA);
    if (U.falta > 0.12) return false;
    this.cabDono = null;
    this.comecaCabeca(A, T, O, U, opp);
    if (p.hum && p.hum.buf) p.hum.buf.t = Math.max(p.hum.buf.t, T + 0.1); // (o pedido vale até a bola chegar)
    return true;
  },
  comecaCabeca(A, T, O, U, opp) {
    const p = A.p;
    // (Correndo, pisa com o quadril mais baixo: o pé alcança o chão à frente dele.)
    decola(p, 'header', A, T, O, U, { hs: A.ar ? SAI : POUSA, h: A.h, teto: 3.8, chao: POUSA - 0.01 * Math.hypot(U.x, U.z), fica: A.ar ? 0.1 : 0.22 });
    p.acroE = A.e; p.headKind = A.kind; p.headOpp = opp;
  },

  // Quem perdeu a disputa sobe junto com W, sem a bola.
  sobeJunto(L, W) {
    const p = L.p, T = W.n * DT, y = W.by - 0.28;
    corpo(y, L.e);
    const ar = noAr(), O = T - ar * DT;
    if (O < PRESSA * DT || O > 0.4) return;
    // Do lado em que ele vem, sem ficar entre a bola e quem vai nela.
    let ux = p.x + p.vx * T - W.x, uz = p.z + p.vz * T - W.z;
    const vl = Math.hypot(W.vx, W.vz) || 1, cx = -W.vx / vl, cz = -W.vz / vl, k = ux * cx + uz * cz, l0 = Math.hypot(ux, uz) || 1;
    if (k > 0.5 * l0) { ux -= k * cx; uz -= k * cz; if (Math.hypot(ux, uz) < 0.05) { ux = -cz; uz = cx; } }
    const l = Math.hypot(ux, uz) || 1, U = corridaAte(p, W.x + ux / l * 0.6, W.z + uz / l * 0.6, T, O, VOA);
    if (Math.hypot(U.px - W.x, U.pz - W.z) < 0.45) return;
    const c = Math.cos(L.F), s = Math.sin(L.F);
    this.comecaCabeca({ ...L, ar, k: B.salta ? 'cabeca' : 'cabecae', h: B.h, x: U.px, z: U.pz, bx: U.px + B.f * c + B.t * Math.cos(L.ang), by: y, bz: U.pz + B.f * s + B.t * Math.sin(L.ang) }, T, O, U, W.p.id);
    p.acroOk = -1;
  },
};
