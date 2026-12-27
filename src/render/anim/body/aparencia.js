// A cara e o porte de cada um: do que a ficha do jogador traz (data/looks.js) para os
// números que a malha, a textura e o sombreador usam.
import { TEAM_DB } from '../../../data/teams.js';
import { BOOT_COLORS, DYED, EYE_COLORS, HAIR_COLORS, SKINS, completeLook } from '../../../data/looks.js';
import { faceWeights } from './head.js';
import { bandLift } from './hair.js';
import { clamp } from './geo.js';
import { CALCADO, forma, solado, veste } from './roupa/moldes.js';

function hashStr(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h >>> 0; }
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// Aparência estável: player.look (docs/contrato.md) manda; sem ele, a semente sai
// do nome do time e da posição no elenco (mesmo jogador = mesma cara entre partidas).
export function makeLook(player, teamName, isGK) {
  const p = player || {};
  const L = completeLook(p.look, hashStr((teamName || '') + ':' + (p.slot ?? p.id ?? 0) + ':' + (p.id ?? 0)));
  const seed = L.seed >>> 0, r = rng(seed);
  const style = L.hair.style, bleached = style === 'nevou' && L.hair.color < DYED;
  const hair = HAIR_COLORS[bleached ? DYED : L.hair.color][1], boot = BOOT_COLORS[L.boots.color], X = L.extras, on = (k) => (X[k] === 'nao' ? null : X[k]);
  // Altura (1,68–1,98): o tronco estica ±5% (as pernas da animação não mudam).
  const h = Number.isFinite(p.height) ? p.height : 1.8 + (r() - 0.5) * 0.12;
  const str = p.look || !p.attrs || !Number.isFinite(p.attrs.strength) ? L.body.build : p.attrs.strength;
  const hs = +clamp(1 + (h - 1.82) * 0.32, 0.95, 1.05).toFixed(2);
  const b = Math.round(clamp((str - 0.5) * 2 + (isGK ? 0.1 : 0), -1, 1) * 4) / 4, W = +(1 + 0.105 * b).toFixed(3);
  const num = Number.isFinite(p.number) ? p.number : Number.isFinite(p.shirt) ? p.shirt : isGK ? 1 : (p.slot ?? (p.id % 11)) + 1;
  // Sobrancelha acompanha o cabelo natural; tinta não pega nela.
  const brow = L.hair.color >= DYED || bleached ? HAIR_COLORS[L.beard.color >= DYED ? (L.skin >= 5 ? 0 : 1) : L.beard.color][1] : hair;
  // Roupa de rua: só na vitrine. As faixas, meias e luvas do jogo ficam no vestiário.
  const V = L.outfit === 'rua' && p.hero ? veste(L.roupa) : null;
  const look = {
    seed, src: JSON.stringify(L), skin: SKINS[L.skin], hair, brow, beardColor: HAIR_COLORS[L.beard.color][1], eyes: EYE_COLORS[L.eyes][1],
    hairStyle: style, beardStyle: L.beard.style, browStyle: L.brows.style, browW: L.brows.w,
    faceW: faceWeights({ ...L, body: { build: str } }), ears: L.face.ears, freckles: L.skin <= 2 && (L.hair.color === 7 || r() < 0.12) ? 0.5 + 0.4 * r() : 0, flush: r(),
    boot: boot[1], bootAccent: boot[2], bootDesign: L.boots.model, sole: r() < 0.5 ? 0x1b1d22 : r() < 0.6 ? 0xe8e8e8 : boot[2],
    glove: [0xf0f0f0, 0x22262c, 0xf2e23a, 0x2f8ef0][Math.floor(r() * 4)],
    long: X.sleeves === 'longa', low: X.socks === 'baixa', band: on('band'), bandLift: bandLift(style), wrist: on('wrist'), tape: on('tape'), gloves: isGK ? null : on('gloves'), suit: L.outfit === 'agasalho',
    hs, W, b, num, name: typeof p.name === 'string' ? p.name : null, gk: !!isGK, captain: false,
  };
  if (V) Object.assign(look, { long: false, low: false, band: null, wrist: null, tape: null, gloves: null, gk: false, roupa: V, rua: forma(V), chapeu: V.cabeca ? V.cabeca.tipo : null, oculos: !!V.rosto, boot: V.pe.cor, bootAccent: V.pe.cor2, bootDesign: CALCADO[V.pe.tipo], sole: solado(V.pe) });
  return look;
}

// Dados do time no banco (nomes nas costas, capitão), achados pelo uniforme ou pelo nome.
export function teamOf(kit) {
  if (!kit) return null;
  return TEAM_DB.find((t) => t.kit === kit || t.alt === kit) || TEAM_DB.find((t) => t.name === kit.name) || null;
}
