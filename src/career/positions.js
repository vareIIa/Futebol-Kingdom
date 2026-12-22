// Posições, atributos e nota geral. Na carreira tudo vai de 1 a 99; toSim passa
// para a escala da partida (0 a 1).
import { ATTR_KEYS, GK_KEYS, fromRating } from '../sim/attributes.js';
import { FORMATIONS, formationOf, functionsOf } from '../sim/squad.js';
import { clamp } from './rng.js';

export { ATTR_KEYS, GK_KEYS };
export const FORMATION_NAMES = Object.keys(FORMATIONS);

export const ATTR_LABELS = {
  pace: 'Velocidade', accel: 'Arranque', stamina: 'Fôlego', strength: 'Força', passing: 'Passe', shooting: 'Finalização',
  dribbling: 'Drible', firstTouch: 'Domínio', tackling: 'Desarme', heading: 'Cabeceio', composure: 'Frieza', vision: 'Visão',
  reflexes: 'Reflexo', reach: 'Envergadura', handling: 'Firmeza', positioning: 'Colocação', rushing: 'Saída do gol', kicking: 'Reposição',
};

// role: setor na simulação · side: -1 esquerda, 1 direita (z da formação)
// w: peso de cada atributo na nota geral · off: quanto os outros ficam abaixo dela
// h: altura mínima e máxima · near: posições vizinhas e quanto rende nelas
export const POS = {
  GOL: { label: 'Goleiro', role: 'GK', side: 0, h: [1.84, 1.99], near: {},
    w: { reflexes: 0.26, reach: 0.17, handling: 0.18, positioning: 0.2, rushing: 0.1, kicking: 0.04, composure: 0.05 } },
  ZAG: { label: 'Zagueiro', role: 'DF', side: 0, h: [1.8, 1.96], near: { VOL: 0.9, LD: 0.86, LE: 0.86 },
    w: { tackling: 0.3, heading: 0.17, strength: 0.15, composure: 0.1, pace: 0.08, passing: 0.07, accel: 0.05, vision: 0.04, stamina: 0.04 } },
  LD: { label: 'Lateral-direito', role: 'DF', side: 1, h: [1.68, 1.85], near: { LE: 0.9, PD: 0.88, ZAG: 0.86, VOL: 0.86 },
    w: { tackling: 0.2, pace: 0.15, stamina: 0.14, accel: 0.12, passing: 0.12, dribbling: 0.08, firstTouch: 0.07, vision: 0.05, strength: 0.04, composure: 0.03 } },
  LE: { label: 'Lateral-esquerdo', role: 'DF', side: -1, h: [1.68, 1.85], near: { LD: 0.9, PE: 0.88, ZAG: 0.86, VOL: 0.86 },
    w: { tackling: 0.2, pace: 0.15, stamina: 0.14, accel: 0.12, passing: 0.12, dribbling: 0.08, firstTouch: 0.07, vision: 0.05, strength: 0.04, composure: 0.03 } },
  VOL: { label: 'Volante', role: 'MF', side: 0, h: [1.72, 1.9], near: { MC: 0.95, ZAG: 0.9, MEI: 0.84 },
    w: { tackling: 0.22, passing: 0.17, stamina: 0.13, strength: 0.11, vision: 0.1, composure: 0.1, firstTouch: 0.09, heading: 0.04, pace: 0.04 } },
  MC: { label: 'Meia', role: 'MF', side: 0, h: [1.68, 1.86], near: { VOL: 0.95, MEI: 0.95, PD: 0.86, PE: 0.86 },
    w: { passing: 0.22, vision: 0.18, firstTouch: 0.14, stamina: 0.11, dribbling: 0.1, composure: 0.1, shooting: 0.07, tackling: 0.05, pace: 0.03 } },
  MEI: { label: 'Meia-atacante', role: 'MF', side: 0, h: [1.66, 1.84], near: { MC: 0.95, PD: 0.92, PE: 0.92, ATA: 0.9 },
    w: { vision: 0.19, passing: 0.18, dribbling: 0.17, firstTouch: 0.15, shooting: 0.12, composure: 0.09, accel: 0.06, pace: 0.04 } },
  PD: { label: 'Ponta-direita', role: 'FW', side: 1, h: [1.66, 1.84], near: { PE: 0.95, MEI: 0.92, ATA: 0.92, LD: 0.84 },
    w: { dribbling: 0.22, pace: 0.19, accel: 0.15, shooting: 0.12, firstTouch: 0.11, passing: 0.09, vision: 0.06, stamina: 0.06 } },
  PE: { label: 'Ponta-esquerda', role: 'FW', side: -1, h: [1.66, 1.84], near: { PD: 0.95, MEI: 0.92, ATA: 0.92, LE: 0.84 },
    w: { dribbling: 0.22, pace: 0.19, accel: 0.15, shooting: 0.12, firstTouch: 0.11, passing: 0.09, vision: 0.06, stamina: 0.06 } },
  ATA: { label: 'Centroavante', role: 'FW', side: 0, h: [1.72, 1.94], near: { MEI: 0.88, PD: 0.92, PE: 0.92 },
    w: { shooting: 0.29, composure: 0.15, heading: 0.12, firstTouch: 0.11, pace: 0.11, strength: 0.08, accel: 0.07, dribbling: 0.07 } },
};
export const POS_KEYS = Object.keys(POS);
export const FIELD_POS = POS_KEYS.filter((k) => k !== 'GOL');

// Nota que os atributos dão numa posição, sem arredondar.
export function overallExact(attrs, pos) {
  let s = 0;
  const w = POS[pos].w;
  for (const k in w) s += w[k] * (attrs[k] == null ? 20 : attrs[k]);
  return s;
}

// Quanto do jogo ele leva para outra posição (1 = a dele).
export function fitOf(p, pos) {
  if (p.pos === pos) return 1;
  if ((p.pos === 'GOL') !== (pos === 'GOL')) return 0.3;
  if (p.alt && p.alt.includes(pos)) return 0.97;
  return POS[p.pos].near[pos] || 0.72;
}
// Nota dele jogando em pos: atributos da posição nova e o costume que falta.
export const ovrAt = (p, pos) => (p.pos === pos ? p.ovr : overallExact(p.attrs, pos) * 0.5 * fitOf(p, pos) + p.ovr * 0.5 * fitOf(p, pos));

// Posição que cada vaga da formação pede, na ordem das vagas da simulação.
const FN_POS = { GK: 'GOL', CB: 'ZAG', DM: 'VOL', CM: 'MC', AM: 'MEI', ST: 'ATA' };
const slotCache = {};
export function slotsOf(formation) {
  if (slotCache[formation]) return slotCache[formation];
  const f = formationOf(formation), fns = functionsOf(f);
  return (slotCache[formation] = f.map((s, i) => {
    const left = s.z < 0, fn = fns[i];
    const pos = FN_POS[fn] || (fn === 'FB' || fn === 'WB' ? (left ? 'LE' : 'LD') : left ? 'PE' : 'PD');
    return { slot: i, pos, fn, x: s.x, z: s.z };
  }));
}

// Atributos na escala da partida. A nota da carreira é a média dos atributos que a
// posição usa; no sorteio da partida rápida (sim/attributes.js) esses mesmos
// atributos ficam uns 6 pontos acima da nota do time. LIFT junta as duas escalas.
const LIFT = 6;
export function toSim(attrs, bonus = null) {
  const out = {};
  for (const k in attrs) out[k] = +clamp(fromRating(attrs[k] + LIFT + ((bonus && bonus[k]) || 0)), 0.05, 0.98).toFixed(3);
  return out;
}
