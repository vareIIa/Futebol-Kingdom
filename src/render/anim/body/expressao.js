// O que o rosto faz: para onde olha, piscada, boca e sobrancelha pelo momento do jogo.
import * as THREE from 'three';
import { attackDir } from '../../../sim/sides.js';
import { clamp } from './geo.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// Rosto: olhar na bola (com pequenas sacadas), piscada e expressão pelo momento do jogo.
// A animação pode mandar no rosto (poses de menu, reações): v.lookAt = {x, y, z}
// no mundo troca o alvo do olhar; v.expr = { open, raise, frown, smile } (0 a 1)
// troca a expressão (campo ausente continua com a do jogo).
export function face(v, st, dt, ball) {
  const U = st.U, p = v.p || {}, r = st.rnd, k = 1 - Math.exp(-dt * 9);
  st.t += dt;
  // Olhar: bola no referencial da cabeça (x frente, y cima, z direita).
  let gx = 0, gy = 0;
  const eye = v.lookAt || ball;
  if (eye && Number.isFinite(eye.x)) {
    _m.copy(v.head.matrixWorld).invert();
    _v.set(eye.x, (eye.y || 0.11), eye.z).applyMatrix4(_m);
    const lx = _v.x - 0.09, ly = _v.y - 0.07, lz = _v.z;
    const yaw = Math.atan2(lz, Math.max(1e-3, lx)), hz = Math.hypot(lx, lz);
    gx = lx > 0 ? clamp(yaw / 0.65, -1, 1) : Math.sign(lz) * 0.9;
    gy = clamp(Math.atan2(ly, Math.max(0.05, hz)) / 0.5, -1, 0.8);
  }
  // Sacadas: o olho não fica cravado; de tempos em tempos dá uma olhada curta ao lado.
  if ((st.sacT -= dt) <= 0) { st.sacT = 0.6 + r() * 1.8; st.sac[0] = (r() - 0.5) * 0.35; st.sac[1] = (r() - 0.5) * 0.25; }
  const ks = 1 - Math.exp(-dt * 30);
  st.gaze[0] += (clamp(gx + st.sac[0], -1, 1) - st.gaze[0]) * ks;
  st.gaze[1] += (clamp(gy + st.sac[1], -1, 1) - st.gaze[1]) * ks;
  // Piscada: 0,15 s a cada 2–6 s.
  if ((st.blinkT -= dt) <= 0) { st.blinkT = 2 + r() * 4; st.blink = 0.15; }
  let bl = 0;
  if (st.blink > 0) { st.blink = Math.max(0, st.blink - dt); bl = Math.sin(Math.PI * (1 - st.blink / 0.15)); }
  // Expressão: [boca aberta, sobrancelha sobe, franze, sorriso].
  let open = 0, raise = 0, frown = 0, smile = 0;
  const sp = Number.isFinite(p.speed) ? p.speed : Math.hypot(p.vx || 0, p.vz || 0);
  if (sp > 5.5) { open = 0.18 + 0.1 * Math.sin(st.t * 9); frown = 0.3; }
  const tired = p.stamina == null ? 0 : clamp(0.55 - p.stamina, 0, 0.55);
  if (tired > 0) { open = Math.max(open, tired * (0.7 + 0.35 * Math.sin(st.t * 5))); raise = Math.max(raise, tired * 0.5); }
  if (p.kickT > 0) { frown = 0.75; open = Math.max(open, 0.08); }
  if (p.action === 'slide' || p.action === 'tackle') { frown = 0.85; open = Math.max(open, 0.45); }
  if (p.action === 'header') { frown = 0.6; open = Math.max(open, 0.3); }
  if (p.action === 'dive') { frown = 0.7; open = Math.max(open, 0.55); }
  if (p.action === 'stun') { raise = 0.7; frown = 0; open = 0.5; }
  if (v.goalT > 0 && ball) {
    if (attackDir(p.team) === Math.sign(ball.x)) { open = 0.75 + 0.25 * Math.sin(st.t * 6); raise = 0.8; frown = 0; smile = 0.7; }
    else { open = 0; raise = 0.2; frown = -0.6; smile = -0.6; }
  }
  if (v.expr) { const e = v.expr; open = e.open ?? open; raise = e.raise ?? raise; frown = e.frown ?? frown; smile = e.smile ?? smile; }
  const F = st.face;
  F[0] += (open - F[0]) * k; F[1] += (raise - F[1]) * k; F[2] += (frown - F[2]) * k; F[3] += (smile - F[3]) * k;
  U.uFace.value.set(st.gaze[0], st.gaze[1], bl, F[0]);
  U.uFace2.value.set(F[1], F[2], F[3], 0);
  st.jaw.rotation.z = -0.19 * F[0];
}
