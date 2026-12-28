// O time com a posse: o desenho (dez lugares pelos cinco corredores do campo), quem
// ocupa cada um, e a busca do espaço livre em volta dele. Chamado por anchorOf
// (tactics.js) e pelo plano de ataque (ai-attack.js).
// Coordenadas do time: x cresce para o gol adversário, z espelhado pelo lado.
//
// Os lugares são sempre os mesmos (dois que dão largura, um que prende a última
// linha, um entre linhas, apoio, pivô atrás da bola, laterais, zagueiros); onde
// fica cada um depende da bola, da linha deles e do momento da jogada. O time os
// reparte de uma vez, pelo menor custo: quem está mais perto, quanto a função
// combina com o lugar, e uma folga para quem já estava nele.
import { Math } from '../core/mat.js';
import { PLAYER, TACTICS as TC } from '../config.js';
import { HL, HW } from './campo.js';
import { clamp, distPointSeg } from './util.js';
import { tempoAte } from './motion.js';
import { attackDir } from './sides.js';
import { fnIndex, fnOf, tacState, withFn } from './tactics.js';

const DA_LINHA = 3.2; // quem abre cola a isto da linha lateral

const V = (k, s = 0) => ({ k, s });
const QUATRO = [V('cb', -1), V('cb', 1), V('lat', -1), V('lat', 1), V('ponta', -1), V('ponta', 1), V('pivo'), V('apoio'), V('elo'), V('nove')];
const TRES = [V('cb', -1), V('cb', 0), V('cb', 1), V('ponta', -1), V('ponta', 1), V('pivo'), V('apoio'), V('inter'), V('elo'), V('nove')];
const VAGO = ['inter', 'elo', 'lat', 'apoio', 'ponta', 'pivo']; // com gente a menos, o que fica vazio primeiro

// Quanto cada função paga (m) para fazer cada lugar: é o que mantém o jeito de cada
// um sem prender ninguém (o lateral que subiu fica de ponta, e o ponta volta).
const CUSTO = {
  CB: { cb: 0, lat: 10, pivo: 12, apoio: 25, inter: 35, ponta: 40, elo: 40, nove: 45 },
  FB: { lat: 0, ponta: 5, cb: 9, pivo: 14, apoio: 12, inter: 12, elo: 22, nove: 30 },
  WB: { ponta: 0, lat: 0, inter: 9, apoio: 10, pivo: 16, elo: 16, cb: 18, nove: 25 },
  DM: { pivo: 0, apoio: 5, cb: 8, inter: 10, lat: 14, elo: 16, ponta: 26, nove: 32 },
  CM: { apoio: 0, inter: 2, pivo: 4, elo: 6, lat: 12, ponta: 14, cb: 18, nove: 20 },
  AM: { elo: 0, inter: 3, apoio: 5, nove: 9, ponta: 9, pivo: 12, lat: 22, cb: 35 },
  WM: { ponta: 0, inter: 5, lat: 7, apoio: 7, elo: 7, nove: 14, pivo: 14, cb: 30 },
  W: { ponta: 0, inter: 3, elo: 6, nove: 7, apoio: 11, lat: 12, pivo: 22, cb: 35 },
  ST: { nove: 0, elo: 2, inter: 5, ponta: 9, apoio: 14, pivo: 28, lat: 30, cb: 40 },
};

const novo = () => ({
  next: 0, seq: -1, at: -9,     // próximo desenho, chute em que foi feito e quando
  L: null,                      // os lugares: X, Z (coordenadas do time) e F (raio da busca de espaço)
  X: new Array(10).fill(0), Z: new Array(10).fill(0), F: new Array(10).fill(0),
  de: new Array(22).fill(-1),   // lugar de cada jogador (índice em L)
  bx: 0, bz: 0, lx: 0, lz: 0,   // a bola que conta (onde o passe vai chegar), e ela sem pressa
  lado: 1, para: -1,            // lado da bola; quem a tem ou vai recebê-la
  frente: 10,                   // adversários de linha entre a bola e o gol deles
  contra: 0, area: false,       // até quando o time acelera; bola na ponta perto da área
  pronto: 0,                    // quantos dos quatro da frente (0 a 1) já chegaram aos lugares deles
  cruza: 0,                     // até quando a área é atacada (cruzamento saindo)
  v: [0, 0], vT: [0, 0],        // cada lado: 0 ponta aberto, 1 ponta por dentro e lateral aberto
  over: 0, vai: 0, runSeq: -1, invAt: -9, veio: -1, veioEm: -9, // ai-runs.js e ai-pass.js: ultrapassagem, movimento contrário, passe já lido, última inversão, de quem a bola veio
});

// O desenho do time T, refeito a cada TC.shapeEvery s e assim que um passe sai: o
// time se ajusta enquanto a bola viaja, não depois que ela chega.
export function shapeOf(m, T) {
  const st = tacState(m, T), S = st.shape || (st.shape = novo());
  if (m.time >= S.next || m.time < S.at - 0.5 || (m.kickSeq || 0) !== S.seq) desenha(m, T, st, S);
  return S;
}

// Vai sair um cruzamento: a área é atacada já, não quando a bola estiver no ar.
export function atacaArea(m, T, dura = 1.8) { const S = shapeOf(m, T); S.cruza = Math.max(S.cruza, m.time + dura); S.next = 0; }

// Lugar de p no desenho ('nove', 'ponta', 'lat'...); '' se ainda não tem.
export const placeOf = (S, p) => (S.L && S.de[p.id] >= 0 && S.L[S.de[p.id]] ? S.L[S.de[p.id]].k : '');

export function attackSpot(m, p) {
  const S = shapeOf(m, p.team), i = S.de[p.id];
  return i < 0 ? { x: S.bx - 10, z: p.homeZ * HW * 0.8, free: 0 } : { x: S.X[i], z: S.Z[i], free: S.F[i] };
}

function desenha(m, T, st, S) {
  const dir = attackDir(T), line = m.offLine[T], o = m.owner && m.owner.team === T ? m.owner : null;
  const pt = !m.owner && m.passTarget && m.passTarget.team === T ? m.passTarget : null;
  const novaPosse = m.time - S.at > 0.6 || m.time < S.at - 0.5;
  const dtR = novaPosse ? 9 : m.time - S.at;
  S.at = m.time; S.next = m.time + TC.shapeEvery; S.seq = m.kickSeq || 0;

  // A bola que conta: um pouco à frente de quem conduz; no passe, onde ele chega.
  let x = m.ball.x, z = m.ball.z;
  if (o) { x = o.x + o.vx * 0.4; z = o.z + o.vz * 0.4; } else if (pt) { const t = m.intercept(pt); x = t.x; z = t.z; }
  S.bx = clamp(x * dir, -HL, HL); S.bz = clamp(z * dir, -HW, HW);
  S.para = o ? o.id : pt ? pt.id : -1;
  // Quem está longe do lance segue a bola sem pressa: um passe curto para trás e
  // para a frente não leva o time inteiro junto.
  const k = 1 - Math.exp(-dtR / TC.shapeCalm);
  S.lx += (S.bx - S.lx) * k; S.lz += (S.bz - S.lz) * k;
  if (S.bz > 6) S.lado = 1; else if (S.bz < -6) S.lado = -1;

  // Quem ainda está entre a bola e o gol deles, e a altura do meio-campo deles.
  const X = [];
  for (const q of m.players) if (q.team !== T && q.role !== 'GK' && !q.sentOff) X.push(q.x * dir);
  X.sort((a, b) => b - a);
  let frente = 0;
  for (const v of X) if (v > S.bx + 1) frente++;
  const meio = X.length > 6 ? (X[4] + X[5] + X[6]) / 3 : line - 14;
  // Acelera quando rouba a bola com eles abertos, ou quando um passe fura uma linha.
  if (!m.deadBall) {
    if (novaPosse && frente <= TC.breakMax && S.bx < HL - 24) S.contra = m.time + TC.breakTime;
    else if (!novaPosse && S.frente - frente >= 3 && frente <= TC.breakMax && S.bx < HL - 20) S.contra = Math.max(S.contra, m.time + TC.breakTime * 0.5);
  }
  if (novaPosse && !(S.contra > m.time)) S.contra = 0;
  if (frente >= 9 || m.deadBall) S.contra = 0;
  S.frente = frente;
  S.area = S.bx > HL - (S.area ? 30 : 27) && Math.abs(S.bz) > (S.area ? 11 : 13) && !!(o || pt || m.crossAim);

  S.L = m.players.reduce((n, q) => n + (q.team === T && fnOf(m, q) === 'CB'), 0) >= 3 ? TRES : QUATRO;
  // De tempos em tempos cada lado muda de jeito: ponta aberto, ou por dentro com o
  // lateral dando a largura.
  for (const i of [0, 1]) if (m.time > S.vT[i] || m.time < S.vT[i] - 30) {
    S.v[i] = m.rng() < TC.flankIn ? 1 : 0; S.vT[i] = m.time + TC.flankTime * (0.7 + 0.6 * m.rng());
  }
  lugares(m, T, st, S, { dir, line, meio, cruza: m.time < S.cruza || !!(m.crossAim && m.lastTouch && m.lastTouch.team === T) });
  reparte(m, T, st, S, dir, o);
  let n = 0;
  for (const p of m.players) if (p.team === T && S.de[p.id] >= 0) {
    const i = S.de[p.id], { k } = S.L[i];
    if (k === 'nove' || k === 'elo' || k === 'ponta') n += p === o || p.runT > 0 || Math.hypot(S.X[i] - p.x * dir, S.Z[i] - p.z * dir) < 7 ? 0.25 : 0;
  }
  S.pronto = n;
}

// Onde fica cada lugar agora.
function lugares(m, T, st, S, C) {
  const { bx, bz, lx, lz, lado } = S, { line, cruza } = C, tres = S.L === TRES;
  // A bola para quem não dá o passe curto: entre onde ela está e a média dos últimos
  // instantes. Sem isto cada toque de 15 m levava o time inteiro 15 m junto.
  const calma = S.area || m.time < S.contra ? 0 : TC.shapeSlow, cx = bx + (lx - bx) * calma, cz = bz + (lz - bz) * calma;
  const contra = m.time < S.contra, rente = Math.abs(bz) > 17, dono = S.para >= 0 ? placeOf(S, m.players[S.para]) : '';
  const post = st.posture * (st.posture > 0 ? TC.tacBlockLosing : TC.tacBlockWinning), alto = line - 0.9;
  const saida = st.buildUp;
  // O ponta só vai para dentro quando o lateral já está lá para dar a largura.
  const subiu = [false, false];
  for (const q of m.players) if (q.team === T && placeOf(S, q) === 'lat' && q.x * C.dir > bx - 11 && Math.abs(q.z) > 17) subiu[q.z * C.dir > 0 ? 1 : 0] = true;
  for (let i = 0; i < 10; i++) {
    const { k, s } = S.L[i], perto = s === lado, v = tres ? 0 : S.v[s > 0 ? 1 : 0], abre = subiu[s > 0 ? 1 : 0];
    let x = 0, z = 0, f = 0;
    if (k === 'cb') {
      // Sobem com o time: perto o bastante para receber de volta e recomeçar a jogada.
      x = Math.min(Math.max(-21.4 + lx * 0.45, Math.min(lx - 24, 6)) + post, bx - 22) - (s === 0 ? 2 : 0);
      z = s * (tres ? 15 : 9) + lz * 0.4;
      if (saida) { x = Math.max(-HL + 11, bx + (s === 0 ? -2 : 3)); z = s * (tres ? 19 : 16); }
    } else if (k === 'lat') {
      if (saida) { x = Math.max(bx + 10, -HL + 26); z = s * (HW - 4.5); }
      else if (S.area) { x = perto ? bx - 9 : Math.min(bx - 6, HL - 22); z = s * (perto ? HW - 9 : HW - 8); } // sobra de um lado, largura do outro
      else if (v && bx > -15) { x = Math.min(line - 1.5, perto ? bx + 7 : lx + 3); z = s * (HW - DA_LINHA); }
      else if (perto) { x = cx - (rente ? 9 : 6); z = s * (rente ? HW - 9 : HW - 6); }
      else { x = lx - 10; z = s * (lx > 4 ? 19 : 14); } // o do outro lado fecha por dentro: opção para sair do lado cheio, e cobertura
    } else if (k === 'ponta') {
      if (saida) { x = Math.min(alto, bx + 34); z = s * (HW - 4); }
      else if (contra) { x = alto; z = s * (perto ? HW - 7 : HW - 12); }
      else if (S.area && !perto) { x = HL - (cruza ? 6 : 11); z = s * (cruza ? 5 : 9.5); f = cruza ? 0 : 2; } // segundo pau
      else if (S.area) { x = HL - 14; z = s * 9.5; f = 2; } // por dentro, para o passe para trás
      // (Dos dois lados perto da linha: o ponta que desce e sobe a cada virada de jogo
      // chega sem perna. Quem dá o passe curto ali é o lateral, ou o apoio.)
      else if (perto) { x = clamp(cx + 13, line - 8, alto); z = s * (v && abre ? 14 : HW - DA_LINHA); f = 2; }
      else { x = Math.min(alto, Math.max(lx + 9, line - 2)); z = s * (v && abre ? 13.5 : HW - DA_LINHA); f = v && abre ? 3 : 0; } // segura o lateral deles na linha
    } else if (k === 'pivo') {
      x = clamp(cx - 11, -HL + 17, line - 9); z = clamp(cz * 0.5, -12, 12); f = 3;
      if (saida || dono === 'cb') { x = bx + 13; z = clamp(bz * 0.4 + lado * 3, -12, 12); } // zagueiro com a bola: o pivô se oferece à frente dele
      else if (S.area) { x = HL - 24; z = lado * 4; } // rebote na entrada da área
    } else if (k === 'apoio') {
      x = bx + 1; z = bz - lado * 10; f = 0;
      if (saida) { x = bx + 19; z = -lado * 9; f = 5; }
      else if (S.area && bx > HL - 22) { x = HL - (cruza ? 13 : 16.5); z = lado * 5; }
    } else if (k === 'elo') {
      // Entre as linhas deles; sem o apoio por perto (ele tem a bola), desce um pouco mais.
      x = Math.min(line - 7, Math.max(cx + 7, (line + C.meio) / 2)); z = clamp(cz * 0.45 - lado * 2, -11, 11); f = TC.posRadius;
      if (dono === 'apoio' || dono === 'pivo') x = Math.min(x, bx + 17);
      if (contra) { x = Math.min(line - 1.5, bx + 13); z = -lado * 7; f = 3; }
      else if (S.area) { x = HL - (cruza ? 9.5 : 14); z = -lado * (cruza ? 1 : 3); f = cruza ? 0 : 2; } // marca do pênalti
    } else if (k === 'inter') {
      x = Math.min(line - 6, lx + 9); z = -lado * 11.5; f = 4;
      if (S.area) { x = HL - (cruza ? 8 : 14); z = -lado * (cruza ? 7 : 9.5); f = 0; }
    } else { // nove: no ombro do último zagueiro
      const zb = lz * 0.25;
      x = alto; z = ombro(m, T, C.dir, line, zb, lado);
      if (S.area) { x = HL - (cruza ? 5.5 : 9.5); z = lado * (cruza ? 2.8 : 0.8); } // primeiro pau
    }
    S.X[i] = x; S.Z[i] = z; S.F[i] = f;
  }
}

// Ombro cego do zagueiro mais central: o lado de fora da visão dele, longe da bola.
function ombro(m, T, dir, line, zb, lado) {
  let best = zb, bd = Infinity;
  for (const q of m.players) {
    if (q.team === T || q.role === 'GK' || q.sentOff || Math.abs(q.x * dir - line) > 5) continue;
    const d = Math.abs(q.z * dir - zb);
    if (d < bd) { bd = d; best = q.z * dir; }
  }
  return clamp(best - lado * 1.8, -14, 14);
}

// Reparte os lugares: uma conta só para o time (menor custo total).
const M = new Float64Array(121), U = new Float64Array(12), VV = new Float64Array(12), P = new Int8Array(12), W = new Int8Array(12), MIN = new Float64Array(12), USED = new Uint8Array(12);
function reparte(m, T, st, S, dir, o) {
  const G = [];
  for (const p of m.players) if (p.team === T && p.role !== 'GK' && !p.sentOff) G.push(p);
  const n = G.length, slots = S.L.map((_, i) => i);
  for (let i = 0; slots.length > n && i < VAGO.length; i++) {
    for (let j = slots.length - 1; j >= 0 && slots.length > n; j--) if (S.L[slots[j]].k === VAGO[i]) slots.splice(j, 1);
  }
  if (slots.length !== n) return;
  // (Só trocam com os dois perto da linha: alguém sempre a prende.)
  const sts = withFn(m, T, 'ST'), doisST = sts.length > 1 && sts.every((q) => q.x * dir > m.offLine[T] - 11);
  for (let a = 0; a < n; a++) {
    const p = G[a], fn = fnOf(m, p), ct = CUSTO[fn] || CUSTO.CM, side = Math.sign(p.homeZ), rx = p.x * dir;
    let antes = S.de[p.id];
    // O nove que desceu para jogar vira o elo: outro vai prender a última linha.
    if (antes >= 0 && p.id === S.para && S.L[antes].k === 'nove' && rx < m.offLine[T] - 8) antes = S.L.findIndex((l) => l.k === 'elo');
    for (let b = 0; b < n; b++) {
      const i = slots[b], { k, s } = S.L[i];
      let c = TC.slotTime * Math.min(8, tempoAte(p, S.X[i] * dir, S.Z[i] * dir, PLAYER.jogSpeed)) * (k === 'nove' ? 1.3 : 1);
      if (!p.hum || p.hum.lock) { // (o humano vai aonde quer: os outros completam o desenho em volta dele)
        c += ct[k];
        if (s && side && s !== side) c += TC.slotSide;
        // Dois centroavantes: um vem, o outro vai, e trocam de tempos em tempos.
        if (doisST && fn === 'ST' && (k === 'nove' || k === 'elo')) c += ((fnIndex(m, p) + st.stFlip) % 2 === 0) === (k === 'nove') ? 0 : TC.slotSwap;
        if (i === antes) c -= TC.slotStick;
        // Quem tem a bola ou está numa corrida guarda o lugar dele.
        if (i === antes && (p.id === S.para || p.runT > 0)) c -= 60;
      }
      M[a * 11 + b] = c;
    }
  }
  // Húngaro (linhas = jogadores, colunas = lugares).
  U.fill(0); VV.fill(0); P.fill(0);
  for (let a = 1; a <= n; a++) {
    P[0] = a; MIN.fill(Infinity); USED.fill(0);
    let j0 = 0;
    do {
      USED[j0] = 1;
      const i0 = P[j0];
      let d = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (USED[j]) continue;
        const c = M[(i0 - 1) * 11 + j - 1] - U[i0] - VV[j];
        if (c < MIN[j]) { MIN[j] = c; W[j] = j0; }
        if (MIN[j] < d) { d = MIN[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (USED[j]) { U[P[j]] += d; VV[j] -= d; } else MIN[j] -= d;
      j0 = j1;
    } while (P[j0]);
    do { const j1 = W[j0]; P[j0] = P[j1]; j0 = j1; } while (j0);
  }
  for (let b = 1; b <= n; b++) S.de[G[P[b] - 1].id] = slots[b - 1];
}

// ---------- espaço livre ----------
// Em volta do ponto da função (w, mundo), o lugar com linha de passe livre de
// quem tem a bola, longe de marcador e de companheiro, a uma distância de
// passe. Cada um reavalia no seu tempo (posEvery ±20%) e só troca com folga
// (posStick); na troca arranca (burstT): desmarque com mudança de ritmo e de
// direção. A escolha é guardada como deslocamento (posK), então o alvo
// acompanha o bloco entre uma avaliação e outra.
const CAND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];

export function freeSpace(m, p, o, w, r) {
  const T = p.team, dir = attackDir(T), line = m.offLine[T];
  const score = (k) => {
    const cx = w.x + CAND[k][0] * r, cz = w.z + CAND[k][1] * r;
    let s = -0.08 * r * Math.hypot(CAND[k][0], CAND[k][1]);
    if (cx * dir > line - 0.8) s -= 3;
    if (Math.abs(cz) > HW - 1.5 || Math.abs(cx) > HL - 2) s -= 3;
    let mo = 8, lane = 5;
    for (const q of m.players) {
      if (q.sentOff) continue;
      if (q.team !== T) {
        mo = Math.min(mo, Math.hypot(q.x - cx, q.z - cz));
        lane = Math.min(lane, distPointSeg(q.x, q.z, o.x, o.z, cx, cz));
      } else if (q !== p && q !== o && q.role !== 'GK') {
        // Dois no mesmo espaço: conta aonde o companheiro vai, não onde está.
        const vai = m.tick - (q.goalTick ?? -9) < 2;
        const d = q.callT > 0 ? Math.hypot(q.callX - cx, q.callZ - cz) : vai ? Math.hypot(q.goalX - cx, q.goalZ - cz) : Math.hypot(q.x - cx, q.z - cz);
        if (d < 8) s -= (8 - d) * 0.65;
      }
    }
    s += Math.min(mo, 7) * 0.45 + Math.min(lane, 4) * 0.5 - (lane < 1.6 ? 1.5 : 0);
    const d0 = Math.hypot(cx - o.x, cz - o.z);
    if (d0 < 9) s -= (9 - d0) * 0.4;
    if (d0 > 30) s -= (d0 - 30) * 0.15;
    return s;
  };
  if (m.time >= (p.posNext || 0) || p.posFor !== o.id) {
    p.posNext = m.time + TC.posEvery * (0.8 + 0.4 * m.rng());
    const cur = p.posFor === o.id ? (p.posK | 0) : 0;
    let best = cur, bs = score(cur) + TC.posStick;
    for (let k = 0; k < CAND.length; k++) {
      if (k === cur) continue;
      const s = score(k);
      if (s > bs) { bs = s; best = k; }
    }
    if (best !== cur) p.burstT = TC.posBurst;
    p.posK = best; p.posFor = o.id;
  }
  const k = p.posK | 0;
  return { x: w.x + CAND[k][0] * r, z: w.z + CAND[k][1] * r };
}
