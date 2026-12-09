// Medidas e utilitários compartilhados pelos módulos do ambiente.
import { PITCH } from '../../config.js';

export const HL = PITCH.halfLength, HW = PITCH.halfWidth;
export const GHW = PITCH.goalHalfWidth, GH = PITCH.goalHeight, GD = PITCH.goalDepth;

// Geometria do estádio (metros). Fica aqui porque só o desenho usa.
export const STAND = {
  gapSide: 7.5,   // da linha lateral até o primeiro degrau
  gapEnd: 8.5,    // da linha de fundo até o primeiro degrau
  rowDepth: 0.85,
  rowRise: 0.48,
  baseH: 1.6,     // altura do primeiro degrau (muro)
  seat: 0.56,     // espaço por torcedor
  rowsFar: 24, rowsEnd: 18, rowsNear: 14,
};

// Cantos do estádio: arquibancada diagonal que parte do ponto onde terminam a
// lateral (x = HL + 12) e a de trás do gol (z = HW + 7). Do lado oposto à
// câmera tem a altura da lateral maior.
export const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
  const o = 0.2 / Math.SQRT2;
  return { sx, sz, x: sx * (HL + 12 + o), z: sz * (HW + 7 + o), ry: Math.atan2(-sx, -sz), rows: sz < 0 ? STAND.rowsFar : STAND.rowsEnd };
});

// Gerador pseudoaleatório fixo: o estádio sai igual em toda carga.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Marca objetos criados pelo ambiente: o resto da cena (bonecos, bola,
// indicadores) é reconhecido por exclusão, sem depender de outros módulos.
export function tagEnv(obj) { obj.userData.env = true; return obj; }
