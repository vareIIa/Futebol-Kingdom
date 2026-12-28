// Condução e dribles: o corpo junto com cada toque, a virada, a condução curta, a
// pedalada (e a finta de corpo), o corte e o giro. A pose do corpo fica aqui; os pés na bola em contact.js
// (que pergunta a v.drib qual perna vai na bola).
//
// Cada drible é uma linha do tempo (timeline.js) em segundos em relação ao
// contato com a bola, escrita para o lado direito, com variantes escolhidas pela
// situação (velocidade, ângulo). O gesto roda no próprio relógio: começa junto
// com a simulação e pode terminar um pouco depois dela (a saída do drible).
import { angleDiff, clamp, lerpAngle } from '../../../sim/util.js';
import { PLAYER, SIM_DT } from '../../../config.js';
import { skillPorId } from '../../../sim/skills.js';
import { smooth } from '../rig.js';
import { applyGesture, gestureSpan } from '../timeline.js';
import { mola } from '../upper.js';

// Atraso das partes: a cabeça antecipa (olha para onde vai), o quadril lidera o
// corpo, o tronco vem logo atrás e os braços por último.
const LAG = { legs: 0, hips: 0, torso: 0.025, arms: 0.06, head: -0.04 };

export const DRIBBLES = {
  // ---- corte (contato 0,1 s depois do início; a simulação dura 0,3 s) ----
  cut: {
    // Por dentro, com o pé de trás cruzando o corpo: corte seco em velocidade ou em
    // ângulo fechado. O corpo afunda, deita para o lado novo e os ombros viram antes.
    inside: { at: 0.1, foot: 'far', lag: LAG, lock: 1,
      add: {
        roll: [[-0.1, 0], [-0.03, 0.2], [0.03, 0.36], [0.12, 0.24], [0.3, 0]],
        drop: [[-0.1, 0], [-0.02, 0.07], [0.06, 0.08], [0.3, 0]],
        twist: [[-0.1, 0], [-0.02, -0.15], [0.08, -0.35], [0.2, -0.1], [0.3, 0]],
        sway: [[-0.1, 0], [0, -0.12], [0.12, 0.04], [0.3, 0]],
        lean: [[-0.1, 0], [-0.02, 0.07], [0.08, -0.14], [0.3, 0]],
        head: [[-0.1, 0], [-0.05, 0.35], [0.1, 0.45], [0.3, 0]],
      },
      set: {
        nod: [[-0.1, -0.3], [0, -0.42], [0.2, -0.22], [0.3, -0.15]],
        shL: [[-0.1, 0.1], [0, 0.72], [0.12, 0.45], [0.3, 0.15]],
        shR: [[-0.1, 0], [0, -0.5], [0.12, -0.25], [0.3, 0]],
        abd: [[-0.1, 0.15], [0, 0.35], [0.3, 0.18]],
        elL: [[-0.1, 0.7], [0, 0.85], [0.3, 0.8]], elR: [[-0.1, 0.7], [0, 0.9], [0.3, 0.8]],
      } },
    // Com a parte de fora do pé do lado do corte: ângulo aberto ou devagar. Mais
    // leve: o corpo só inclina e os braços acompanham.
    outside: { at: 0.1, foot: 'near', lag: LAG, lock: 1,
      add: {
        roll: [[-0.1, 0], [-0.02, 0.12], [0.05, 0.22], [0.16, 0.12], [0.3, 0]],
        drop: [[-0.1, 0], [0, 0.045], [0.3, 0]],
        twist: [[-0.1, 0], [0, -0.12], [0.1, -0.2], [0.3, 0]],
        lean: [[-0.1, 0], [0, 0.03], [0.1, -0.08], [0.3, 0]],
        head: [[-0.1, 0], [-0.04, 0.25], [0.12, 0.3], [0.3, 0]],
      },
      set: {
        nod: [[-0.1, -0.3], [0, -0.38], [0.3, -0.18]],
        shL: [[-0.1, 0.1], [0.02, 0.45], [0.3, 0.12]],
        shR: [[-0.1, 0], [0.02, -0.3], [0.3, 0]],
        abd: [[-0.1, 0.15], [0.02, 0.27], [0.3, 0.16]],
        elL: [[-0.1, 0.7], [0.3, 0.8]], elR: [[-0.1, 0.7], [0.3, 0.8]],
      } },
  },
  // ---- pedalada (perna passa por cima da bola em 0,2 s; dura 0,4 s + saída) ----
  stepover: {
    // Clássica: a perna contorna a bola de dentro para fora, o ombro cai para o
    // lado da finta, o quadril vai junto; na saída o peso volta para o outro lado.
    classic: { at: 0.2, foot: 'near', circle: true, lag: { ...LAG, head: -0.03 }, lock: 1,
      add: {
        roll: [[-0.2, 0], [-0.08, 0.12], [0.02, 0.26], [0.14, 0.05], [0.25, -0.16], [0.4, 0]],
        shift: [[-0.2, 0], [0, 0.05], [0.2, -0.035], [0.4, 0]],
        drop: [[-0.2, 0], [-0.05, 0.05], [0.1, 0.07], [0.24, 0.03], [0.4, 0]],
        twist: [[-0.2, 0], [-0.04, 0.3], [0.06, 0.42], [0.2, 0.05], [0.3, -0.12], [0.4, 0]],
        sway: [[-0.2, 0], [0, 0.12], [0.15, 0], [0.26, -0.08], [0.4, 0]],
        lean: [[-0.2, 0], [-0.05, -0.06], [0.2, -0.1], [0.4, 0]],
        head: [[-0.2, 0], [-0.02, 0.22], [0.2, -0.18], [0.4, 0]],
      },
      set: {
        nod: [[-0.2, -0.3], [0, -0.42], [0.22, -0.15], [0.4, -0.1]],
        shL: [[-0.2, 0.15], [-0.02, 0.6], [0.15, 0.2], [0.3, 0.35], [0.4, 0.1]],
        shR: [[-0.2, 0], [-0.02, -0.4], [0.15, 0.1], [0.3, -0.2], [0.4, 0]],
        abd: [[-0.2, 0.18], [0, 0.37], [0.2, 0.3], [0.4, 0.15]],
        elL: [[-0.2, 0.7], [0, 0.95], [0.4, 0.8]], elR: [[-0.2, 0.7], [0, 0.95], [0.4, 0.8]],
      } },
    // Finta de corpo: em velocidade a bola segue rolando e não dá tempo de passar a
    // perna; o jogador vende com o corpo (ombro, quadril e cabeça para um lado,
    // passo aberto) e arranca para o outro.
    body: { at: 0.2, foot: null, lag: { ...LAG, head: -0.05 }, lock: 1,
      add: {
        shift: [[-0.2, 0], [-0.05, 0.07], [0.05, 0.05], [0.2, -0.05], [0.4, 0]],
        roll: [[-0.2, 0], [-0.06, 0.32], [0.04, 0.2], [0.18, -0.22], [0.4, 0]],
        twist: [[-0.2, 0], [-0.05, -0.32], [0.1, 0.1], [0.25, 0.16], [0.4, 0]],
        sway: [[-0.2, 0], [-0.06, 0.15], [0.1, 0], [0.22, -0.1], [0.4, 0]],
        head: [[-0.2, 0], [-0.08, 0.5], [0.08, 0], [0.2, -0.3], [0.4, 0]],
        drop: [[-0.2, 0], [-0.03, 0.08], [0.12, 0.05], [0.4, 0]],
        lean: [[-0.2, 0], [-0.03, -0.05], [0.15, -0.16], [0.4, 0]],
      },
      set: {
        nod: [[-0.2, -0.2], [0, -0.3], [0.4, -0.1]],
        shL: [[-0.2, 0.2], [-0.05, 0.62], [0.15, -0.2], [0.4, 0.1]],
        shR: [[-0.2, 0], [-0.05, -0.42], [0.15, 0.62], [0.4, 0.1]],
        abd: [[-0.2, 0.15], [-0.05, 0.37], [0.4, 0.18]],
        elL: [[-0.2, 0.9], [0.4, 1.0]], elR: [[-0.2, 0.9], [0.4, 1.0]],
      } },
  },
  // ---- giro (sola na bola em 0,13 s e de novo na segunda metade; dura 0,52 s) ----
  spin: {
    // Ombros e cabeça puxam o giro, braços abertos de contrapeso, corpo sobre a bola.
    roulette: { at: 0.13, foot: 'spin', lag: { ...LAG, head: -0.06 }, lock: 0.5,
      add: {
        drop: [[-0.13, 0], [-0.03, 0.05], [0.12, 0.06], [0.3, 0.04], [0.45, 0]],
        lean: [[-0.13, 0], [0, 0.06], [0.25, 0.04], [0.45, 0]],
        twist: [[-0.13, 0], [-0.03, -0.3], [0.1, -0.2], [0.25, 0.15], [0.38, 0.05], [0.45, 0]],
        head: [[-0.13, 0], [-0.05, 0.7], [0.12, 0.4], [0.3, -0.1], [0.45, 0]],
        roll: [[-0.13, 0], [0, -0.08], [0.2, 0.06], [0.45, 0]],
      },
      set: {
        abd: [[-0.13, 0.21], [0, 0.46], [0.3, 0.43], [0.45, 0.21]],
        shL: [[-0.13, 0.1], [0.05, 0.4], [0.3, 0.1], [0.45, 0.1]],
        shR: [[-0.13, 0.1], [0.05, -0.2], [0.3, 0.35], [0.45, 0.1]],
        elL: [[-0.13, 0.6], [0.45, 0.7]], elR: [[-0.13, 0.6], [0.45, 0.7]],
        nod: [[-0.13, -0.3], [0.1, -0.4], [0.45, -0.2]],
      } },
  },
};

// Escolhe a variante pela situação.
function pick(kind, p, sp) {
  if (kind === 'cut') {
    const rel = Math.abs(angleDiff(p.facing, Math.atan2(p.adz, p.adx)));
    return sp > 4.1 || rel > 1.25 ? ['inside', clamp(0.8 + sp / 20, 0.85, 1.2)] : ['outside', 1];
  }
  if (kind === 'stepover') {
    if (sp > 5.5) return ['body', 1];
    return ['classic', clamp(1.12 - sp / 14, 0.85, 1.1)]; // parado, o gesto é mais amplo
  }
  return ['roulette', sp > 4.5 ? 1.2 : 1];
}

// Detecta o começo de um drible e roda a linha do tempo dele.
export function dribbleGesture(v, t, hasBall, dt) {
  const p = v.p;
  let kind = null, el = 0, dur = 0;
  if (p.action === 'skill' && hasBall && (p.skill === 'cut' || p.skill === 'spin')) {
    kind = p.skill; dur = p.skillDur; el = dur - Math.max(0, p.actionT);
  } else if (p.feintT > 0) {
    kind = 'stepover'; dur = p.feintDur; el = dur - p.feintT;
  }
  const d = v.drib;
  // Começo: drible novo, ou o mesmo de novo (o tempo da simulação voltou ao início).
  if (kind && (!d || d.kind !== kind || el < d.el - 0.02)) {
    const [name, scale] = pick(kind, p, v.sp);
    const G = DRIBBLES[kind][name];
    v.drib = { kind, name, G, scale, dir: kind === 'stepover' || kind === 'cut' || kind === 'spin' ? (p.skillDir >= 0 ? 1 : -1) : 1, el, t: el - G.at, end: gestureSpan(G)[1] };
  }
  const D = v.drib;
  if (!D) return;
  // Interrompido (chute, bote, perdeu a bola): sai pela mistura, sem terminar.
  // (Drible do catálogo novo, p.skill sem gesto aqui: quem desenha é skill.js.)
  if (p.kickT > 0 || (p.action !== 'none' && p.action !== 'skill') || (!hasBall && !kind) || (p.action === 'skill' && !kind)) { v.drib = null; return; }
  if (kind === D.kind) { D.el = el; D.t = el - D.G.at; } // em sincronia com a simulação enquanto ela dura
  else D.t += dt;                                       // a saída roda no próprio relógio
  if (D.t > D.end) { v.drib = null; return; }
  applyGesture(t, D.G, D.t, D.dir, 1, v.style.lag, D.scale);
}

// Drible pedido, bola ainda fora do pé (p.sklEsp, até 0,4 s): o corpo responde na hora.
// O quadril baixa, os braços abrem, e os olhos e os ombros vão para o lado da finta (sem
// finta de lado, para o da saída, conferindo por cima do ombro). Ao começar, o drible
// parte desta pose, e ela se desfaz por baixo dele.
function armaDrible(v, t, hasBall, dt) {
  const p = v.p, E = hasBall && p.action === 'none' && p.sklEsp && p.sklEsp.id ? p.sklEsp : null, A = v.arma || (v.arma = { w: { x: 0, v: 0 }, l: { x: 0, v: 0 } });
  if (!E && Math.abs(A.w.x) + Math.abs(A.l.x) < 0.003) { A.w.x = A.w.v = A.l.x = A.l.v = 0; return; }
  if (E && A.id !== E.id + E.lado) {
    const S = skillPorId(E.id), f = (S.fintas || []).find((q) => q.lado), r = S.saida.rumo;
    A.id = E.id + E.lado; A.lado = E.lado * (f ? f.lado : 0.6 * Math.sign(r || S.fases[S.fases.length - 1].corpo.giro));
  } else if (!E) A.id = null;
  const w = mola(A.w, E ? 1 : 0, E ? 32 : 14, 1, dt), l = mola(A.l, E ? A.lado : 0, E ? 32 : 14, 1, dt);
  // (Na pose de base também: a mistura das camadas, calma na corrida, o atrasaria 0,1 s.)
  for (const P of [t, v.loco]) {
    P.drop += 0.055 * w; P.lean -= 0.05 * w; P.nod -= 0.15 * w; P.abd += 0.12 * w; P.elL += 0.15 * w; P.elR += 0.15 * w;
    P.head += 0.42 * l; P.twist -= 0.26 * l; P.sway += 0.07 * l; P.shift += 0.02 * l;
  }
}

export function carryPose(v, t, hasBall, dt) {
  const p = v.p, gk = p.role === 'GK';
  // Condução curta ou marcação de frente: centro de gravidade baixo, braços abertos.
  // (O quadril baixo vem da locomoção, que mantém os pés no chão.) Entra e sai
  // aos poucos: a simulação liga e desliga de um tick para o outro.
  v.closeW = (v.closeW || 0) + ((p.close && !gk ? 1 : 0) - (v.closeW || 0)) * (1 - Math.exp(-8 * dt));
  if (v.closeW > 0.005) {
    const w = v.closeW;
    t.lean -= 0.07 * w; t.abd += (0.2 - t.abd) * w; t.elL += 0.25 * w; t.elR += 0.25 * w;
  }
  if (hasBall && !gk) {
    // Conduzindo: braços só um pouco mais abertos, para equilibrar.
    const fastC = smooth(2, 6, v.sp);
    t.abd += 0.035 + 0.035 * fastC; t.lean -= 0.015; t.elL += 0.05 * fastC; t.elR += 0.05 * fastC;
    const k = (r) => 1 - Math.exp(-r * dt), N = p.action === 'none' ? p.tp : null;
    // Quanto falta para o próximo toque e quanto já passou do último (s).
    const tc = N ? (N.n - v.alpha) * SIM_DT : 9, age = p.touchT > 0 ? PLAYER.touchAnim - p.touchT + v.alpha * SIM_DT : 9;
    // Olhar: na bola pouco antes e durante o toque, levantado entre um toque e
    // outro varrendo o campo, com atraso próprio (mola). Bola colada (condução
    // curta, proteção): quase sempre nela.
    const want = Math.max(age < 0.08 ? 1 : 0, smooth(0.24, 0.12, tc), p.close || p.shield ? 0.75 : 0);
    v.lookD = (v.lookD ?? 1) + (want - (v.lookD ?? 1)) * k(want > (v.lookD ?? 1) ? 12 : 6);
    const nT = -0.06 - 0.34 * v.lookD;
    // (Mola exata: a conta de passo em passo estourava num quadro lento, e a cabeça ficava girando solta.)
    if (!v.lookN || !(dt > 0)) v.lookN = { x: nT, v: 0 };
    t.nod += mola(v.lookN, nT, 10, 1, dt);
    // Cabeça levantada: olha um lado e o outro (cada um no seu ritmo).
    t.head += (1 - v.lookD) * 0.32 * Math.sin(v.clock * 1.3 + (p.id % 5));
    // Corpo junto com o toque: antes dele o peso passa para o pé de apoio (o
    // quadril vai para esse lado e baixa, o joelho cede); no contato o ombro
    // oposto vem à frente; depois o corpo sobe e a passada segue. Suavizado aqui:
    // os toques vêm de um pé e do outro.
    const near = N && tc < 0.2 && tc < age ? smooth(0.2, 0.02, tc) : 0, hit = age < 0.16 ? 1 - smooth(0.03, 0.16, age) : 0;
    const w = Math.max(near, hit), sgT = (near > hit ? N.foot : p.touchSide) ? 1 : -1, fast = smooth(4.4, 7, v.sp);
    v.toqW = (v.toqW || 0) + (w - (v.toqW || 0)) * k(18);
    v.toqS = (v.toqS || 0) + (sgT * w - (v.toqS || 0)) * k(18);
    t.drop += 0.022 * v.toqW; t.shift -= 0.016 * v.toqS; t.sway += 0.03 * v.toqS;
    t.twist += (0.07 + 0.05 * fast) * v.toqS; t.lean -= (0.02 + 0.025 * fast) * v.toqW;
    // Virada: o comando já aponta para o lado novo e o corpo ainda não virou: com a bola
    // ele também baixa e abre os braços. (Olhar, ombros e a deitada: upper.js.)
    const yaw = lerpAngle(p.pFacing, p.facing, v.alpha), tvs = Math.hypot(p.tvx, p.tvz);
    const wa = tvs > 0.3 && p.action === 'none' ? angleDiff(yaw, Math.atan2(p.tvz, p.tvx)) : 0;
    const tW = clamp(wa / 1.2, -1, 1) * smooth(0.25, 0.7, Math.abs(wa));
    v.turnW = (v.turnW || 0) + (tW - (v.turnW || 0)) * k(Math.abs(tW) > Math.abs(v.turnW || 0) ? 16 : 9);
    const aq = Math.abs(v.turnW);
    t.drop += 0.02 * aq; t.abd += 0.07 * aq; // (o quadril já baixou com a força das pernas: locomotion.js)
  } else v.lookD = v.lookN = undefined;
  armaDrible(v, t, hasBall, dt);
  dribbleGesture(v, t, hasBall, dt);
  if (p.action === 'skill' && p.skill === 'spin' && hasBall) {
    // Giro: volta completa sobre a bola (a rotação do corpo inteiro).
    const k = 1 - Math.max(0, p.actionT) / p.skillDur;
    v.spinYaw = p.skillDir * Math.PI * 2 * smooth(0, 1, k);
    t.knL -= 0.15; t.knR -= 0.15;
  }
}
