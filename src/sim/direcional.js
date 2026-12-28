// O direcional de quem joga: o analógico muda de rumo num instante; quem corre, não.
//
// Entre os dois fica o rumo pedido (p.gA). Ele vai atrás do analógico com o que uma pessoa consegue
// virar na velocidade em que está: curva aberta no pique, fechada devagar, freando antes de uma
// virada grande e arrancando na saída dela. Quem roda o analógico sem parar corre em círculo, sempre
// para o mesmo lado; não gira no lugar como um pião.
//
// Com a bola no pé, quem decide a virada é o toque: antes dele o corpo vai ao encontro da bola e só se
// arma para o lado novo (abre o ombro, encurta o passo); no contato ela sai para lá (p.gC) e o corpo dá
// a volta atrás dela. Por isso ninguém vira por cima da bola nem a empurra a cada passo.
//
// A mesma conta anda o jogador (match.js, updateUser) e prevê o caminho dele (touch.js, prever), que é
// de onde sai o lugar do próximo toque. Números em config.js, GUIA.
//
// Estado, no jogador (números simples: a repetição e o online os levam):
//   gModo  0 desligado · 1 sem a bola, rodando o analógico · 2 conduzindo · 3 condução curta (LT)
//   gA     rumo pedido (rad) · gW quanto ele gira (rad/s) · gE giro que já fez seguido (rad)
//   gS     rumo do analógico (rad) · gR quanto ele vem girando (rad/s) · gV quanto já girou para o mesmo lado (rad)
//   gRoda  sem a bola, está rodando o analógico
//   gC     para onde saiu o último toque (rad) · gX, gZ onde o próximo vai ser
//   gL     quanto ele quer andar, com o analógico todo nesse rumo (m/s) · gK agilidade dele
//   gF     quanto o ritmo dele muda essa velocidade: gL · gF é a que ele alcança
//   gPara  com a bola adiantada, soltou o analógico (1) ou quis ir mais devagar (2): primeiro chega nela, e no
//          toque para ou reduz · gT o embalo com que deu esse toque, e que ele ainda pode usar até lá (como gL)
import { Math } from '../core/mat.js';
import { GUIA as G } from '../config.js';
import { angleDiff, clamp, smoothstep } from './util.js';

const TAU = 2 * Math.PI;
const at = (T, v) => {
  if (v <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  return T[T.length - 1][1];
};
export const CAMPOS_G = ['gA', 'gW', 'gE', 'gS', 'gR', 'gC', 'gL', 'gK', 'gModo', 'gX', 'gZ', 'gPara', 'gT', 'gF'];

// O analógico agora: aponta para ang. (Solto e apertado de novo, não conta como giro.)
export function aponta(o, ang, novo, dt) {
  if (novo) { o.gS = ang; o.gR = o.gV = 0; o.gRoda = false; return; }
  const d = angleDiff(o.gS, ang), w = clamp(d / dt, -G.salto, G.salto);
  o.gV = d * o.gV < 0 && Math.abs(d) > 0.02 ? d : (o.gV + d) * (Math.abs(d) < 0.01 ? Math.exp(-dt / G.sossega) : 1);
  o.gR += (w - o.gR) * (1 - Math.exp(-dt / G.filtro)); o.gS = ang;
}

// Sem a bola: está rodando o analógico? Só depois de mais de meia volta seguida para o mesmo lado (menos que isso é
// quem vira de costas), e até ele sossegar e o corpo já olhar para lá.
export function rodando(o) {
  const g = Math.abs(o.gR);
  o.gRoda = (g > G.roda && Math.abs(o.gV) > G.meia) || (o.gRoda && (g > 0.4 * G.roda || Math.abs(angleDiff(o.gA, o.gS)) > 0.5));
  return o.gRoda;
}

// Recomeça do embalo em que ele está (saiu de um drible, dominou a bola, soltou o analógico).
export function solta(o, facing, vx, vz) {
  o.gA = o.gC = vx * vx + vz * vz > 0.5 ? Math.atan2(vz, vx) : facing;
  o.gW = o.gE = 0;
}

// Quanto falta virar, pelo lado em que o analógico roda (ou em que ele já vira).
function resto(o) {
  let e = angleDiff(o.gA, o.gS);
  const roda = Math.abs(o.gR) > G.roda ? Math.sign(o.gR) : 0;
  if (roda) { if (e * roda < -0.35) e += roda * TAU; } else if (Math.abs(e) > 2.5 && Math.abs(o.gW) > 0.8 && o.gW * e < 0) e += Math.sign(o.gW) * TAU;
  return e;
}

// Para onde a bola sairia se o toque fosse agora, vindo a v m/s: um toque só vira até certo ponto (rodando o
// analógico, um pedaço do círculo de cada vez).
export function rumoDoToque(o, v) { const c = Math.abs(o.gR) > G.roda ? G.fatia : at(G.corte, v); return o.gA + clamp(resto(o), -c, c); }

// A quanto ele tem de correr para estar com a bola no pé daqui a falta passos (sem o ritmo dele, como o resto que
// guia devolve: quem anda é que o põe na conta).
const aTempo = (o, falta, dt, x, z) => Math.max(0, Math.hypot(o.gX - x, o.gZ - z) - G.noPe) / (falta * dt * o.gF);

// Um passo do rumo pedido, com o corpo em q (posição e velocidade; v: quanto ela é). falta: em quantos passos é
// o próximo toque na bola (0: é agora; -1: não há). Devolve a que velocidade ele quer ir no rumo o.gA, em m/s, sem o
// ritmo dele (o.gF).
export function guia(o, v, falta, dt, q) {
  const e = resto(o), a = Math.abs(e), livre = o.gModo === 1, vai = v / o.gF;
  let teto = 99;
  if (falta === 0 || livre) o.gC = rumoDoToque(o, v);
  let w = at(livre ? G.livre : o.gModo === 3 ? G.curta : G.bola, v) * o.gK, alvo = e;
  // Quem já deu uma volta inteira não gira mais como no começo.
  w *= 1 - G.cansa * smoothstep(G.volta[0], G.volta[1], Math.abs(o.gE));
  // Com a bola ele só abre um pouco para o lado novo antes do toque: vai para onde ela vai estar (ou, sem
  // toque marcado, para onde ela saiu).
  if (!livre) {
    let c = angleDiff(o.gA, o.gC), ab = G.abre;
    if (falta > 0) {
      const dx = o.gX - q.x, dz = o.gZ - q.z, D = Math.hypot(dx, dz), la = Math.atan2(dz, dx);
      c = angleDiff(o.gA, la); ab = ab * smoothstep(1.4, 0.6, D) + Math.asin(Math.min(1, G.folga / Math.max(D, 1e-3)));
      // (Com ela de lado, a curva dele tem de caber até lá: depressa demais, ficava dando voltas em torno dela.)
      if (v > 1 && D > 0.6) { const f = Math.abs(angleDiff(Math.atan2(q.vz, q.vx), la)); if (f > 0.4) teto = Math.max(1.2, 0.8 * w * D / (2 * Math.sin(Math.min(f, Math.PI / 2)))) / o.gF; }
    }
    alvo = clamp(e, c - ab, c + ab);
  }
  o.gW += clamp(clamp(alvo * G.ganho, -w, w) - o.gW, -G.passo, G.passo);
  o.gA += o.gW * dt;
  if (o.gE * o.gW < 0) o.gE = 0;
  o.gE = (o.gE + o.gW * dt) * Math.exp(-dt / G.esquece);
  if (o.gPara === 1) return falta > 0 ? Math.min(teto, clamp(aTempo(o, falta, dt, q.x, q.z), 0, Math.max(o.gL, vai))) : 0;
  // Freia para virar: quanto mais fechada a virada, mais devagar. Rodando o analógico, no passo de quem corre em
  // círculo.
  const roda = smoothstep(G.roda, 2 * G.roda, Math.abs(o.gR)), r = Math.min(a, Math.PI) * (1 - roda) + G.circulo * roda;
  const vira = smoothstep(0.45, 2.7, r), lento = o.gL * (1 - at(G.freia, v) * (o.gModo === 3 ? G.freiaCurta : 1) * vira);
  if (livre || falta <= 0 || (vira <= 0 && !o.gPara)) return Math.min(teto, lento);
  // Com a bola longe do pé, primeiro chega nela: aperta o passo, se for preciso.
  const k = o.gPara ? 1 : smoothstep(0, 0.12, vira), max = Math.max(o.gL, Math.min(G.aperta[1], o.gL * G.aperta[0]), o.gPara ? Math.max(vai, o.gT) : 0);
  return Math.min(teto, o.gL + (clamp(aTempo(o, falta, dt, q.x, q.z), lento, max) - o.gL) * k);
}
