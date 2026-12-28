// Estilo de cada jogador: o jeito de correr, de andar e de ficar em pé.
//
// Cada um tem um porte (PORTES): um corpo que se reconhece de longe, pela silhueta, antes de ler o
// número. Quem decide é o que ele é (o veloz, o forte, o driblador, o maestro, o alto...) com um pouco de
// acaso, sempre o mesmo para a mesma pessoa. Por cima vai a variação de cada um (makeStyle, por uma
// semente tirada do id): dois do mesmo porte ainda são diferentes. Valores neutros = 1
// (multiplicadores) ou 0 (deslocamentos).
import { clamp } from '../../sim/util.js';

function rng(seed) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

// O que cada campo quer dizer está em makeStyle. Só o que foge do comum: o resto é neutro.
// vem: quanto cada nota chama o porte (vel, forte, fino, ve, alto, frio: -1 a 1). walk: o andar
// (ginga dos ombros, tronco, cabeça, balanço, abertura e dobra dos braços; offball.js). manias: as
// esperas de que ele mais gosta (offball.js, FIELD). anda: tamanho do passo andando.
const PORTES = [
  // Elegante: em pé, queixo no alto, braços soltos e baixos, passada comprida sem esforço.
  { vem: { ve: 1.1, fino: 0.3, forte: -0.4, vel: -0.2 }, lean: 0.045, arco: 0.1, headF: -0.14, twist: 0.85, swing: 0.9, elbow: -0.2, carry: -0.03, abd: -0.02, sway: 0.75, bounce: 0.85, lift: 1.08, anda: 1.06,
    walk: { roll: 0.5, lean: 0.02, nod: 0.05, arms: 1.05, abd: 0, el: -0.06 }, manias: [0, 2, 4] },
  // Touro: largo, ombros que balançam, pés para fora, pisa forte.
  { vem: { forte: 1.3, alto: 0.3, fino: -0.5 }, lean: -0.05, arco: 0.04, headF: 0.08, twist: 1.3, swing: 0.85, elbow: 0.12, carry: 0.03, abd: 0.055, armIn: 0.06, sway: 1.75, quadril: 0.7, bounce: 1.35, lift: 0.88, heel: 0.85, toeOut: 0.2, width: 0.022, crouch: 0.012,
    walk: { roll: 2.5, lean: -0.02, nod: 0, arms: 0.8, abd: 0.03, el: 0.12 }, manias: [0, 10, 1] },
  // Raio: lançado à frente, joelho alto, braços bombeando dobrados.
  { vem: { vel: 1.4, forte: -0.1 }, lean: -0.085, arco: 0.05, swing: 1.35, elbow: 0.14, abd: -0.02, armIn: -0.05, sway: 0.75, bounce: 0.95, lift: 1.26, heel: 1.28, toeOut: 0.03, width: -0.006,
    walk: { roll: 0.8, lean: -0.035, nod: 0.02, arms: 1.35, abd: 0, el: 0.14 }, manias: [8, 9, 6] },
  // Gingado: quadril e ombros soltos, pontas dos pés para fora, braços baixos.
  { vem: { fino: 1.3, alto: -0.3, forte: -0.2 }, lean: 0.01, arco: 0.13, headF: -0.05, twist: 1.55, swing: 1.2, elbow: -0.3, carry: -0.04, abd: 0.035, armIn: -0.04, sway: 1.55, quadril: 1.7, bounce: 1.05, lift: 0.95, heel: 1.12, toeOut: 0.22,
    walk: { roll: 2.9, lean: 0.03, nod: 0.05, arms: 1.4, abd: 0.02, el: -0.05 }, manias: [4, 10, 5] },
  // Leve: na ponta dos pés, calcanhar alto, mãos altas junto do peito.
  { vem: { alto: -0.9, vel: 0.5, fino: 0.4, forte: -0.3 }, lean: -0.02, arco: 0.09, headF: -0.05, twist: 1.2, swing: 0.72, elbow: 0.32, carry: 0.1, abd: 0.02, armIn: 0.1, sway: 0.8, quadril: 1.2, bounce: 0.8, lift: 1.1, heel: 1.32, toeOut: 0.03, anda: 0.94,
    walk: { roll: 1, lean: 0, nod: 0.03, arms: 0.8, abd: 0.01, el: 0.28 }, manias: [8, 1, 7] },
  // Curvado: ombros para a frente, cabeça baixa, braços caídos, comprido e desengonçado.
  { vem: { alto: 0.8, fino: -0.5, ve: -0.4 }, lean: -0.115, arco: 0, headF: 0.2, twist: 0.9, swing: 1.1, elbow: -0.3, carry: 0.07, abd: 0.01, sway: 1.35, quadril: 0.9, bounce: 1.2, lift: 0.86, heel: 0.9, toeOut: 0.14, crouch: 0.012,
    walk: { roll: 1.4, lean: -0.08, nod: -0.1, arms: 1.1, abd: 0, el: -0.1 }, manias: [3, 7, 0] },
  // Econômico: passo curto e rente ao chão, braços quase parados, dobrados junto do corpo.
  { vem: { vel: -1, ve: 0.4, frio: 0.3 }, lean: -0.01, arco: 0.07, headF: 0.03, twist: 0.7, swing: 0.55, elbow: 0.08, abd: -0.02, armIn: 0.12, sway: 0.7, quadril: 0.75, bounce: 0.72, lift: 0.8, heel: 0.78, toeOut: 0.12, anda: 0.92,
    walk: { roll: 0.4, lean: 0, nod: -0.02, arms: 0.5, abd: 0, el: 0.2 }, manias: [3, 6, 0] },
  // Peito estufado: queixo erguido, ombros para trás, dono do campo.
  { vem: { frio: 1.1, forte: 0.3, ve: -0.2 }, lean: 0.06, arco: 0.15, headF: -0.2, twist: 1.1, swing: 1.05, elbow: -0.06, carry: -0.08, abd: 0.045, armIn: -0.05, sway: 1.15, quadril: 1.1, bounce: 1.05, lift: 1.04, toeOut: 0.17,
    walk: { roll: 1.9, lean: 0.04, nod: 0.07, arms: 1.15, abd: 0.03, el: 0.04 }, manias: [0, 5, 1] },
];
const NEUTRO = { lift: 1, heel: 1, duty: 0, width: 0, toeOut: 0.08, bounce: 1, lean: 0, crouch: 0, headF: 0, twist: 1, swing: 1, elbow: 0, carry: 0, abd: 0.01, armIn: 0, sway: 1, quadril: 1, arco: 0.08, anda: 1 };

export function makeStyle(id) {
  const r = rng(Math.imul(id + 1, 2654435761));
  const u = (a, b) => a + (b - a) * r();
  return {
    // passada
    lift: u(0.82, 1.18),       // altura do pé no balanço
    heel: u(0.8, 1.2),         // calcanhar subindo atrás (correndo)
    duty: u(-0.025, 0.025),    // fração do ciclo com o pé no chão
    width: u(-0.012, 0.018),   // pés mais abertos
    toeOut: u(0.02, 0.14),     // ponta do pé para fora
    bounce: u(0.8, 1.25),      // sobe e desce do quadril correndo
    // postura
    lean: u(-0.075, 0.05),     // tronco mais curvado (negativo) ou ereto
    crouch: u(-0.012, 0.018),  // quadril mais baixo
    headF: u(-0.08, 0.1),      // cabeça mais à frente
    twist: u(0.72, 1.35),      // giro de ombros a cada passo
    // braços
    swing: u(0.76, 1.26),
    elbow: u(-0.24, 0.26),
    carry: u(-0.05, 0.06),     // braços levados mais à frente
    abd: u(-0.02, 0.04),       // braços mais abertos
    hand: r() < 0.8 ? 1 : -1,  // braço que levanta para pedir a bola (1 = direito)
    // inércia: frequência (rigidez) e amortecimento das molas do tronco e dos braços
    stiff: u(0.8, 1.2),
    damp: u(0.85, 1.15),
    lag: u(0.85, 1.2),         // atraso das partes nos gestos
    // espera: preferência entre as variações
    idleBias: Math.floor(r() * 11),
    // chute (sorteados por último, para não mudar o resto do estilo de ninguém)
    kickAmp: u(0.9, 1.1),      // recuo e continuação maiores ou mais curtos
    kickArm: u(0.85, 1.2),     // braços no contrapeso
    kickLean: u(-0.05, 0.05),  // tronco por cima da bola (negativo) ou mais ereto
    // (sorteados depois do chute, pelo mesmo motivo)
    armIn: u(-0.05, 0.07),     // correndo, antebraços cruzando para dentro (positivo) ou soltos para fora
    sway: u(0.7, 1.35),        // ombros balançando de lado a cada passo
    chin: u(-0.05, 0.09),      // no pique, queixo mais baixo (positivo) ou erguido
    lean2: u(0.8, 1.25),       // quanto o corpo deita para dentro da curva
    idleHand: r(),             // mão das esperas
    vago: r(),                 // (sem uso: segura a ordem dos sorteios de baixo)
    pump: u(0.85, 1.2),        // energia dos gestos da comemoração
    asy: u(-0.14, 0.14),       // um braço balança mais que o outro (positivo = o direito)
    quadril: u(0.7, 1.4),      // quanto o quadril cai e gira a cada passo
    apoio: u(0.25, 0.75),      // parado, a perna do peso (menos de 0,5: mais a direita)
    solta: r(),                // ...e a que descansa: de sola no chão (0) ou na ponta (1)
    arco: u(0.05, 0.11),       // curva da lombar
    anda: u(0.97, 1.03),       // tamanho do passo andando
    dado: PORTES.map(() => r()), mania: r(),
  };
}

// Quanto da variação de cada um fica por cima do porte.
const SOBRA = 0.55;
function porte(st, n) {
  let P = PORTES[0], melhor = -9;
  PORTES.forEach((p, i) => {
    let s = 1.1 * st.dado[i];
    for (const k in p.vem) s += 0.62 * p.vem[k] * n[k];
    if (s > melhor) { melhor = s; P = p; }
  });
  for (const k in NEUTRO) st[k] = (P[k] ?? NEUTRO[k]) + (st[k] - NEUTRO[k]) * SOBRA;
  st.walk = P.walk; st.porte = PORTES.indexOf(P);
  st.idleBias = P.manias[Math.floor(st.mania * P.manias.length)];
}

// O estilo de p. Na carreira a semente é a pessoa, não a vaga no time: ele corre sempre do mesmo jeito.
const semente = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h >>> 8; };
export function estiloDe(p) {
  const st = makeStyle(p.pid != null ? semente(p.pid) : p.id), a = p.attrs || {};
  const d = (...ks) => clamp((ks.reduce((s, k) => s + (a[k] ?? 0.5), 0) / ks.length - 0.5) / 0.32, -1, 1);
  const vel = d('pace', 'accel'), forte = d('strength'), fino = d('dribbling', 'firstTouch'), ve = d('vision'), frio = d('composure', 'shooting'), alto = clamp(((p.height || 1.82) - 1.82) / 0.12, -1, 1);
  porte(st, { vel, forte, fino, ve, frio, alto });
  st.lift = clamp(st.lift * (1 + 0.08 * vel - 0.03 * forte), 0.74, 1.34);
  st.heel = clamp(st.heel * (1 + 0.08 * vel), 0.72, 1.4);
  st.lean = clamp(st.lean - 0.018 * vel + 0.01 * alto, -0.135, 0.08);
  st.swing = clamp(st.swing * (1 + 0.07 * vel), 0.5, 1.5);
  st.elbow = clamp(st.elbow + 0.05 * vel, -0.5, 0.4);
  st.bounce = clamp(st.bounce * (1 + 0.08 * forte + 0.06 * alto - 0.08 * fino), 0.65, 1.5);
  st.abd = clamp(st.abd + 0.012 * forte, -0.03, 0.08);
  st.sway = clamp(st.sway * (1 + 0.1 * forte - 0.05 * vel), 0.55, 1.95);
  st.crouch = clamp(st.crouch + 0.006 * fino, -0.014, 0.027);
  st.headF = clamp(st.headF - 0.03 * ve, -0.24, 0.24);
  st.chin = clamp(st.chin - 0.045 * ve, -0.07, 0.1);
  st.stiff *= 1 + 0.08 * vel - 0.12 * alto;
  st.lag *= 1 + 0.08 * alto - 0.06 * vel;
  return st;
}
