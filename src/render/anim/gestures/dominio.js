// Domínio da bola com o corpo: a alta que vem ao peito ou à coxa, e o tranco da que chega forte ao pé.
//
// A parte que vai recebê-la é a da simulação (encosta, sim/dominio.js) e se arma antes: a pose sai do
// ponto do contato, para a bola encostar mesmo nela. Enquanto a bola empurra (p.cedeN), a parte vai
// com ela, porque a pose segue a bola; solta, o corpo a acompanha com os olhos até o pé.
import { DOMINIO, SIM_DT } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { encosta } from '../../../sim/dominio.js';
import { lerp, smooth } from '../rig.js';

const ARMA = 0.3, PRONTO = 0.05; // a parte começa a ir e está no lugar isto antes do contato (s)
const BOLA = 0.11, PEITO = 0.13, COXA = 0.075; // raio da bola; do meio do corpo à frente da camisa; raio da coxa
const LOMBO = 1.03, QUADRIL = 0.93;

export function controlPose(v, t, dt, hasBall, ball) {
  const p = v.p;
  if (p.role === 'GK') return;
  const C = v.ctrl || (v.ctrl = { w: 0, k: '', pe: 1, f: 0, s: 0, y: 1 }), mt = v.constructor.match;
  const livre = p.action === 'none' && !(p.kickT > 0), ja = p.cedeT > 0 ? DOMINIO.dura - p.cedeT + v.alpha * SIM_DT : 9;
  if (p.cedeK === 'chao' && hasBall && ja < 0.4) tranco(p, t, ja);
  const M = livre && !hasBall && !(mt && mt.owner) ? encosta(p, ball, ARMA) : null, falta = M ? M.t + (1 - v.alpha) * SIM_DT : 9;
  let quer = 0;
  if (M && M.parte !== 'pe') {
    if (C.w < 0.05) C.pe = Math.abs(M.s) > 0.07 ? (M.s > 0 ? 1 : 0) : p.foot === 'L' ? 0 : 1;
    if (C.w < 0.35 || C.k === M.parte || falta > 0.12) C.k = M.parte;
    C.f = M.f; C.s = M.s; C.y = M.y; quer = smooth(ARMA, PRONTO, falta);
  } else if (ja < 0.5 && livre && (p.cedeK === 'peito' || p.cedeK === 'coxa')) {
    if (C.w < 0.05) C.pe = p.cedePe;
    C.k = p.cedeK;
    // Encostada, o corpo segue a bola; depois, fica onde ela o deixou e se desfaz.
    if (p.cedeN > 0) {
      const R = v.root.position, c = Math.cos(p.facing), q = Math.sin(p.facing), a = v.alpha;
      const dx = ball.px + (ball.x - ball.px) * a - R.x, dz = ball.pz + (ball.z - ball.pz) * a - R.z;
      C.f = dx * c + dz * q; C.s = c * dz - q * dx; C.y = ball.py + (ball.y - ball.py) * a;
    }
    quer = 1 - smooth(0.1, 0.42, ja);
  }
  // (Sobe depressa; a que não veio, desfaz-se devagar.)
  C.w = quer > C.w ? Math.min(quer, C.w + 14 * dt) : Math.max(quer, C.w - 6 * dt);
  if (!(C.w > 0.01)) { C.k = ''; return; }
  const cai = ja < 0.5 ? smooth(0.06, 0.24, ja) : 0;
  if (C.k === 'peito') noPeito(t, C, C.w, cai); else if (C.k === 'coxa') naCoxa(t, C, C.w, cai);
}

// Peito aberto, costas arqueadas, cotovelos para fora: a frente da camisa vai até a bola. A que vem
// baixa, os joelhos dobram para pegá-la; depois o tronco se fecha atrás dela.
function noPeito(t, C, w, cai) {
  const a = 0.24, desce = clamp(1.24 - C.y, -0.04, 0.17), ca = Math.cos(a), sa = Math.sin(a), r = PEITO + BOLA;
  const alto = clamp((C.y - LOMBO + desce - r * sa) / ca, 0, 0.38);
  t.lean = lerp(t.lean, a - 0.3 * cai, w); t.pitch *= 1 - w; t.roll *= 1 - 0.7 * w; t.twist = lerp(t.twist, -0.5 * C.s, w);
  t.fwdS = lerp(t.fwdS, clamp(C.f - r * ca + alto * sa, -0.14, 0.24) * (1 - cai), w);
  t.shift = lerp(t.shift, clamp(0.85 * C.s, -0.2, 0.2) * (1 - 0.6 * cai), w);
  t.drop += (desce + 0.03 + 0.05 * cai) * w;
  t.nod = lerp(t.nod, -0.34 - 0.3 * cai, w);
  t.shL = lerp(t.shL, 0.05, w); t.shR = lerp(t.shR, 0.18, w); t.elL = lerp(t.elL, 0.95, w); t.elR = lerp(t.elR, 1.1, w);
  t.abd = lerp(t.abd, 0.66 - 0.22 * cai, w); t.abA *= 1 - w;
}

// A coxa sobe até a bola encostar em cima dela, aberta para o lado em que ela vem, e desce com ela.
function naCoxa(t, C, w, cai) {
  const K = C.pe ? 'R' : 'L', S = C.pe ? 'L' : 'R', sg = C.pe ? 1 : -1, r = COXA + BOLA, H = QUADRIL - 0.03;
  let th = 0.38, u = 0.3;
  if (C.y > H - 0.3 * Math.cos(th) + r * Math.sin(th)) {
    let a = th, b = 1.45;
    for (let i = 0; i < 9; i++) { th = (a + b) / 2; if (H - 0.3 * Math.cos(th) + r * Math.sin(th) < C.y) a = th; else b = th; }
  } else u = clamp((H + r * Math.sin(th) - C.y) / Math.cos(th), 0.3, 0.42);
  const lado = clamp(0.35 * C.s, -0.1, 0.1), abre = Math.atan2(sg * (C.s - lado) - 0.1, 0.34);
  t.fwdS = lerp(t.fwdS, clamp(C.f - u * Math.sin(th) - r * Math.cos(th), -0.16, 0.2) * (1 - cai), w);
  t.shift = lerp(t.shift, lado * (1 - cai), w);
  t['th' + K] = lerp(t['th' + K], th - 0.55 * cai, w); t['kn' + K] = lerp(t['kn' + K], -1.3 + 0.5 * cai, w); t['hx' + K] = lerp(t['hx' + K], clamp(abre, -0.12, 0.8), w);
  t.lean = lerp(t.lean, 0.07, w); t.nod = lerp(t.nod, -0.55, w); t.drop += 0.03 * w;
  t.abd = lerp(t.abd, 0.42, w); t['sh' + S] = lerp(t['sh' + S], 0.65, w); t['sh' + K] = lerp(t['sh' + K], -0.3, w);
}

// A pancada da bola forte passa do pé para o corpo: ele cede um pouco e se recompõe.
function tranco(p, t, ja) {
  const k = clamp((p.cedeV - 6) / 9, 0, 1) * Math.sin(Math.PI * clamp(ja / 0.4, 0, 1) ** 0.6);
  t.lean += 0.07 * k; t.drop += 0.035 * k; t.abd += 0.1 * k; t.nod -= 0.12 * k;
}
