// Esqueleto do boneco: medidas, malhas, uniforme e a cinemática das pernas.
// Tudo aqui é geometria pura (não sabe de gestos nem da simulação).
import * as THREE from 'three';
import { clamp } from '../../sim/util.js';

export const HIP = 0.93, THIGH = 0.44, SHIN = 0.44, FOOT = 0.05;
export const LEG = THIGH + SHIN, LMAX = LEG - 0.006; // perna quase esticada, nunca travada
export const TOE = 0.2;                              // tornozelo até a ponta da chuteira
export const TAU = Math.PI * 2;
export const FS = 1.85;                              // fase (de cada perna) em que o pé pisa

export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod1 = (v) => v - Math.floor(v);

// Ângulos da pose. Pernas e braços: positivo = para a frente.
// Joelho: negativo = dobrado. Cotovelo: positivo = dobrado.
// hx: perna abrindo para fora. hy: perna girada para fora (ponta do pé para fora, chapa).
// an: inclinação do pé no mundo (positivo = ponta para cima); am: quanto o pé
// segue a canela em vez do chão (no ar, relaxado). shift: quadril para o lado (m).
// sway: coluna dobrando para o lado. abA: um braço mais aberto que o outro
// (positivo = o esquerdo; abd é a abertura comum aos dois).
export const POSE_KEYS = ['thL', 'knL', 'thR', 'knR', 'hxL', 'hxR', 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR',
  'shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'head', 'nod', 'drop', 'shift', 'fwdS'];

// Rascunhos compartilhados (evitam criar objetos a cada quadro).
export const IKO = { th: 0, kn: 0, hx: 0 }, FKO = { f: 0, s: 0 }, ANK = { f: 0, s: 0, y: 0 };

// Cinemática inversa da perna: tornozelo em (fwd à frente, out para fora, y do
// chão) em relação à articulação do quadril, que está a hipH do chão. tilt e
// roll são a inclinação do corpo (a perna herda), descontadas aqui.
export function legIK(o, fwd, out, y, hipH, tilt, roll, right) {
  const down = Math.max(0.12, hipH - y);
  const hx = Math.atan2(out, down);
  const dv = Math.hypot(down, out);
  const dist = clamp(Math.hypot(fwd, dv), 0.3, LMAX);
  const bend = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - dist * dist) / (2 * THIGH * SHIN), -1, 1));
  const lift = Math.acos(clamp((THIGH * THIGH + dist * dist - SHIN * SHIN) / (2 * THIGH * dist), -1, 1));
  o.th = Math.atan2(fwd, dv) + lift - tilt;
  o.kn = -bend;
  o.hx = right ? hx + roll : hx - roll;
  return o;
}

// Quanto o ponto mais baixo do pé da perna i fica abaixo do quadril, na pose o
// (cinemática direta com a mesma ordem de rotações do esqueleto).
export function footDrop(o, i) {
  const K = i ? 'R' : 'L', sg = i ? 1 : -1;
  const th = o['th' + K], kn = o['kn' + K], tl = o.lean * 0.4;
  const h = i ? -o.hyR : o.hyL, sk = SHIN * Math.sin(kn);
  const xs = sk * Math.cos(h), zs = -sk * Math.sin(h), ys = -THIGH - SHIN * Math.cos(kn);
  const x = xs * Math.cos(th) - ys * Math.sin(th);
  const y = xs * Math.sin(th) + ys * Math.cos(th);
  const a = i ? -o.hxR : o.hxL;
  const y1 = y * Math.cos(a) - zs * Math.sin(a), z1 = y * Math.sin(a) + zs * Math.cos(a) + sg * 0.1;
  const x2 = x * Math.cos(tl) - y1 * Math.sin(tl), y2 = x * Math.sin(tl) + y1 * Math.cos(tl);
  const b = -o.twist * 0.5 + o.yawP, z3 = -x2 * Math.sin(b) + z1 * Math.cos(b);
  const y3 = y2 * Math.cos(o.roll) - z3 * Math.sin(o.roll);
  FKO.f = x2; FKO.s = y2 * Math.sin(o.roll) + z3 * Math.cos(o.roll);
  const shin = tl + th + kn, an = o['an' + K];
  const pw = an + (shin - 0.3 - an) * clamp(o['am' + K], 0, 1);
  return -y3 + FOOT + TOE * Math.max(0, Math.sin(-pw)) + 0.06 * Math.max(0, Math.sin(pw));
}

// Cinemática da perna com o corpo inteiro (inclinação, giro do quadril, deitada
// de lado, deslocamentos) na pose c: alvo no referencial do jogador → ângulos da
// perna (plantIK), e ângulos → tornozelo (ankleAt). th/kn/hx são os ângulos em uso.
export class LegKin {
  constructor() { this.th = [0, 0]; this.kn = [0, 0]; this.hx = [0, 0]; }
  set(c) {
    this.c = c;
    this.th[0] = c.thL; this.th[1] = c.thR; this.kn[0] = c.knL; this.kn[1] = c.knR; this.hx[0] = c.hxL; this.hx[1] = c.hxR;
    this.tl = c.lean * 0.4;
    const rr = c.roll, yb = -c.twist * 0.5 + c.yawP;
    this.cr = Math.cos(rr); this.sr = Math.sin(rr); this.cb = Math.cos(yb); this.sb = Math.sin(yb);
    return this;
  }
  plantIK(i, f, s, y, hipY) {
    const c = this.c, sg = i === 1 ? 1 : -1, cr = this.cr, sr = this.sr, cb = this.cb, sb = this.sb;
    const x0 = f - c.fwdS, y0 = y - hipY, z0 = s - c.shift;
    const y1 = y0 * cr + z0 * sr, z1 = -y0 * sr + z0 * cr;     // desfaz a deitada de lado
    const x2 = x0 * cb - z1 * sb, z2 = x0 * sb + z1 * cb;      // desfaz o giro do quadril
    legIK(IKO, x2, sg * (z2 - sg * 0.1), 0, -y1, this.tl, 0, i === 1);
  }
  ankleAt(i, o) {
    const c = this.c, th = this.th, kn = this.kn, hx = this.hx, tl = this.tl;
    const sg = i === 1 ? 1 : -1, a = i === 1 ? -hx[1] : hx[0];
    // Giro da perna (hy) com o joelho dobrado leva a canela para o lado; com a
    // perna aberta (hx) isso vira altura: sem contar, o pé entrava 1–2 cm no chão.
    const h = i === 1 ? -c.hyR : c.hyL, sk = SHIN * Math.sin(kn[i]);
    const xs = sk * Math.cos(h), zs = -sk * Math.sin(h), ys = -THIGH - SHIN * Math.cos(kn[i]);
    const x = xs * Math.cos(th[i]) - ys * Math.sin(th[i]);
    const y = xs * Math.sin(th[i]) + ys * Math.cos(th[i]);
    const y1 = y * Math.cos(a) - zs * Math.sin(a), z1 = y * Math.sin(a) + zs * Math.cos(a) + sg * 0.1;
    const x2 = x * Math.cos(tl) - y1 * Math.sin(tl), y2 = x * Math.sin(tl) + y1 * Math.cos(tl);
    const x3 = x2 * this.cb + z1 * this.sb, z3 = -x2 * this.sb + z1 * this.cb;
    o.f = x3 + c.fwdS; o.y = y2 * this.cr - z3 * this.sr; o.s = y2 * this.sr + z3 * this.cr + c.shift;
    return o;
  }
  // Mistura os ângulos da perna i com os que plantIK acabou de calcular.
  take(i, w) {
    this.th[i] += (IKO.th - this.th[i]) * w; this.kn[i] += (IKO.kn - this.kn[i]) * w; this.hx[i] += (IKO.hx - this.hx[i]) * w;
  }
}

const GEO = {
  torso: new THREE.CapsuleGeometry(0.2, 0.3, 4, 12),
  pelvis: new THREE.CylinderGeometry(0.19, 0.18, 0.22, 12),
  head: new THREE.SphereGeometry(0.115, 14, 12),
  hair: new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  neck: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8),
  thigh: new THREE.CapsuleGeometry(0.085, 0.3, 4, 8),
  shin: new THREE.CapsuleGeometry(0.062, 0.3, 4, 8),
  boot: new THREE.BoxGeometry(0.26, 0.09, 0.11),
  upperArm: new THREE.CapsuleGeometry(0.055, 0.2, 4, 8),
  foreArm: new THREE.CapsuleGeometry(0.045, 0.2, 4, 8),
  ring: new THREE.RingGeometry(0.55, 0.72, 32),
};
const SKINS = [0xf1c7a3, 0xd9a47a, 0xb07a52, 0x7a4f33];
const HAIRS = [0x1c1612, 0x3b2a1a, 0x6b4a2a, 0x111111];
const mats = new Map();
const mat = (color) => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color }));
  return mats.get(color);
};

// Monta o esqueleto em v (root, body, spine, head, braços e pernas).
// As malhas do uniforme levam userData.kit ('shirt' | 'shorts' | 'socks') para
// a troca de cores (setKit) e para quem mais quiser reconhecê-las na cena.
export function buildRig(v, kit, isGK, id) {
  const shirt = mat(isGK ? kit.gk : kit.shirt);
  const shorts = mat(kit.shorts);
  const socks = mat(kit.socks ?? (isGK ? kit.gk : kit.shirt));
  const skin = mat(SKINS[(id * 7) % SKINS.length]);
  const hair = mat(HAIRS[(id * 5) % HAIRS.length]);
  const boot = mat(0x15171c);

  const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const mesh = (geo, m, parent, x, y, z, part) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    if (part) o.userData.kit = part;
    parent.add(o);
    return o;
  };

  v.root = new THREE.Group();
  v.body = group(v.root, 0, HIP, 0); // origem no quadril
  mesh(GEO.pelvis, shorts, v.body, 0, 0.02, 0, 'shorts').scale.set(0.82, 1, 1);

  v.spine = group(v.body, 0, 0.1, 0);
  mesh(GEO.torso, shirt, v.spine, 0, 0.27, 0, 'shirt').scale.set(0.72, 1, 1.12);
  mesh(GEO.neck, skin, v.spine, 0, 0.58, 0);
  v.head = group(v.spine, 0, 0.72, 0);
  mesh(GEO.head, skin, v.head, 0, 0, 0);
  mesh(GEO.hair, hair, v.head, -0.012, 0.012, 0);

  const arm = (side) => {
    const shoulder = group(v.spine, 0, 0.46, side * 0.27);
    mesh(GEO.upperArm, shirt, shoulder, 0, -0.14, 0, 'shirt');
    const elbow = group(shoulder, 0, -0.28, 0);
    mesh(GEO.foreArm, skin, elbow, 0, -0.13, 0);
    return { shoulder, elbow, side };
  };
  const leg = (side) => {
    const hip = group(v.body, 0, 0, side * 0.1);
    hip.rotation.order = 'XZY'; // giro da perna (hy) em torno do próprio eixo, antes do balanço
    mesh(GEO.thigh, skin, hip, 0, -THIGH / 2, 0);
    mesh(GEO.thigh, shorts, hip, 0, -0.1, 0, 'shorts').scale.set(1.12, 0.55, 1.12); // barra do calção
    const knee = group(hip, 0, -THIGH, 0);
    mesh(GEO.shin, socks, knee, 0, -SHIN / 2, 0, 'socks'); // meião
    const ankle = group(knee, 0, -SHIN, 0);
    mesh(GEO.boot, boot, ankle, 0.07, 0, 0);
    return { hip, knee, ankle };
  };
  v.armL = arm(-1); v.armR = arm(1);
  v.legL = leg(-1); v.legR = leg(1);

  v.ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthWrite: false }));
  v.ring.rotation.x = -Math.PI / 2;
  v.ring.position.y = 0.03;
  v.ring.visible = false;
  v.root.add(v.ring);
}

// Troca as cores do uniforme de um boneco já criado. O material em uso pode ter
// sido trocado por outro módulo (iluminação): em vez de supor o tipo, clona o
// material atual com a cor nova (uma cópia por material de origem e cor, para os
// jogadores do mesmo time continuarem dividindo materiais).
const kitMats = new Map();
export function setKit(v, kit, isGK) {
  if (!kit) return;
  const col = {
    shirt: isGK ? (kit.gk ?? kit.shirt) : kit.shirt,
    shorts: kit.shorts,
    socks: isGK ? (kit.gk ?? kit.socks ?? kit.shirt) : (kit.socks ?? kit.shirt),
  };
  v.root.traverse((o) => {
    const part = o.userData && o.userData.kit;
    if (!part || col[part] === undefined || !o.material) return;
    const src = o.userData.kitSrc || o.material;
    o.userData.kitSrc = src;
    const key = src.uuid + ':' + col[part];
    let m = kitMats.get(key);
    if (!m) {
      m = src.clone();
      if (m.color) m.color.setHex(col[part]);
      kitMats.set(key, m);
    }
    o.material = m;
  });
}

// Escreve a pose final nas articulações. o: desvios da camada de inércia
// (só da coluna para cima, para não mexer nos pés).
const NO_INERTIA = { lean: 0, roll: 0, twist: 0, nod: 0, headRoll: 0, armF: 0, armS: 0, comp: 0 };
export function poseRig(v, c, K, rw, kicking, o = NO_INERTIA) {
  const th = K.th, kn = K.kn, hx = K.hx, tiltC = c.lean * 0.4;
  v.legL.hip.rotation.set(hx[0], c.hyL, th[0]); v.legL.knee.rotation.z = kn[0];
  v.legR.hip.rotation.set(-hx[1], -c.hyR, th[1]); v.legR.knee.rotation.z = kn[1];
  // Pé: segue o chão no apoio e relaxa junto da canela no ar.
  const legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const an = i ? c.anR : c.anL, am = i ? c.amR : c.amL;
    const shin = tiltC + th[i] + kn[i];
    let pitch = an + (shin - 0.3 - an) * clamp(am, 0, 1);
    if (!kicking) pitch += (0.05 - pitch) * rw[i]; // no toque o pé chega reto na bola
    legs[i].ankle.rotation.z = clamp(pitch - shin, -1.2, 0.5);
    legs[i].ankle.rotation.x = 0; // o nivelamento lateral (groundBoots) é refeito a cada quadro
  }
  // Braços: a mola joga os dois juntos para a frente/trás e para o lado; na
  // compressão (pisada forte, aterrissagem) eles abrem um pouco, como contrapeso.
  const abdC = -0.5 * o.comp;
  const abA = c.abA || 0;
  v.armL.shoulder.rotation.set(c.abd + abA + abdC - o.armS, 0, c.shL + o.armF); v.armL.elbow.rotation.z = Math.max(0, c.elL - 0.25 * o.armF);
  v.armR.shoulder.rotation.set(-(c.abd - abA) - abdC - o.armS, 0, c.shR + o.armF); v.armR.elbow.rotation.z = Math.max(0, c.elR - 0.25 * o.armF);
  v.spine.rotation.set(c.sway + o.roll, c.twist + o.twist, c.lean * 0.6 + o.lean);
  v.body.rotation.set(c.roll, -c.twist * 0.5 + c.yawP, c.lean * 0.4);
  v.body.position.z = c.shift; v.body.position.x = c.fwdS;
  v.head.rotation.set(-c.sway * 0.5 + o.headRoll, -c.head - c.twist * 0.5 - 0.5 * o.twist, c.nod + o.nod);
}

// Pé atravessando o gramado: a cinemática garante o tornozelo acima do chão,
// mas com a perna girada (chapa) ou a ponta para baixo a chuteira ainda podia
// entrar na grama. Aqui se mede a chuteira de verdade (cantos de baixo, no
// mundo) e o tornozelo gira o bastante para ela ficar por cima do chão.
const BOOT_PTS = [[0.2, -0.045, 0.055], [0.2, -0.045, -0.055], [-0.06, -0.045, 0.055], [-0.06, -0.045, -0.055]];
const _bp = new THREE.Vector3();
const BY = [0, 0, 0, 0];
function bootYs(an) {
  for (let k = 0; k < 4; k++) { const P = BOOT_PTS[k]; BY[k] = _bp.set(P[0], P[1], P[2]).applyMatrix4(an.matrixWorld).y; }
  return BY;
}
export function groundBoots(v) {
  v.root.updateMatrixWorld(true);
  const legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const an = legs[i].ankle;
    let y = bootYs(an);
    const lo0 = Math.min(y[0], y[1], y[2], y[3]);
    if (lo0 > 0.05) continue; // pé no ar: fica como a pose quis
    // Perto do chão, a sola fica nivelada de lado (com a perna aberta ou o corpo
    // deitado, a quina da chuteira entrava na grama).
    const wl = smooth(0.05, 0.015, lo0);
    const dy = (y[0] + y[2] - y[1] - y[3]) / 2;
    const th = Math.asin(clamp(dy / 0.11, -0.8, 0.8)) * wl;
    if (Math.abs(th) > 1e-4) {
      an.rotation.x += th; an.updateMatrixWorld(true);
      y = bootYs(an);
      // O eixo do tornozelo pode estar invertido no mundo: se piorou, vai para o outro lado.
      if (Math.abs((y[0] + y[2] - y[1] - y[3]) / 2) > Math.abs(dy)) { an.rotation.x -= 2 * th; an.updateMatrixWorld(true); }
    }
    for (let it = 0; it < 3; it++) {
      y = bootYs(an);
      const toe = Math.min(y[0], y[1]), heel = Math.min(y[2], y[3]);
      const lo = Math.min(toe, heel);
      if (lo >= 0.002) break;
      // Ponta enterrada: levanta a ponta; calcanhar enterrado: abaixa a ponta.
      const depth = 0.004 - lo;
      const dz = toe <= heel ? Math.asin(clamp(depth / 0.26, 0, 0.9)) : -Math.asin(clamp(depth / 0.26, 0, 0.9));
      an.rotation.z = clamp(an.rotation.z + dz, -1.4, 0.9);
      an.updateMatrixWorld(true);
    }
  }
}
