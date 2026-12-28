import { Math } from '../core/mat.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Transição suave de 0 a 1 entre a e b.
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Tamanho do passo: cresce com a velocidade; com a bola os passos são mais curtos e rápidos.
export const stepLength = (speed, withBall) => (withBall ? 0.52 + 0.13 * speed : 0.6 + 0.15 * speed);

export function angleDiff(from, to) {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

export function turnToward(angle, target, maxStep) {
  const d = angleDiff(angle, target);
  if (Math.abs(d) <= maxStep) return target;
  return angle + Math.sign(d) * maxStep;
}

export function lerpAngle(a, b, t) {
  return a + angleDiff(a, b) * t;
}

// Distância do ponto (px,pz) ao segmento (ax,az)-(bx,bz).
export function distPointSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// Gerador determinístico: mesma semente, mesma partida.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
