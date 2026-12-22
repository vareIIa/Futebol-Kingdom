// Bola: esfera com gomos (pentágonos escuros, hexágonos brancos e costuras) e
// uma rotação que segue a física, não só a velocidade:
//  - rolando no chão: sem escorregar — giro = velocidade / raio, no eixo deitado
//    perpendicular ao movimento, medido pelo quanto a bola andou de fato (vale
//    também na repetição, que reposiciona a bola). Logo depois de um passe
//    rasteiro ela escorrega um instante antes de pegar o giro de rolar;
//  - no ar: mantém o giro com que saiu do pé (efeito lateral da simulação,
//    ball.spinY, que ela mesma vai amortecendo, e o giro para a frente,
//    ball.topSpin, quando houver);
//  - no quique: o atrito com a grama puxa o giro para o de rolar.
import * as THREE from 'three';
import { BALL } from '../../config.js';

// Textura gerada uma vez (compartilhada): para cada ponto da esfera, o gomo mais
// próximo (centros das faces de um icosaedro truncado); perto da divisa entre
// dois gomos, a costura.
let TEX = null;
function ballTexture() {
  if (TEX) return TEX;
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const img = g.createImageData(W, H);
  const f = (1 + Math.sqrt(5)) / 2;
  const C = [];
  const add = (x, y, z, pent) => { const l = Math.hypot(x, y, z); C.push([x / l, y / l, z / l, pent]); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) { add(0, a, b * f, 1); add(a, b * f, 0, 1); add(a * f, 0, b, 1); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const c of [-1, 1]) add(a, b, c, 0);
    add(0, a / f, b * f, 0); add(a / f, b * f, 0, 0); add(a * f, 0, b / f, 0);
  }
  for (let py = 0; py < H; py++) {
    const th = ((py + 0.5) / H) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let px = 0; px < W; px++) {
      const ph = ((px + 0.5) / W) * Math.PI * 2;
      // Mesma parametrização da SphereGeometry do three.js.
      const x = -Math.cos(ph) * st, y = ct, z = Math.sin(ph) * st;
      let d1 = -2, d2 = -2, k1 = 0;
      for (let k = 0; k < C.length; k++) {
        // Pentágonos um pouco menores que a divisa pura (como na bola de verdade).
        const d = (C[k][0] * x + C[k][1] * y + C[k][2] * z) - (C[k][3] ? 0.012 : 0);
        if (d > d1) { d2 = d1; d1 = d; k1 = k; } else if (d > d2) d2 = d;
      }
      const seam = Math.acos(Math.min(1, d2)) - Math.acos(Math.min(1, d1)) < 0.03;
      const o = (py * W + px) * 4;
      const col = seam ? [150, 156, 166] : C[k1][3] ? [27, 30, 38] : [246, 246, 242];
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  TEX = new THREE.CanvasTexture(cv);
  TEX.colorSpace = THREE.SRGBColorSpace;
  TEX.anisotropy = 4;
  return TEX;
}

const _ax = new THREE.Vector3(), _q = new THREE.Quaternion();
const _hp = new THREE.Vector3(), _hq = new THREE.Vector3();
// Meio das duas mãos do jogador (palma: 6 cm à frente e 30 cm abaixo do cotovelo).
function handsMid(v, out) {
  v.root.updateMatrixWorld(true);
  out.set(0.06, -0.3, 0).applyMatrix4(v.armL.elbow.matrixWorld);
  _hq.set(0.06, -0.3, 0).applyMatrix4(v.armR.elbow.matrixWorld);
  return out.add(_hq).multiplyScalar(0.5);
}

// Bola no gesto (escrita pelos gestos a cada quadro, antes de a bola ser desenhada):
//  - hold: a bola está presa ao corpo no desenho — nas mãos no lateral
//    (gestures/throwin.js), ou ainda chegando ao pé quando a simulação já a
//    soltou e o pé desenhado ainda não encostou (passe segurado, voleio: a
//    simulação solta a bola sem tempo de preparação). Desenhada em (x, y, z) —
//    com o jogo correndo, no máximo OFF_MAX da simulação (só as mãos com o jogo
//    parado, view, levam a bola livremente).
//  - vin: velocidade da bola na simulação no último quadro desenhado (escrita
//    aqui): no voleio, por onde a bola vinha antes de o chute a desviar.
//  - view (opcional): a bola está entre as mãos deste jogador, com peso w (as
//    mãos chegando a ela); a posição sai das mãos já postas na pose.
//  - lag: escrito no quadro em que o pé encosta (desenho atrasado em relação à
//    simulação): a bola sai do pé e alcança a da simulação em 0,25 s, sem salto
//    (sai mais depressa que o pé e assenta na velocidade da simulação).
// hold vale só para o quadro em que foi escrito (o gesto o escreve de novo a cada quadro).
// Quanto a bola desenhada pode se afastar da simulação com o jogo correndo (m).
export const OFF_MAX = 0.02;

export const BALL_VIS = { hold: false, x: 0, y: 0, z: 0, lag: 0, view: null, w: 1, vin: { x: 0, y: 0, z: 0 } };

export class BallView {
  constructor(scene, ball) {
    this.b = ball;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius, 32, 20),
      new THREE.MeshLambertMaterial({ map: ballTexture() }),
    );
    this.mesh.castShadow = true;
    // Giro atual (rad/s, no mundo) e o estado do quadro anterior.
    this.w = new THREE.Vector3();
    this.init = false;
    this.lx = 0; this.ly = 0; this.lz = 0; this.lvx = 0; this.lvy = 0; this.lvz = 0;
    // Bola presa ao gesto e a diferença que ainda some depois de soltar (BALL_VIS).
    this.held = false; this.ox = 0; this.oy = 0; this.oz = 0; this.offT = 0; this.offD = 0;
    scene.add(this.mesh);
  }

  update(alpha, dt) {
    const b = this.b, r = BALL.radius, V = BALL_VIS;
    let x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha, z = b.pz + (b.z - b.pz) * alpha;
    const h = Math.min(Math.max(dt, 0), 0.1);
    const vx = b.vx || 0, vy = b.vy || 0, vz = b.vz || 0;
    // Bola presa ao gesto (mãos, pé ainda chegando) e a saída dela, sem salto:
    // a diferença para a simulação no último quadro preso some aos poucos.
    if (V.hold && V.view) {
      // Nas mãos: entre as duas (o corpo já foi posto nesta pose), com peso w
      // enquanto as mãos chegam a ela.
      handsMid(V.view, _hp);
      const w = V.w ?? 1;
      V.x = x + (_hp.x - x) * w; V.y = y + (_hp.y - y) * w; V.z = z + (_hp.z - z) * w;
    }
    // Só a bola nas mãos com o jogo parado (lateral: V.view) pode sair de onde a
    // simulação a põe. Com o jogo correndo a bola desenhada é a da simulação, no
    // máximo OFF_MAX dela: se o pé ou a mão desenhados não chegam, quem cede é o
    // corpo, não a bola (antes ela ficava presa ao pé até 2 m atrás da simulação
    // e depois corria até ela: parecia teletransporte).
    const hands = !!V.view;
    V.view = null; V.w = 1;
    const held = V.hold && Number.isFinite(V.x + V.y + V.z) && Math.hypot(V.x - x, V.y - y, V.z - z) < 4;
    V.hold = false;
    if (held) {
      this.held = true; this.ox = V.x - x; this.oy = V.y - y; this.oz = V.z - z;
      if (!hands) this.capOff();
      x += this.ox; y += this.oy; z += this.oz;
    } else if (this.held) {
      // Soltou: sai de onde estava desenhada (no máximo OFF_MAX da simulação) e alcança a simulação.
      this.held = false; this.offT = 0; this.offD = V.lag > 0 ? 0.25 : 0.12; V.lag = 0;
      this.capOff();
    }
    if (!held && this.offD > 0) {
      this.offT += h;
      // Desviada por alguém no caminho: alcança logo.
      if (Math.hypot(vx - this.lvx, vy - this.lvy, vz - this.lvz) > 4 && this.offT > h * 1.5) this.offD = Math.min(this.offD, this.offT + 0.04);
      // Sai já depressa (a bola deixa o pé mais rápida que ele) e assenta na simulação.
      const u = Math.min(1, this.offT / this.offD), k = (1 - u) * (1 - u);
      if (k <= 0) this.offD = 0;
      else { x += this.ox * k; y = Math.max(r, y + this.oy * k); z += this.oz * k; }
    }
    this.mesh.position.set(x, y, z);
    V.vin.x = vx; V.vin.y = vy; V.vin.z = vz;
    if (held) {
      // Presa: sem giro inventado (nas mãos, ou chegando ao pé rolando).
      if (y > r + 0.05) this.w.multiplyScalar(Math.exp(-6 * h));
      this.lx = x; this.ly = y; this.lz = z; this.lvx = vx; this.lvy = vy; this.lvz = vz;
      this.init = true;
      return;
    }
    if (!this.init || Math.hypot(x - this.lx, z - this.lz) > 3 || !(h > 0)) {
      // Primeiro quadro, bola reposicionada ou pausa: sem giro inventado.
      if (!this.init || Math.hypot(x - this.lx, z - this.lz) > 3) this.w.set(0, 0, 0);
      this.init = true;
      this.lx = x; this.ly = y; this.lz = z; this.lvx = vx; this.lvy = vy; this.lvz = vz;
      return;
    }
    const w = this.w;
    const ground = y <= r + 0.015 && Math.abs(vy) < 0.4;
    const hs = Math.hypot(vx, vz);
    // A simulação: spinY > 0 curva a bola para a direita de quem a vê ir, o que
    // fisicamente é giro horário visto de cima (negativo em torno do eixo vertical).
    const wy = -(b.spinY || 0);
    const top = b.topSpin || 0;
    const bounced = this.lvy < -0.5 && vy > 0.3 && y < r + 0.15;
    const kicked = !bounced && Math.hypot(vx - this.lvx, vz - this.lvz) > 1.5;
    if (kicked) {
      // Saiu do pé (ou bateu em alguém): o giro é o que a simulação deu.
      if (hs > 0.1) w.set(vz / hs * top, wy, -vx / hs * top); else w.set(0, wy, 0);
    } else if (bounced) {
      // Quique: o atrito com a grama leva boa parte do giro deitado para o de rolar.
      const k = 0.55;
      w.x += (vz / r - w.x) * k; w.z += (-vx / r - w.z) * k;
    }
    if (ground) {
      // Rolando: sem escorregar, pelo deslocamento real (escorrega um instante e pega).
      const mx = (x - this.lx) / h, mz = (z - this.lz) / h;
      const k = 1 - Math.exp(-28 * h);
      w.x += (mz / r - w.x) * k; w.z += (-mx / r - w.z) * k;
    } else {
      // No ar: o giro deitado se mantém (o ar quase não o freia).
      const k = Math.exp(-0.25 * h);
      w.x *= k; w.z *= k;
    }
    w.y = wy;
    const sp = w.length();
    if (sp > 1e-4) {
      _ax.copy(w).multiplyScalar(1 / sp);
      _q.setFromAxisAngle(_ax, sp * h);
      this.mesh.quaternion.premultiply(_q);
    }
    this.lx = x; this.ly = y; this.lz = z; this.lvx = vx; this.lvy = vy; this.lvz = vz;
  }

  // Diferença desenho–simulação limitada a OFF_MAX.
  capOff() {
    const l = Math.hypot(this.ox, this.oy, this.oz);
    if (l > OFF_MAX) { const k = OFF_MAX / l; this.ox *= k; this.oy *= k; this.oz *= k; }
  }
}
