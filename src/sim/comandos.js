// O analógico direito lido como gesto: que drible o desenho dele pede.
//
// Cada saída do centro é um golpe: um toque (vai e volta), um toque segurado ou um giro (passa de um lado a
// outro sem voltar ao centro). A sequência deles é escrita com letras, sempre em relação ao corpo:
//   f frente · r direita · b trás · l esquerda   (e, q: atrás à direita e à esquerda, na diagonal)
//   maiúscula = segurado · f>r = girou da frente para a direita · "b f f" = três golpes
// e procurada na tabela PADROES, com os botões de ombro que estão apertados. Um drible sai assim que nenhum
// outro mais comprido ainda é possível; se é, espera um instante (GESTO.espera). O que começa igual a outro
// (rolar a bola e depois tocar) sai na hora e vira o outro se o resto do gesto chegar.
//
// Mora dentro da simulação e só lê o comando que as duas máquinas de uma partida online têm. Um por humano.
import { Math } from '../core/mat.js';
import { GESTO as C } from '../config.js';
import { SKILLS } from './skills.js';
import { angleDiff } from './util.js';

const Q = Math.PI / 2, L4 = 'frbl';
const centro = (s) => (L4.indexOf(s) === 3 ? -Q : L4.indexOf(s) * Q);
const setor = (a) => L4[Math.round(a / Q) & 3];
const DIAG = { e: 1.5 * Q, q: -1.5 * Q }, VALE = { e: 'br', q: 'bl' };
const TROCA = { r: 'l', l: 'r', e: 'q', q: 'e', R: 'L', L: 'R' };
const espelha = (s) => s.replace(/[rleqRL]/g, (c) => TROCA[c]);

// ---------- a tabela ----------
// Escrita para o lado direito; o esquerdo é o espelho. lado: para onde ele sai (1: o lado para onde está escrita,
// -1: o outro, 0: o do pé bom). finta: engana para esse lado e sai para onde o analógico esquerdo aponta, ou para
// o outro. ja: sai na hora, mesmo podendo virar um mais comprido. quando(c, sg): só nessa situação.
const PADROES = [];
function def(mod, desenhos, id, o = {}) {
  for (const d of desenhos.split(' | ')) for (const sg of [1, -1]) {
    const s = sg > 0 ? d : espelha(d);
    if (sg < 0 && s === d) continue; // (não tem lado)
    const G = s.split(' ').map((g) => ({ c: g.toLowerCase(), seg: g !== g.toLowerCase() && g[0] !== 'O', diag: DIAG[g] != null, volta: g[0] === 'O' }));
    PADROES.push({ mod, txt: s, G, peso: G.reduce((a, g) => a + (g.volta ? 6 : g.c.split('>').length), 0), id, sg: s === espelha(s) ? 0 : sg, lado: o.lado ?? 1, finta: !!o.finta, ja: !!o.ja, quando: o.quando || null, mais: o.mais || '' });
  }
}
const parado = (c) => c.v < C.parado, correndo = (c) => c.v >= C.correndo;

// Sem botão de ombro.
def('', 'r', 'finta_corpo', { finta: true });
def('', 'f', 'pedalada', { lado: 0 });
def('', 'b', 'puxada', { lado: 0 });
def('', 'f>r', 'pedalada', { finta: true });
def('', 'r>f', 'tesoura', { finta: true });
def('', 'R', 'rolinho', { ja: true });
def('', 'L', 'rolinho_corte', { ja: true, quando: (c, sg) => c.le === sg, mais: '+ {move} ao contrário' });
def('', 'f f', 'pedalada_dupla', { lado: 0 });
def('', 'b b', 'finta_frente_vira', { lado: 0 });
def('', 'f b', 'calcanhar_frente', { lado: 0 });
def('', 'f b', 'calcanhar_duplo', { lado: 0 });
def('', 'b>l>f', 'roleta');
def('', 'l>b>r', 'garrincha');
def('', 'l>b>r', 'elastico');
def('', 'b f f', 'lambreta', { lado: 0 });
def('', 'b F f', 'lambreta_alta', { lado: 0 });
def('', 'e e', 'giro');
def('', 'f r', 'para_e_vira', { quando: (c) => c.estrelas < 5 || correndo(c) });
def('', 'f r', 'vira_e_gira');
def('', 'B', 'para_arranca', { lado: 0, ja: true });
def('', 'B', 'rolinhos_rapidos', { lado: 0, ja: true });
def('', 'b r | b>r', 'puxada_v');
def('', 'b r | b>r', 'puxada_giro');
def('', 'b>l>b>r', 'abracadabra');
def('', 'L f', 'rolinho_pedalada');
def('', 'R f', 'rolinho_toque');
def('', 'L r | L l', 'rolinho_finta');
def('', 'f f b', 'chapeu_costas', { lado: 0 });
// LT
def('LT', 'r', 'corte');
def('LT', 'f', 'caneta', { lado: 0 });
def('LT', 'b', 'meia_volta', { lado: 0 });
def('LT', 'f r', 'rolinho_finta_vira');
def('LT', 'b r | b>r', 'roleta_tres');
def('LT', 'b b', 'quatro_toques', { lado: 0 });
// RB
def('RB', 'f b', 'calcanhar_vira', { lado: 0 });
def('RB', 'f r', 'giro_toque');
def('RB', 'l>b>r | b r | b>r', 'elastico_corte');
def('RB', 'b>l>f', 'giro');
def('RB', 'F | B', 'ajeita', { lado: 0, ja: true }); // (não é drible: um toque curto que põe a bola onde o analógico aponta)
def('RB', 'R', 'ajeita', { ja: true });
// LB
def('LB', 'F', 'chapeu', { lado: 0 });
def('LB', 'f r', 'tornado');
def('LB', 'r | R', 'troca_pe');
def('LB', 'R', 'troca_faixa');
def('LB', 'b r | b>r', 'puxada_calcanhar');
// LB + RB: por baixo das pernas, para onde o analógico aponta.
def('LBRB', 'f | b', 'caneta', { lado: 0 });
def('LBRB', 'r', 'caneta');
// Com a bola no alto (embaixadinha).
def('AR', 'O', 'volta_ao_mundo', { lado: 0, ja: true });
def('AR', 'O f', 'volta_alta', { lado: 0 });
def('AR', 'l r', 'elastico_ar');

// Os que não são só um desenho do analógico direito (leBotoes, abaixo, e as fintas de chute e de passe, em
// modos.js). como: o pedido em palavras, com o nome dos botões entre chaves (ui/controls.js os desenha).
// onde: só na quadra ('quadra') ou só no meio da embaixadinha ('ar').
export const BOTOES = [
  { id: 'finta_pe', como: '{finesse} segurado, devagar' },
  { id: 'drible_vaca', como: '{finesse}, {finesse}' },
  { id: 'ponte', como: '{close} + {finesse}, {finesse}' },
  { id: 'embaixadinha', como: 'parado, {close} + {finesse}' },
  { id: 'levantada', como: '{chip} + {moral}' },
  { id: 'pulinho', como: 'parado, {chip} + {moral}' },
  { id: 'puxada', como: '{finesse} + {move} para trás' },
  { id: 'giro_primeira', como: '{chip} + {finesse} ao receber' },
  { id: 'finta_chute', como: '{shoot}, {pass} + direção' },
  { id: 'cruyff', como: '{shoot}, {pass} + trás' },
  { id: 'corte_atras', como: '{close} + {shoot}, {pass} + lado' },
  { id: 'letra', como: '{close} + {shoot}, {pass} + trás' },
  { id: 'abre_finta', como: '{chip} + {shoot}, {pass} + diagonal' },
  { id: 'finta_passe', como: 'devagar, {lob}, {pass}' },
  { id: 'finta_passe_sai', como: 'devagar, {lob}, {pass} + direção' },
  { id: 'pisada', como: '{sprint}, e solta a direção' },
  { id: 'toquinho', como: '{moral} + frente', onde: 'quadra' },
  { id: 'toquinho_lado', como: '{moral} + lado', onde: 'quadra' },
  { id: 'provoca', como: 'parado, {sprint}', onde: 'quadra' },
  { id: 'chute_alto', como: '{close} + {finesse} segurado', onde: 'ar' },
  { id: 'peito_ar', como: '{close} + {moral}, {moral}', onde: 'ar' },
  { id: 'levanta_voleio', como: '{move} para a frente', onde: 'ar' },
  { id: 'chapeu_tras', como: '{move} para trás', onde: 'ar' },
  { id: 'chapeu_lado', como: '{move} para o lado', onde: 'ar' },
];

// Pedidos que não são dribles (match.js, leDrible, sabe o que fazer com eles).
export const AVULSOS = { ajeita: 1 };
export const padroesDe = (id) => PADROES.filter((P) => P.id === id);
export { PADROES };

// ---------- a leitura ----------
export class Gestos {
  constructor() {
    this.limpa(); this.fora = false; this.novo = null;
    this.sozinho = -1; // teclado: em que passo apertou U sem direção
    // RB: está apertado, desde quando, sem outro botão junto, já fez a finta com o pé; e o último toque.
    this.rbOn = false; this.rb = -99; this.rbLimpo = false; this.rbFeito = false; this.rbUlt = -99;
    this.tras = 0; // há quantos passos o analógico esquerdo aponta para trás
    // O analógico esquerdo está fora do centro (anda) ou nele (neutro) há tantos passos; LB, apertado desde lb; o
    // último toque de R3; e o que já saiu com RT sem direção (1 pisou na bola, 2 provocou).
    this.leA = 0; // (e o rumo dele da última vez que não apontava para trás)
    this.anda = 0; this.neutro = 0; this.lbOn = false; this.lb = -99; this.r3 = -99; this.pisou = 0; this.pisouEm = -99;
    this.juntos = false; this.rosto = null; this.simples = null; this.cortou = false; // (modos.js)
    this.bate = -1; // chute no tempo certo: em que passo apertou de novo (tempo.js)
    this.tapa = false; this.feito = null; // o último golpe foi com o RT (adianta a bola), e o drible que ele seria (match.js, leDrible)
  }

  // W: os golpes até aqui; ref: o rumo do corpo quando começou; peso: tamanho do que já saiu.
  limpa() { this.W = []; this.ref = 0; this.quieto = 0; this.peso = 0; this.mods = 0; }
}

// Uma vez por passo, com a bola ou sem ela: há quanto tempo cada coisa está assim.
export function contaTempos(G, inp, tick) {
  if (Math.hypot(inp.moveX, inp.moveZ) > 0.3) { G.anda++; G.neutro = 0; } else { G.neutro++; G.anda = 0; }
  if (inp.chipHeld && !G.lbOn) G.lb = tick;
  G.lbOn = !!inp.chipHeld;
  if (!inp.sprint || G.anda) G.pisou = 0;
}

// Sem a bola não há drible: só acompanha se o analógico está fora do centro (o empurrão que já vinha não conta).
export function largaGesto(G, inp) {
  G.limpa(); G.novo = G.feito = null; G.tapa = false; G.sozinho = -1; G.rbOn = !!inp.finesseHeld; G.rbLimpo = false; G.tras = 9;
  G.fora = Math.hypot(inp.aimX || 0, inp.aimZ || 0) > C.dentro;
}

const igual = (a, w) => (a.volta ? w.volta !== 0 : a.diag ? w.diag === a.c : a.c === w.c ? !a.seg || w.seg : !!w.diag && !a.seg && a.c.length === 1 && VALE[w.diag].includes(a.c));

const JUNTO = 4; // até tantos passos depois de sair do centro, um golpe reto ainda pode ser uma diagonal
// 0: não é · 1: ainda pode ser · 2: é
function casa(P, W) {
  const n = W.length, G = P.G;
  if (n > G.length) return 0;
  for (let i = 0; i < n - 1; i++) if (!igual(G[i], W[i])) return 0;
  const a = G[n - 1], w = W[n - 1], fim = n === G.length ? 2 : 1;
  if (igual(a, w)) return fim;
  if (!w.vivo) return 0;
  if (a.volta) return w.seg ? 0 : 1;
  if (a.diag) return w.t < JUNTO && w.c.length === 1 && VALE[a.c].includes(w.c) ? 1 : 0; // (no teclado, os dois dedos não chegam juntos)
  if (a.c === w.c || (w.diag && a.seg && VALE[w.diag].includes(a.c))) return 1; // (falta segurar)
  return a.c.startsWith(w.c + '>') || (!!w.diag && VALE[w.diag].split('').some((s) => a.c.startsWith(s + '>'))) ? 1 : 0;
}

const nota = (P, W) => { let s = 0; P.G.forEach((a, i) => { const w = W[i]; s += a.diag ? 4 : a.volta ? 3 : (a.seg === !!w.seg ? 1 : 0) + (a.c === w.c ? 1 : 0); }); return s; };

// O melhor drible para o que já foi desenhado, e se ainda cabe um mais comprido.
function procura(G, mod, c) {
  let bom = null, bn = -1, longo = false;
  for (const P of PADROES) {
    const e = SKILLS[P.id] ? SKILLS[P.id].estrelas : AVULSOS[P.id];
    if (P.mod !== mod || !e) continue;
    const k = casa(P, G.W);
    if (!k || P.peso <= G.peso) continue;
    if (P.quando && !P.quando(c, P.sg)) continue;
    if (k === 1) { longo = true; continue; }
    // Dois com o mesmo desenho: o mais difícil que ele sabe; não sabendo nenhum, o mais fácil.
    const sabe = e <= c.estrelas, n = 10 * nota(P, G.W) + (P.quando ? 6 : 0) + (sabe ? e : -e);
    if (n > bn || !bom) { bn = n; bom = P; }
  }
  return { bom, longo };
}

const M = { LT: 1, RB: 2, LB: 4 };
const nomeMod = (m) => (m & 6) === 6 ? 'LBRB' : m & M.LB ? 'LB' : m & M.RB ? 'RB' : m & M.LT ? 'LT' : '';

// Um passo. inp: o comando; c: { tick, ref (rumo do corpo), v (m/s), estrelas, peBom (1 direito, -1 esquerdo; com a
// bola no alto, o que está nela), ar (com a bola no alto), quadra, r3 (na quadra, R3 levanta a bola) }. Devolve o drible pedido { id, lado, ang (para onde o analógico aponta, no campo),
// mods } ou null. G.novo: { ang } no passo em que um golpe começa (quem adianta a bola só quer isso).
export function leGesto(G, inp, c) {
  let ax = inp.aimX || 0, az = inp.aimZ || 0, r = Math.hypot(ax, az), mudou = false;
  const fl = Math.hypot(inp.flickX || 0, inp.flickZ || 0), mods = (inp.closeHeld ? M.LT : 0) | (inp.finesseHeld ? M.RB : 0) | (inp.chipHeld ? M.LB : 0);
  G.novo = null; G.quieto++;
  c.le = 0;
  const ml = Math.hypot(inp.moveX, inp.moveZ);

  // Só o empurrão, sem o analógico (robôs, gravações): um toque inteiro num passo.
  const seco = fl > 0.5 && r < C.dentro && !G.fora;
  if (seco) { ax = inp.flickX; az = inp.flickZ; r = 1; }
  const era = G.fora;
  G.fora = era ? r > C.dentro : r > C.fora;
  if (G.fora) {
    const ang = Math.atan2(az, ax);
    if (!era) { comeca(G, ang, c); mudou = true; } else mudou = segue(G, ang);
  } else if (era) { const w = G.W[G.W.length - 1]; if (w && w.vivo) { completa(w); w.vivo = false; } G.quieto = 0; mudou = true; }
  if (seco) { G.fora = false; if (G.W.length) G.W[G.W.length - 1].vivo = false; }
  // Teclado: U sozinho, sem direção, é o toque para a frente. Sai quando o solta (ou logo, se segura).
  if (inp.skillPressed && !G.fora) G.sozinho = c.tick;
  if (G.fora) G.sozinho = -1;
  if (G.sozinho >= 0 && (!inp.skillHeld || c.tick - G.sozinho >= C.sozinho)) {
    G.sozinho = -1; comeca(G, c.ref, c); G.novo.sozinho = true; G.W[G.W.length - 1].vivo = false; G.quieto = C.espera; mudou = true;
  }
  if (!G.W.length) return null;
  G.mods |= mods;
  if (ml > 0.3) { const a = angleDiff(G.ref, Math.atan2(inp.moveZ, inp.moveX)); c.le = Math.abs(a) > 0.35 && Math.abs(a) < 2.8 ? Math.sign(a) : 0; }

  // (Segurado: vale como um golpe próprio.)
  const w = G.W[G.W.length - 1];
  if (w.vivo) { w.t++; if (w.diag) w.nd++; if (w.t === JUNTO) mudou = true; }
  if (w.vivo && !w.seg && w.c.length === 1 && ++w.n >= C.segura) { w.seg = true; mudou = true; }
  if (!mudou && G.quieto !== C.espera) { if (!G.fora && G.quieto > C.entre) G.limpa(); return null; }

  const grupo = c.ar ? 'AR' : nomeMod(G.mods);
  for (let volta = 0; volta < 3; volta++) {
    let { bom, longo } = procura(G, grupo, c);
    // (Botão de ombro apertado por outro motivo, sem drible com esse desenho: vale o gesto sozinho.)
    if (!bom && grupo && !c.ar && (!longo || G.quieto >= C.espera)) { const s = procura(G, '', c); bom = s.bom; longo = longo || s.longo; }
    if (bom && (!longo || bom.ja || G.quieto >= C.espera)) return sai(G, bom, longo, c);
    if (longo) return null;
    // Não dá em nada: o último golpe começa um gesto novo.
    if (G.W.length < 2) {
      if (G.peso) { G.limpa(); return null; }
      // Um giro que não é de nenhum: fica o golpe por onde ele começou.
      if (w.vivo) return null;
      w.c = w.c[0]; w.diag = ''; G.quieto = C.espera;
      if (volta) { G.limpa(); return null; }
      continue;
    }
    G.W = [w]; G.peso = 0; G.mods = mods;
  }
  return null;
}

function comeca(G, ang, c) {
  if (!G.W.length || G.quieto > C.entre) { G.limpa(); G.ref = c.ref; }
  const a = angleDiff(G.ref, ang);
  G.W.push(golpe(a));
  G.quieto = 0; G.novo = { ang };
}
// Um golpe que começa: por que setores passou (c), se foi segurado, o último setor e ângulo, quanto girou (sw), há
// quantos passos começou (t), quantos parado ali (n) e quantos na diagonal (nd).
const golpe = (a) => ({ c: setor(a), seg: false, diag: diagonal(a), vivo: true, t: 0, n: 0, nd: 0, volta: 0, a, sw: 0, s: setor(a) });
const diagonal = (a) => (Math.abs(a - DIAG.e) < C.diagonal ? 'e' : Math.abs(a - DIAG.q) < C.diagonal ? 'q' : '');

// O analógico andou por fora do centro. Mudou de setor (com folga, para não ficar entre dois)?
function segue(G, ang) {
  const w = G.W[G.W.length - 1];
  if (!w || !w.vivo) return false; // (o que já saiu: espera voltar ao centro)
  const a = angleDiff(G.ref, ang), d = angleDiff(w.a, a);
  w.a = a;
  if (Math.abs(d) > C.pulo) { w.vivo = false; G.W.push(golpe(a)); G.quieto = 0; G.novo = { ang }; return true; } // (cruzou pelo meio)
  w.sw += d;
  if (Math.abs(d) > 0.25) w.n = 0; // (andando depressa não está segurando)
  if (!w.volta && Math.abs(w.sw) > C.volta) { w.volta = Math.sign(w.sw); G.quieto = 0; return true; }
  if (Math.abs(angleDiff(centro(w.s), a)) <= C.canto) { if (w.c.length === 1 && !w.seg) w.diag = diagonal(a); return false; }
  const s = setor(a);
  G.quieto = 0;
  if (w.seg) { w.vivo = false; G.W.push(golpe(a)); return true; }
  // (Passou por cima de um setor entre duas leituras: conta que esteve nele.)
  if (((L4.indexOf(s) - L4.indexOf(w.s)) & 3) === 2) w.c += '>' + L4[(L4.indexOf(w.s) + (d > 0 ? 1 : 3)) & 3];
  w.s = s; w.c += '>' + s; w.diag = ''; w.n = 0;
  return true;
}

// Voltou ao centro no meio do caminho para o setor vizinho: um giro que já ia lá conta como feito.
function completa(w) {
  const d = angleDiff(centro(w.s), w.a);
  if (w.seg || Math.abs(d) < 0.5 || Math.abs(w.sw) < 0.5 || d * w.sw < 0 || (w.diag && w.c.length === 1 && w.t - w.nd < 3)) return; // (parou na diagonal: era ela)
  w.s = L4[(L4.indexOf(w.s) + (d > 0 ? 1 : 3)) & 3]; w.c += '>' + w.s; w.diag = '';
}

function sai(G, P, longo, c) {
  const w = G.W[G.W.length - 1], sg = P.sg;
  let id = P.id, lado = P.finta ? c.le || -sg : P.lado * sg;
  // Os elásticos: a parte de fora do pé bom leva para o lado dele; a de dentro, para o outro.
  if (id === 'elastico' && lado === c.peBom) id = 'elastico_invertido';
  if (id === 'abracadabra' && lado !== c.peBom) id = 'elastico_triplo';
  if (id === 'elastico_ar' && lado === c.peBom) id = 'elastico_ar_invertido';
  const ang = G.ref + w.a, mods = G.mods;
  if (longo) { G.peso = P.peso; G.quieto = 0; } else G.limpa();
  return { id, lado, ang, mods, em: c.tick };
}

// Os que não passam pelo analógico direito: toques de RB, R3, o esquerdo jogado para trás com RB (ou LB e RT) e o
// RT sem direção. Devolve como leGesto.
export function leBotoes(G, inp, c) {
  const rb = !!inp.finesseHeld, lb = !!inp.chipHeld, lt = !!inp.closeHeld, r3 = !!inp.moralPressed, para = c.v < C.parado;
  const era = G.rbOn, fim = (id, lado = 0) => (SKILLS[id] ? { id, lado, ang: c.facing, mods: 0, em: c.tick } : null);
  G.rbOn = rb;
  if (rb && !era) { G.rb = c.tick; G.rbFeito = false; }
  const dois = r3 && c.tick - G.r3 <= C.duplo;
  if (r3) G.r3 = dois ? -99 : c.tick;
  if (c.ar) { // (na embaixadinha, só o chute para o alto e a bola no peito)
    G.rbLimpo = false;
    if (dois && lt) return fim('peito_ar');
    if (rb && lt && !G.rbFeito && c.tick - G.rb >= C.segura) { G.rbFeito = true; return fim('chute_alto'); }
    return null;
  }
  const outro = G.fora || inp.passPressed || inp.passHeld || inp.shootPressed || inp.shootHeld || inp.lobPressed || inp.lobHeld || inp.throughPressed || inp.throughHeld;
  if (rb && !era) G.rbLimpo = !outro && !lb;
  if (outro || lb) G.rbLimpo = false;
  const anda = Math.hypot(inp.moveX, inp.moveZ) > 0.6, w = anda ? Math.atan2(inp.moveZ, inp.moveX) : 0, a = anda ? angleDiff(c.facing, w) : 0, m = Math.abs(a);
  G.tras = m > 2.2 ? G.tras + 1 : 0;
  if (anda && !G.tras) G.leA = w;
  // (Foi o analógico que veio para trás, e não o corpo que virou com ele parado.)
  if (G.tras === 1 && (G.anda < 8 || Math.abs(angleDiff(G.leA, w)) > 1) && (rb ? !lb : lb && inp.sprint)) { G.rbLimpo = false; return fim('puxada', m < 2.8 ? Math.sign(a) : 0); }
  if (r3 && lb) return fim(para && c.estrelas >= SKILLS.pulinho.estrelas ? 'pulinho' : 'levantada');
  if (r3 && c.r3 && !lt) return m > 2.2 ? fim('levantada') : m > 0.8 ? fim('toquinho_lado', Math.sign(a)) : fim('toquinho');
  if (!rb && era && G.rbLimpo && c.tick - G.rb <= C.toque) {
    if (c.tick - G.rbUlt <= C.duplo) { G.rbUlt = -99; return fim(lt ? 'ponte' : 'drible_vaca'); }
    if (lt && para) return fim('embaixadinha');
    G.rbUlt = c.tick;
  } else if (rb && G.rbLimpo && !G.rbFeito && !lt && c.v < C.lento && c.tick - G.rb >= C.seguraRB) { G.rbFeito = true; return fim('finta_pe'); }
  // RT sem direção: correndo, pisa na bola; parado na quadra, chama o marcador.
  if (inp.sprint && !lt && !lb && !outro && G.neutro >= C.neutro) {
    if (c.v > C.pisa && !G.pisou) { G.pisou = 1; G.pisouEm = c.tick; return fim('pisada'); }
    if (c.quadra && para && G.pisou < 2 && c.tick - G.pisouEm > C.chama) { G.pisou = 2; return fim('provoca'); }
  }
  return null;
}
