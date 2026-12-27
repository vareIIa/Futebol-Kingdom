// Horários: cada um define sol (ou refletor principal), céu, preenchimento,
// exposição, cor final e o que acende no estádio. Valores de cor em sRGB.
import { HL, HW } from './common.js';

// Torres de iluminação (as mesmas do estádio): de onde vêm as luzes à noite.
export const TOWER_H = 48;
export const TOWERS = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => [sx * (HL + 20), TOWER_H, sz * (HW + 26)]);

export const TIMES = {
  day: {
    sky: { top: 0x2c5fb4, mid: 0x6b9ddb, horizon: 0xc4d8ea, sun: 0xfff2d8, sunSize: 2.2, halo: 0.25, stars: 0 },
    fog: { color: 0xbccfe0, near: 200, far: 540 },
    hemi: { sky: 0xd4e5ff, ground: 0x587340, intensity: 1.1 },
    // Sol alto, do lado da câmera: rostos e números iluminados, sombra curta.
    sun: { color: 0xfff0da, intensity: 3.3, pos: [-38, 92, 46] },
    fill: { color: 0xdbe6ff, intensity: 0.35, pos: [60, 40, -40] },
    fill2: { color: 0xffffff, intensity: 0, pos: [70, 30, 60] },
    exposure: 1.0,
    rim: { color: 0xffffff, strength: 0.22 },
    shade: { color: 0xe9f0ff, level: 0.30 }, // claro mínimo no lado escuro dos bonecos
    lamps: 0,            // painéis das torres apagados
    glow: 0,
    screen: 1.0,         // telão (brilho)
    boards: 1.0,         // placas de LED em volta do campo
    stands: 1.0,         // claridade das arquibancadas e da torcida
    contact: { blob: 0.32, spokes: 0 },
    // O brilho é de quem emite luz (lâmpada, telão, placa): camisa branca no sol chega a 1.
    bloom: { strength: 0.12, radius: 0.35, threshold: 1.25 },
    grade: { sat: 1.06, contrast: 1.05, gain: [1.0, 1.0, 1.0], lift: [0, 0, 0] },
    sheen: 0.08,
  },
  dusk: {
    sky: { top: 0x3f6fae, mid: 0x86a9cf, horizon: 0xf0bf8e, sun: 0xffc488, sunSize: 1.4, halo: 0.6, stars: 0 },
    fog: { color: 0xd9b996, near: 170, far: 460 },
    // Fim de tarde: céu ainda azul por cima, chão devolvendo verde, sol baixo e quente.
    hemi: { sky: 0xcfe0ff, ground: 0x4a5a2a, intensity: 1.25 },
    sun: { color: 0xffd2a0, intensity: 2.9, pos: [-70, 48, 52] },
    // Preenchimento frio do lado oposto: refletores começando a acender.
    fill: { color: 0xbcd4ff, intensity: 0.45, pos: [60, 40, -40] },
    fill2: { color: 0xffffff, intensity: 0, pos: [70, 30, 60] },
    exposure: 1.12,
    rim: { color: 0xffd9b0, strength: 0.3 },
    shade: { color: 0xf3ecff, level: 0.28 },
    lamps: 1.6,
    glow: 0.35,
    screen: 1.3,
    boards: 1.1,
    stands: 0.95,
    contact: { blob: 0.3, spokes: 0 },
    bloom: { strength: 0.28, radius: 0.5, threshold: 1.1 },
    grade: { sat: 1.08, contrast: 1.06, gain: [1.03, 1.0, 0.96], lift: [0.01, 0.0, 0.0] },
    sheen: 0.08,
  },
  night: {
    sky: { top: 0x020409, mid: 0x07102a, horizon: 0x1b2440, sun: 0x000000, sunSize: 0, halo: 0, stars: 1 },
    fog: { color: 0x161d31, near: 160, far: 430 },
    hemi: { sky: 0x6a7fae, ground: 0x1d2b1c, intensity: 0.6 },
    // Refletor principal: torre do lado da câmera (frente dos jogadores acesa).
    sun: { color: 0xf1f5ff, intensity: 2.7, pos: TOWERS[0] },
    // As outras torres: luz sem sombra, para o volume não sumir no lado oposto.
    fill: { color: 0xeef3ff, intensity: 1.0, pos: TOWERS[3] },
    fill2: { color: 0xf4f6ff, intensity: 0.6, pos: TOWERS[1] },
    exposure: 1.02,
    rim: { color: 0xd4e2ff, strength: 0.4 },
    shade: { color: 0xe6eeff, level: 0.26 },
    lamps: 4,
    glow: 0.7,
    screen: 1.8,
    boards: 1.25,
    // A luz mira o campo: arquibancada na penumbra, o que separa a noite dos outros horários.
    stands: 0.62,
    // Uma mancha por torre que não projeta sombra de verdade (três "raios").
    contact: { blob: 0.3, spokes: 0.2 },
    bloom: { strength: 0.55, radius: 0.55, threshold: 1.1 },
    grade: { sat: 1.04, contrast: 1.08, gain: [0.97, 1.0, 1.05], lift: [0.0, 0.004, 0.015] },
    sheen: 0.09,
  },
};
