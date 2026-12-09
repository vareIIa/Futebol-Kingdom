// Condução e dribles: condução curta, pedalada (e a finta de corpo), corte, giro
// e o arrasto na virada. A pose do corpo fica aqui; os pés na bola em contact.js
// (que pergunta a v.drib qual perna vai na bola).
//
// Cada drible é uma linha do tempo (timeline.js) em segundos em relação ao
// contato com a bola, escrita para o lado direito, com variantes escolhidas pela
// situação (velocidade, ângulo). O gesto roda no próprio relógio: começa junto
// com a simulação e pode terminar um pouco depois dela (a saída do drible).
import { angleDiff, clamp } from '../../../sim/util.js';
import { smooth } from '../rig.js';
import { applyGesture, gestureSpan } from '../timeline.js';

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
        abd: [[-0.1, 0.2], [0, 0.52], [0.3, 0.25]],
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
        abd: [[-0.1, 0.2], [0.02, 0.4], [0.3, 0.22]],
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
        abd: [[-0.2, 0.25], [0, 0.55], [0.2, 0.45], [0.4, 0.2]],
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
        abd: [[-0.2, 0.2], [-0.05, 0.55], [0.4, 0.25]],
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
        abd: [[-0.13, 0.3], [0, 0.7], [0.3, 0.65], [0.45, 0.3]],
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
    return sp > 4.5 || rel > 1.25 ? ['inside', clamp(0.8 + sp / 20, 0.85, 1.2)] : ['outside', 1];
  }
  if (kind === 'stepover') {
    if (sp > 6) return ['body', 1];
    return ['classic', clamp(1.12 - sp / 14, 0.85, 1.1)]; // parado, o gesto é mais amplo
  }
  return ['roulette', sp > 5 ? 1.2 : 1];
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

export function carryPose(v, t, hasBall, dt) {
  const p = v.p, gk = p.role === 'GK';
  if (p.close && !gk) {
    // Condução curta ou marcação de frente: centro de gravidade baixo, braços abertos.
    // (O quadril baixo vem da locomoção, que mantém os pés no chão.)
    t.lean -= 0.1; t.abd = 0.32; t.elL += 0.3; t.elR += 0.3;
  }
  if (hasBall && !gk) {
    // Conduzindo: braços um pouco abertos para equilibrar, olhar na bola com
    // levantadas de cabeça de tempos em tempos.
    t.abd += 0.08; t.lean -= 0.04;
    t.nod += -0.3 + 0.24 * Math.max(0, Math.sin(v.clock * 1.4));
  }
  dribbleGesture(v, t, hasBall, dt);
  if (p.action === 'skill' && p.skill === 'spin' && hasBall) {
    // Giro: volta completa sobre a bola (a rotação do corpo inteiro).
    const k = 1 - Math.max(0, p.actionT) / p.skillDur;
    v.spinYaw = p.skillDir * Math.PI * 2 * smooth(0, 1, k);
    t.knL -= 0.15; t.knR -= 0.15;
  }
  if (p.drag && hasBall) {
    // Arrastando a bola numa virada: corpo baixo e inclinado para dentro da curva.
    t.knL -= 0.12; t.knR -= 0.12; t.drop = Math.max(t.drop, 0.05); t.abd = Math.max(t.abd, 0.4);
    t.roll += (p.dragSide === 1 ? 1 : -1) * 0.18;
  }
}
