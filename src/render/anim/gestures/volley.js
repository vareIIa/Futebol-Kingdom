// Voleio (bola no ar, p.kickStyle === 'volley'): as trilhas por quadros-chave
// de antes do gerador de chute (kick.js). Fica como estava: a simulação arma o
// voleio já no contato (kickWind 0), então não há preparação para gerar; o
// gesto é o contato e a continuação. O pé vai à bola em contact.js (ramo do voleio).
import { BALL, PLAYER } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';

// Gestos de chute. Ângulos da perna: B = recuo, C = contato, F = fim da
// continuação, L = pé descendo para pisar. qb: fração da preparação em que o
// recuo é máximo; rF: fração da continuação em que a perna para de subir;
// rise: quão cedo a perna sobe depois do contato (maior = mais cedo).
// hy: perna girada para fora (chapa); an: pé (negativo = ponta para baixo).
// supF: quanto o corpo passa por cima do pé de apoio depois do contato.
// turn: giro do quadril; lean/roll: tronco; arm*: braços; head*: cabeça.
// after*: o que o corpo faz depois (passo à frente, braços descendo): sem isso
// o jogador ficava parado na pose final.
export const KICKS = {
  // Forte: recuo grande com o joelho dobrado, peito do pé, corpo segue para a frente.
  shot: { lunge: 0.22, plant: 1, plantBack: 0.06, plantSide: 0.26, qb: 0.45, thB: -0.75, knB: -1.55, thC: 0.5, knC: -0.25, thF: 1.15, knF: -0.12, thL: 0.35, rF: 0.35, rise: 3.6,
    hy: 0.12, open: 0.3, hxC: 0.05, hxF: -0.15, anB: -0.5, anC: -1.05, anF: -0.7, supF: 0.35, supK: -0.45,
    turn: 0.9, leanC: -0.25, leanF: -0.42, roll: 0.12, drop: 0.06, armS: 1.0, armK: 0.8, abd: 0.75, headWait: 0.08, headUp: 0.1, punch: 1.6 },
  // Colocado: parte de dentro do pé, corpo aberto e inclinado para longe da bola, perna cruza o corpo.
  finesse: { lunge: 0.18, plant: 1, plantBack: 0.08, plantSide: 0.26, qb: 0.45, thB: -0.5, knB: -1.05, thC: 0.42, knC: -0.3, thF: 0.75, knF: -0.35, thL: 0.3, rF: 0.5, rise: 2.4,
    hy: 0.85, open: 0.4, hxC: -0.05, hxF: -0.35, anB: -0.2, anC: 0.1, anF: 0.05, supF: 0.2, supK: -0.4,
    turn: 0.6, leanC: -0.12, leanF: -0.1, roll: 0.25, drop: 0.05, armS: 0.9, armK: 0.5, abd: 1.0, headWait: 0.1, headUp: 0.15, punch: 0.9 },
  // Cavadinha: passo curto, pé por baixo e tornozelo travado, pouca continuação,
  // corpo para trás no contato; depois o corpo volta para a frente e o jogador
  // segue (passo, braços descendo), em vez de congelar na pose.
  chip: { lunge: 0.08, plant: 0.8, plantBack: 0.22, plantSide: 0.22, qb: 0.4, thB: -0.3, knB: -0.95, thC: 0.3, knC: -0.35, thF: 0.55, knF: -0.5, thL: 0.25, rF: 0.35, rise: 2.4,
    hy: 0.25, open: 0.2, hxC: 0, hxF: 0, anB: -0.2, anC: -0.25, anF: -0.15, supF: 0.15, supK: -0.4,
    turn: 0.35, leanC: 0.02, leanF: 0.22, leanEnd: -0.12, roll: 0.05, drop: 0.03, armS: 0.75, armK: 0.5, abd: 0.7, headWait: 0, headUp: 0.45, punch: 0.4, settle: 1,
    relS: 0.5, relLeg: 0.28 }, // as pernas voltam cedo para a corrida (a simulação segue correndo); o tronco termina o gesto
  // Passe de chapa: curto, perna girada para fora, pé baixo e travado.
  pass: { lunge: 0.12, plant: 0.6, plantBack: 0.1, plantSide: 0.24, qb: 0.4, thB: -0.3, knB: -0.6, thC: 0.32, knC: -0.3, thF: 0.45, knF: -0.3, thL: 0.2, rF: 0.5, rise: 2.2,
    hy: 0.85, open: 0.5, hxC: 0.05, hxF: 0.05, anB: 0, anC: 0.15, anF: 0.1, supF: 0.1, supK: -0.35,
    turn: 0.4, leanC: -0.1, leanF: -0.08, roll: 0.05, drop: 0.03, armS: 0.45, armK: 0.35, abd: 0.35, headWait: 0.05, headUp: 0.2, punch: 0.5 },
  through: { lunge: 0.14, plant: 0.7, plantBack: 0.1, plantSide: 0.24, qb: 0.4, thB: -0.4, knB: -0.75, thC: 0.36, knC: -0.28, thF: 0.6, knF: -0.28, thL: 0.25, rF: 0.5, rise: 2.2,
    hy: 0.7, open: 0.5, hxC: 0.05, hxF: 0.05, anB: 0, anC: 0.1, anF: 0.05, supF: 0.15, supK: -0.38,
    turn: 0.5, leanC: -0.12, leanF: -0.1, roll: 0.06, drop: 0.035, armS: 0.55, armK: 0.4, abd: 0.4, headWait: 0.05, headUp: 0.2, punch: 0.6 },
  // Lançamento: por baixo da bola com o peito do pé, corpo um pouco para trás.
  lob: { lunge: 0.18, plant: 0.9, plantBack: 0.12, plantSide: 0.26, qb: 0.45, thB: -0.6, knB: -1.25, thC: 0.42, knC: -0.25, thF: 0.95, knF: -0.15, thL: 0.3, rF: 0.45, rise: 2.4,
    hy: 0.3, open: 0.3, hxC: 0.05, hxF: 0.05, anB: -0.4, anC: -0.6, anF: -0.4, supF: 0.15, supK: -0.4,
    turn: 0.6, leanC: 0.05, leanF: 0.18, roll: 0.1, drop: 0.04, armS: 0.8, armK: 0.6, abd: 0.6, headWait: 0.05, headUp: 0.4, punch: 0.8 },
};

// Variantes por tipo: when(s) decide (primeira que servir); o resto dos dados vem do tipo.
// s = { pow (0..1), run (0..1, velocidade), side (> 0: alvo para o lado do pé), ballY }.
const VARIANTS = {
  shot: [
    // Bomba: recuo enorme, o corpo inteiro passa por cima da bola e cai para a
    // frente sobre o pé que chutou (o apoio sai do chão).
    { name: 'bomba', when: (s) => s.pow > 0.72, d: { thB: -0.9, knB: -1.7, thF: 1.3, supF: 0.5, lunge: 0.26, leanF: -0.5, armS: 1.15, abd: 0.85, turn: 1.0, punch: 2.2 } },
    // Toque seco: pouca carga, recuo curto e continuação curta, quase sem giro.
    { name: 'seco', when: (s) => s.pow < 0.35, d: { thB: -0.45, knB: -1.2, thF: 0.8, supF: 0.2, lunge: 0.16, leanF: -0.3, armS: 0.8, turn: 0.65, punch: 1.0 } },
    { name: 'normal', when: () => true, d: {} },
  ],
  finesse: [
    // De trivela: alvo para o lado do pé que chuta; pé virado para dentro, a perna
    // não cruza o corpo, o tronco fica por cima da bola.
    { name: 'trivela', when: (s) => s.side > 0.45, d: { hy: -0.35, open: 0, hxC: 0.08, hxF: 0.25, anC: -0.6, anF: -0.4, roll: 0.05, leanC: -0.2, turn: 0.4 } },
    { name: 'curva', when: () => true, d: {} },
  ],
  pass: [
    // Passe aberto (alvo bem para o lado): quadril abre mais e o pé acompanha para o alvo.
    { name: 'aberto', when: (s) => Math.abs(s.side) > 0.6, d: { turn: 0.6, open: 0.8, hxF: 0.15, roll: 0.1, armS: 0.55 } },
    // Correndo, o passe sai no meio da passada, curto e sem parar o corpo.
    { name: 'corrida', when: (s) => s.run > 0.55, d: { thB: -0.22, knB: -0.7, thF: 0.4, lunge: 0.08, plant: 0.4, armS: 0.4, turn: 0.3, relLeg: 0.5 } },
    { name: 'normal', when: () => true, d: {} },
  ],
  // Voleio (bola no ar): de lado (bola na altura da cintura: perna abre e o corpo
  // deita para longe) ou de frente (bola baixa: perna sobe à frente, corpo por cima).
  volley: [
    { name: 'voleio-lado', when: (s) => s.ballY > 0.45, d: { hxC: 0.75, hxF: 0.55, hy: 0.2, thC: 0.55, knC: -0.35, thF: 0.9, roll: 0.55, leanC: 0.1, leanF: 0.0, turn: 1.1, lunge: 0.05, plant: 0.7, anC: -0.8, abd: 1.0, armS: 1.1, punch: 1.4 } },
    { name: 'voleio', when: () => true, d: { thC: 0.6, knC: -0.15, thF: 1.2, leanC: 0.15, leanF: -0.1, lunge: 0.08, plant: 0.7, anC: -1.0, punch: 1.4 } },
  ],
};
const cache = new Map();
function variant(kind, s, volley) {
  const list = volley ? VARIANTS.volley : VARIANTS[kind];
  const base = KICKS[kind] || KICKS.shot;
  if (!list) return { name: kind, G: base };
  const V = list.find((x) => x.when(s));
  const key = (volley ? 'v:' : '') + kind + ':' + V.name;
  if (!cache.has(key)) cache.set(key, { ...base, ...V.d });
  return { name: V.name, G: cache.get(key) };
}

// Atraso das partes do corpo em relação à perna (s): negativo = adiantado.
const KICK_LAG = { hips: -0.03, torso: 0.05, lean: 0.03, roll: 0.02, arms: 0.06 };

export function volleyPose(v, t, hasBall, ball) {
  const p = v.p;
  const R = p.kickFoot === 1, sg = R ? 1 : -1, K = R ? 'R' : 'L', S = R ? 'L' : 'R';
  const tc = Math.max(0.03, p.kickWind), dur = Math.max(tc + 0.1, p.kickDur), tf = dur - tc;
  const el = clamp(dur - p.kickT, 0, dur); // segundos desde o início
  const volley = p.kickStyle === 'volley';
  const shotLike = p.kickKind === 'shot' || p.kickKind === 'finesse' || p.kickKind === 'chip';
  if (!v.kickOn) {
    // Começo do gesto: guarda de onde a perna sai e escolhe a variante deste chute.
    v.kickOn = true; v.kickNew = true; v.kickHit = false;
    v.k0th = v.cur ? v.cur['th' + K] : t['th' + K];
    v.k0kn = v.cur ? v.cur['kn' + K] : t['kn' + K];
    v.kvar = v.rand() - 0.5;
    // Força: a simulação diz (kickPower, nos chutes); sem ela, um palpite que se
    // corrige pela velocidade da bola depois do contato.
    const kp = shotLike && p.kickPower >= 0 ? clamp(p.kickPower, 0, 1) : -1;
    v.kpow = kp >= 0 ? kp : 0.55 + v.kvar * 0.3;
    v.kpowSet = kp >= 0;
    v.kickY = clamp(ball.y, BALL.radius, 0.9);
    v.kspd = clamp(v.sp / PLAYER.sprintSpeed, 0, 1);
    const s = { pow: v.kpow, run: v.kspd, side: clamp(sg * p.kickAng, -1.2, 1.2), ballY: v.kickY };
    const V = variant(p.kickKind, s, volley);
    v.kickG = V.G; v.kvName = V.name;
  }
  if (!hasBall && el > tc && !v.kpowSet) {
    // Depois do contato a força real aparece na velocidade da bola.
    v.kpowSet = true;
    const sp = Math.hypot(ball.vx, ball.vy, ball.vz);
    v.kpow = clamp((sp - 14) / 18, 0, 1);
  }
  const G = v.kickG || KICKS.shot;
  if (el > tc && !v.kickHit) {
    // Contato: o impacto passa pelo corpo (tronco e cabeça vão à frente, braços abrem).
    v.kickHit = true;
    const imp = G.punch * (0.6 + 0.6 * v.kpow);
    v.inr.hit('lean', -imp); v.inr.hit('nod', -0.6 * imp); v.inr.hit('armF', 0.5 * imp);
    v.inr.hit('twist', sg * 0.5 * imp);
  }
  const pw = v.kpow, run = v.kspd, vr = v.kvar, lagK = v.style.lag;
  const amp = 0.85 + 0.3 * pw + 0.1 * vr; // amplitude: carga, corrida e um pouco de acaso
  const side = clamp(sg * p.kickAng, -1.2, 1.2); // > 0: alvo para o lado do pé que chuta

  const leg = (e) => {
    // Coxa: recua e depois acelera até o contato (curva em "ease-in"), e
    // desacelera na continuação; no fim desce para pisar à frente.
    if (e < tc) {
      const q = e / tc, qb = G.qb;
      if (q < qb) { const a = smooth(0, 1, q / qb); return lerp(v.k0th, G.thB * amp, a); }
      const a = (q - qb) / (1 - qb);
      return lerp(G.thB * amp, G.thC, a * a);
    }
    const r = (e - tc) / tf;
    // Logo depois do contato a perna segue subindo depressa (rise): com a subida
    // lenta, o pé raspava o chão ao lado do apoio e parecia as duas pernas juntas.
    const out = 1 - (1 - Math.min(1, r / G.rF)) ** G.rise;
    const thF = G.thF * amp * (1 + 0.25 * run);
    return lerp(lerp(G.thC, thF, out), G.thL, smooth(G.rF + 0.05, 1, r));
  };
  const knee = (e) => {
    // Joelho atrasado em relação à coxa: dobra no recuo e estica só no contato (chicote).
    if (e < tc) {
      const q = e / tc;
      if (q < G.qb + 0.15) return lerp(v.k0kn, G.knB * amp, smooth(0, 1, q / (G.qb + 0.15)));
      const a = (q - G.qb - 0.15) / (0.85 - G.qb);
      return lerp(G.knB * amp, G.knC, a * a * a);
    }
    const r = (e - tc) / tf;
    // Descendo, a canela dobra um pouco antes de o pé pisar (não desce dura).
    const dn = smooth(G.rF + 0.05, 1, r);
    return lerp(lerp(G.knC, G.knF, smooth(0, G.rF, r)), -0.2, dn) - 0.45 * Math.sin(Math.PI * dn);
  };
  // Fim do gesto: tudo volta para a corrida, sem degrau.
  const rel = smooth(G.relS || 0.78, 1, el / dur);
  const back = (key, val) => { t[key] = val + (t[key] - val) * rel; };
  // As pernas podem voltar antes do resto (passes correndo, cavadinha).
  const relL = smooth(G.relLeg || G.relS || 0.78, 1, el / dur);
  const backL = (key, val) => { t[key] = val + (t[key] - val) * relL; };

  // ---- perna que chuta ----
  backL('th' + K, leg(el));
  backL('kn' + K, knee(el));
  const after = smooth(tc, tc + tf * 0.5, el);
  // Chapa: perna girada para fora (parte de dentro do pé na bola); peito do pé: ponta para baixo.
  // (O giro entra só quando a perna já vem para a bola: com o joelho dobrado no
  // recuo, girar a perna jogava o pé para baixo do chão.)
  backL('hy' + K, (G.hy + 0.25 * Math.max(0, side) * G.open) * smooth(tc * 0.35, tc, el) * (1 - 0.3 * smooth(tc + 0.1, dur, el)));
  // Continuação cruzando o corpo (colocado) ou abrindo para o lado do alvo.
  backL('hx' + K, G.hxC * smooth(0, tc, el) + (G.hxF - 0.25 * side * G.open) * after);
  backL('an' + K, lerp(G.anB, G.anC, smooth(tc * 0.3, tc, el)) + (G.anF - G.anC) * after);
  backL('am' + K, 0);

  // ---- perna de apoio: plantada ao lado da bola, joelho cedendo no contato;
  // depois o corpo passa por cima dela e o calcanhar sobe ----
  // Solta logo depois do contato: a simulação segue correndo, e a perna presa
  // numa pose fazia o pé patinar no chão.
  const sIn = smooth(0, tc * 0.8, el) * (1 - smooth(tc + 0.04, tc + 0.2, el));
  const pass = after * (1 - smooth(tc + 0.12, tc + 0.28, el)); // corpo passando sobre o apoio
  backL('th' + S, lerp(t['th' + S], -0.08, sIn) - G.supF * pass);
  backL('kn' + S, lerp(t['kn' + S], G.supK, sIn) - 0.25 * pass * G.supF);
  backL('hx' + S, lerp(t['hx' + S], 0.05, sIn));
  backL('an' + S, lerp(t['an' + S], 0, sIn) - 0.45 * pass * G.supF);
  backL('am' + S, t['am' + S] * (1 - sIn));

  // ---- quadril e tronco (mundo): o quadril abre no recuo e gira através da
  // bola; o tronco segue o mesmo caminho com atraso e vira para o alvo ----
  const hipYaw = (e) => -0.38 * G.turn * amp * smooth(0, tc * 0.7, e) + 0.7 * G.turn * smooth(tc * 0.5, tc + 0.12, e);
  const P = sg * hipYaw(el - KICK_LAG.hips * lagK) * (1 - rel);
  const T = (sg * hipYaw(el - KICK_LAG.torso * lagK) * 0.75 + clamp(p.kickAng, -1, 1) * 0.35 * smooth(0, tc + 0.1, el)) * (1 - rel);
  t.twist = t.twist * rel + (T - P);
  t.yawP = 0.5 * (P + T);
  // Inclinação: sobre a bola no contato; depois o corpo segue para a frente (forte)
  // ou se joga para trás (cavadinha) e, no fim, volta (leanEnd).
  const leanE = (e) => G.leanC * smooth(0, tc, e) + (G.leanF - G.leanC) * smooth(tc, tc + tf * 0.6, e)
    + ((G.leanEnd ?? G.leanF) - G.leanF) * smooth(tc + tf * 0.45, dur, e);
  back('lean', leanE(el - KICK_LAG.lean * lagK) - 0.06 * run);
  back('roll', -sg * G.roll * smooth(0, tc, el - KICK_LAG.roll * lagK));
  back('drop', G.drop * Math.sin(Math.PI * clamp(el / (tc + tf * 0.4), 0, 1)));
  t.shift = t.shift * rel;
  // Investida: o quadril vai à frente da posição da simulação no último passo,
  // para o corpo chegar em cima da bola em vez de chutar com a perna esticada.
  t.fwdS = G.lunge * smooth(0, tc, el) * (1 - smooth(tc + 0.05, tc + tf * 0.7, el));

  // ---- braços: por último. O oposto à perna abre e sobe para equilibrar e
  // depois desce cruzando; o do lado da perna vai para trás e volta ----
  const ea = el - KICK_LAG.arms * lagK;
  const up = smooth(-0.06, tc, ea), down = smooth(tc, tc + tf * 0.7, ea);
  back('sh' + S, lerp(t['sh' + S], G.armS, up) - 0.5 * G.armS * down);
  back('el' + S, lerp(t['el' + S], 0.5, up));
  back('sh' + K, lerp(t['sh' + K], -0.45 * G.armK, up) + 0.75 * G.armK * down);
  back('el' + K, lerp(t['el' + K], 0.7, up));
  back('abd', lerp(t.abd, 0.25 + G.abd, up) - 0.3 * G.abd * down);

  // ---- cabeça: na bola até o contato, depois acompanha o chute ----
  const look = smooth(tc + G.headWait, tc + G.headWait + 0.15, el);
  back('nod', -0.45 - t.lean * 0.6 + (G.headUp + 0.45) * look);

  // ---- depois da cavadinha: o corpo assenta (joelhos cedem, pequeno quique) e
  // os braços descem, para o jogador não congelar enquanto vê a bola subir ----
  if (G.settle) {
    const a = smooth(tc + 0.05, dur, el), bob = Math.sin(Math.PI * a);
    t.drop += 0.04 * bob; t.knL -= 0.2 * bob; t.knR -= 0.2 * bob;
    t.nod += 0.15 * bob;
  }
}
