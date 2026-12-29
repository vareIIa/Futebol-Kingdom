// Esqueleto do boneco: medidas, juntas, uniforme e a cinemática das pernas.
// Tudo aqui é geometria pura (não sabe de gestos nem da simulação). O corpo
// visível (malha com pele presa às juntas) fica em body/.
import * as THREE from 'three';
import { clamp } from '../../sim/util.js';
import { buildBody, setBodyKit, updateBody } from './body/index.js';
import { JUNTA_Z, OMBRO_Y } from './body/shape.js';

export const HIP = 0.93, THIGH = 0.44, SHIN = 0.44, FOOT = 0.05;
export const ALTO = 0.04; // folga do pé que vai no ar até a grama (m)
export const LEG = THIGH + SHIN, LMAX = LEG - 0.006; // perna quase esticada, nunca travada
export const RETA = LEG - 0.0012, PERNA = RETA - 0.0013; // ...e a da passada e da espera, que chega mais perto (joelho a uns 9° de reto)
// A coluna dobra em dois lugares: na lombar (LOMB acima do quadril) e na base do peito (COSTAS acima dela).
export const LOMB = 0.1, COSTAS = 0.17;
export const TOE = 0.2;                              // tornozelo até a ponta da chuteira
export const TAU = Math.PI * 2;
export const FS = 1.85;                              // fase (de cada perna) em que o pé pisa

// Chute ou passe em curso. (Segurando o botão do passe correndo, ainda não: a
// condução segue por baixo, com o corpo armando; kick.js, holdOverlay.)
export const chutando = (v) => v.p.kickT > 0 && !(v.kk && v.kk.holding);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod1 = (v) => v - Math.floor(v);

// Ângulos da pose. Pernas e braços: positivo = para a frente.
// Joelho: negativo = dobrado. Cotovelo: positivo = dobrado.
// hx: perna abrindo para fora. hy: perna girada para fora (ponta do pé para fora, chapa).
// an: inclinação do pé no mundo (positivo = ponta para cima); am: quanto o pé
// segue a canela em vez do chão (no ar, relaxado). shift: quadril para o lado (m).
// sway: coluna dobrando para o lado. arco: a lombar arqueia e o peito compensa (o S das costas;
// negativo = costas arredondadas embaixo). abA: um braço mais aberto que o outro
// (positivo = o esquerdo; abd é a abertura comum aos dois). twL/twR: braço girando
// no próprio eixo (positivo = com o cotovelo dobrado, a mão vai para dentro do corpo).
// pitch: o corpo inteiro virando no ar (positivo = de costas para o chão), só nas
// finalizações acrobáticas (gestures/acro.js) e no que vem delas.
export const POSE_KEYS = ['thL', 'knL', 'thR', 'knR', 'hxL', 'hxR', 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR',
  'shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'head', 'nod', 'drop', 'shift', 'fwdS', 'twL', 'twR', 'pitch', 'arco'];
// Inclinação do quadril para trás na pose c: a parte dele na do tronco e a do corpo virando.
export const inclina = (c) => c.lean * 0.4 + (c.pitch || 0);

// Rascunhos compartilhados (evitam criar objetos a cada quadro).
export const IKO = { th: 0, kn: 0, hx: 0 }, FKO = { f: 0, s: 0 }, ANK = { f: 0, s: 0, y: 0 };

// Cinemática inversa da perna: tornozelo em (fwd à frente, out para fora, y do
// chão) em relação à articulação do quadril, que está a hipH do chão. tilt e
// roll são a inclinação do corpo (a perna herda), descontadas aqui.
// soft (passada da locomoção): perto do alcance máximo a perna estica aos
// poucos (curva macia) em vez de bater no limite: com o alvo um pouco além
// dele (fim do apoio no pique) o joelho ficava parado esticado e estalava ao
// voltar a dobrar. (Os dribles e toques usam o alvo exato.) soft: em quantos metros
// do fim a curva começa (true: 4 mm, que deixa o pé 1 mm curto).
function alcanca(d, soft) {
  if (!soft) return clamp(d, 0.3, LMAX);
  const m = soft === true ? 0.004 : soft, a = RETA - m;
  return d > a ? a + m * (1 - Math.exp((a - d) / m)) : Math.max(0.3, d);
}
export function legIK(o, fwd, out, y, hipH, tilt, roll, right, soft = false) {
  const down = Math.max(0.12, hipH - y);
  const hx = Math.atan2(out, down);
  const dv = Math.hypot(down, out);
  const dist = alcanca(Math.hypot(fwd, dv), soft);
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
  const th = o['th' + K], kn = o['kn' + K], tl = inclina(o);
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
    this.tl = inclina(c);
    const rr = c.roll, yb = -c.twist * 0.5 + c.yawP;
    this.cr = Math.cos(rr); this.sr = Math.sin(rr); this.cb = Math.cos(yb); this.sb = Math.sin(yb);
    return this;
  }
  plantIK(i, f, s, y, hipY, soft = false) {
    const c = this.c, sg = i === 1 ? 1 : -1, cr = this.cr, sr = this.sr, cb = this.cb, sb = this.sb;
    const x0 = f - c.fwdS, y0 = y - hipY, z0 = s - c.shift;
    const y1 = y0 * cr + z0 * sr, z1 = -y0 * sr + z0 * cr;     // desfaz a deitada de lado
    const x2 = x0 * cb - z1 * sb, z2 = x0 * sb + z1 * cb;      // desfaz o giro do quadril
    legIK(IKO, x2, sg * (z2 - sg * 0.1), 0, -y1, this.tl, 0, i === 1, soft);
  }
  // O mesmo, exato e de uma vez, contando a perna girada (hy): com o corpo virado por cima do
  // pé plantado e o joelho dobrado, a conta de cima levava o tornozelo para longe do alvo.
  exact(i, f, s, y, hipY, soft = false) {
    const c = this.c, cr = this.cr, sr = this.sr, cb = this.cb, sb = this.sb, ct = Math.cos(this.tl), st = Math.sin(this.tl);
    const x0 = f - c.fwdS, y0 = y - hipY, z0 = s - c.shift, y1 = y0 * cr + z0 * sr, z1 = -y0 * sr + z0 * cr, x2 = x0 * cb - z1 * sb;
    let x = x2 * ct + y1 * st, v = -x2 * st + y1 * ct, z = x0 * sb + z1 * cb - (i === 1 ? 0.1 : -0.1);
    const d0 = Math.max(1e-4, Math.hypot(x, v, z)), d = alcanca(d0, soft), k = d / d0;
    x *= k; v *= k; z *= k;
    const kn = -Math.acos(clamp((d * d - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1));
    // Quadril → tornozelo no referencial da coxa, já girada; a abertura (a) e a coxa (th) levam ao alvo.
    const h = i === 1 ? -c.hyR : c.hyL, sk = SHIN * Math.sin(kn), ux = sk * Math.cos(h), uy = -THIGH - SHIN * Math.cos(kn), uz = -sk * Math.sin(h);
    const r = Math.max(1e-6, Math.hypot(v, z)), ph = Math.atan2(v, z), q = Math.acos(clamp(uz / r, -1, 1));
    const w = (a) => (a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a), a1 = w(q - ph), a2 = w(-q - ph), a = Math.abs(a1) <= Math.abs(a2) ? a1 : a2;
    IKO.kn = kn; IKO.hx = i === 1 ? -a : a; IKO.th = w(Math.atan2(v * Math.cos(a) + z * Math.sin(a), x) - Math.atan2(uy, ux));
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

const RING_GEO = new THREE.RingGeometry(0.55, 0.72, 32);
const RING_MAT = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthWrite: false });
export const corDoAnel = (cor) => RING_MAT.color.set(cor); // a dois, cada um tem a sua

// Monta o esqueleto em v (root, body, spine, head, braços e pernas) e veste o
// corpo (body/: malha contínua presa a essas juntas, uniforme pintado, tecido).
// As juntas são as mesmas de sempre; a malha do corpo leva userData.kit = 'corpo'.
// player (opcional): atributos (altura, força), número e nome para o corpo e o uniforme.
export function buildRig(v, kit, isGK, id, player = null) {
  const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  v.root = new THREE.Group();
  v.body = group(v.root, 0, HIP, 0); // origem no quadril
  // A coluna: lomb (cintura), torax (base do peito, girando em cima dela) e spine, presa ao peito com
  // a origem lá embaixo: é o referencial dos ombros, da cabeça e das mãos.
  v.lomb = group(v.body, 0, LOMB, 0);
  v.torax = group(v.lomb, 0, COSTAS, 0);
  v.spine = group(v.torax, 0, -COSTAS, 0);
  v.head = group(v.spine, 0, 0.72, 0);

  const arm = (side) => {
    const shoulder = group(v.spine, 0, OMBRO_Y, side * JUNTA_Z);
    const elbow = group(shoulder, 0, -0.28, 0);
    shoulder.rotation.order = 'XZY'; // giro do braço (tw) em torno do próprio eixo, antes do balanço
    elbow.rotation.order = 'ZYX';    // y: antebraço virando a palma (reach.js)
    return { shoulder, elbow, side };
  };
  const leg = (side) => {
    const hip = group(v.body, 0, 0, side * 0.1);
    hip.rotation.order = 'XZY'; // giro da perna (hy) em torno do próprio eixo, antes do balanço
    const knee = group(hip, 0, -THIGH, 0);
    const ankle = group(knee, 0, -SHIN, 0);
    return { hip, knee, ankle };
  };
  v.armL = arm(-1); v.armR = arm(1);
  v.legL = leg(-1); v.legR = leg(1);

  buildBody(v, kit, isGK, id, player, { THIGH, SHIN, LOMB, COSTAS });

  v.ring = new THREE.Mesh(RING_GEO, RING_MAT);
  v.ring.rotation.x = -Math.PI / 2;
  v.ring.position.y = 0.03;
  v.ring.visible = false;
  v.root.add(v.ring);
}

// Troca o uniforme de um boneco já criado (kit = { shirt, shorts, socks, gk } e
// os campos opcionais de src/data/teams.js: padrão, acabamento, escudo...).
// A textura do jogador é repintada; trocar de goleiro para linha troca a malha
// (manga longa e luvas).
export function setKit(v, kit, isGK) {
  if (!kit) return;
  setBodyKit(v, kit, !!isGK);
}

// Depois da pose: ossos auxiliares das dobras, tecido e nível de detalhe (body/index.js).
export { updateBody };

// Escreve a pose final nas articulações. o: desvios da camada de inércia
// (só da coluna para cima, para não mexer nos pés).
const NO_INERTIA = { lean: 0, roll: 0, twist: 0, nod: 0, headRoll: 0, armF: 0, armS: 0, comp: 0 };

// O giro do peito em relação ao quadril, na pose c, dividido entre as duas juntas da coluna: L (a
// lombar) e T (a base do peito). A lombar dobra tanto quanto as costas, para a frente e de lado,
// mas quase não torce: quem torce é o peito. Somadas dão sempre o mesmo giro.
const DOBRA_L = 0.52, LADO_L = 0.5, GIRO_L = 0.22;
const _qc = new THREE.Quaternion(), _ec = new THREE.Euler();
function coluna(c, o, L, T) {
  const x = c.sway + o.roll, y = c.twist + o.twist, z = c.lean * 0.6 + o.lean;
  L.setFromEuler(_ec.set(x * LADO_L, y * GIRO_L, z * DOBRA_L + (c.arco || 0)));
  T.copy(L).invert().multiply(_qc.setFromEuler(_ec.set(x, y, z)));
}
// O referencial do peito (v.spine) em relação ao quadril, na pose c (sem a inércia).
const _qL = new THREE.Quaternion(), _qT = new THREE.Quaternion(), _vL = new THREE.Vector3(), _vT = new THREE.Vector3();
export function colunaM(c, out) {
  coluna(c, NO_INERTIA, _qL, _qT);
  _vL.set(0, COSTAS, 0).applyQuaternion(_qL); _qL.multiply(_qT); _vT.set(0, COSTAS, 0).applyQuaternion(_qL);
  return out.makeRotationFromQuaternion(_qL).setPosition(_vL.x - _vT.x, LOMB + _vL.y - _vT.y, _vL.z - _vT.z);
}
// Quanto o ombro (a articulação) vai à frente com o braço (m).
const OMBRO = 0.026;

export function poseRig(v, c, K, rw, kicking, o = NO_INERTIA) {
  const th = K.th, kn = K.kn, hx = K.hx, tiltC = inclina(c);
  v.legL.hip.rotation.set(hx[0], c.hyL, th[0]); v.legL.knee.rotation.z = kn[0];
  v.legR.hip.rotation.set(-hx[1], -c.hyR, th[1]); v.legR.knee.rotation.z = kn[1];
  // Pé: segue o chão no apoio e relaxa junto da canela no ar.
  const legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const an = i ? c.anR : c.anL, am = i ? c.amR : c.amL;
    const shin = tiltC + th[i] + kn[i];
    let pitch = an + (shin - 0.3 - an) * clamp(am, 0, 1);
    if (!kicking) pitch += ((v.touchPit ? v.touchPit[i] : 0.05) - pitch) * rw[i]; // no toque o pé chega na inclinação dele (contact.js)
    // (Joelho no chão, locomotion.js v.kneel: a canela deita e o pé apoia na ponta; ali o limite abre.)
    const T = legs[i].ankle.rotation, g = K.giro ? K.giro[i] : 9; // (giro: quanto ele pode virar neste quadro; contact.js, limitaPes)
    T.z = clamp(clamp(pitch - shin, -1.2, 0.5 + 0.5 * (v.kneel ? v.kneel[i] : 0)), T.z - g, T.z + g);
    legs[i].ankle.rotation.x = 0; // o nivelamento lateral (groundBoots) é refeito a cada quadro
  }
  // Braços: a mola joga os dois juntos para a frente/trás e para o lado; na
  // compressão (pisada forte, aterrissagem) eles abrem um pouco, como contrapeso.
  const abdC = -0.5 * o.comp;
  const abA = c.abA || 0;
  v.armL.shoulder.rotation.set(c.abd + abA + abdC - o.armS, -(c.twL || 0), c.shL + o.armF); v.armL.elbow.rotation.z = Math.max(0, c.elL - 0.25 * o.armF);
  v.armR.shoulder.rotation.set(-(c.abd - abA) - abdC - o.armS, c.twR || 0, c.shR + o.armF); v.armR.elbow.rotation.z = Math.max(0, c.elR - 0.25 * o.armF);
  for (const a of v.bracos || (v.bracos = [v.armL, v.armR])) a.shoulder.position.x = a.skin[0].position.x = OMBRO * Math.sin(clamp(a.shoulder.rotation.z, -1.2, 1.5));
  coluna(c, o, v.lomb.quaternion, v.torax.quaternion);
  v.body.rotation.set(c.roll, -c.twist * 0.5 + c.yawP, tiltC);
  v.body.position.z = c.shift; v.body.position.x = c.fwdS;
  v.head.rotation.set(-c.sway * 0.5 + o.headRoll, -c.head - c.twist * 0.5 - 0.5 * o.twist, c.nod + o.nod);
}

// Pé atravessando o gramado: a cinemática garante o tornozelo acima do chão,
// mas com a perna girada (chapa) ou a ponta para baixo a chuteira ainda podia
// entrar na grama. Aqui se mede a chuteira de verdade (cantos de baixo, no
// mundo) e o tornozelo gira o bastante para ela ficar por cima do chão. (Só com a sola para baixo:
// de joelhos, com o peito do pé na grama, essa conta virava o tornozelo de um lado para o outro.)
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
    // (Em 18 cm: em 3, o tornozelo virava 40 graus num quadro. O pé que despenca no fim do voleio, desde mais alto.)
    const alto = 0.18 + clamp(v.ankV ? -0.045 * v.ankV[i].y - 0.15 : 0, 0, 0.3);
    if (lo0 > alto) continue; // pé no ar: fica como a pose quis
    // Perto do chão, a sola fica nivelada de lado (com a perna aberta ou o corpo
    // deitado, a quina da chuteira entrava na grama).
    const sola = smooth(0.05, 0.45, an.matrixWorld.elements[5]) * (1 - (v.deitado ? v.deitado[i] : 0)), wl = smooth(alto, 0.015, lo0) * sola;
    if (sola <= 0) continue;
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
      const dz = (toe <= heel ? 1 : -1) * Math.asin(clamp(depth / 0.26, 0, 0.9)) * sola;
      an.rotation.z = clamp(an.rotation.z + dz, -1.4, 0.9);
      an.updateMatrixWorld(true);
    }
  }
}
