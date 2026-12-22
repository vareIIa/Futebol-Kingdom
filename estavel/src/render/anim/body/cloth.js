// Tecido solto: barra da camisa, mangas e pernas do calção balançam com atraso.
// Cada peça é um osso filho da junta que a carrega (corpo, ombro, quadril), com
// o pivô na junta (ou no peito, para a barra). Uma "ponta" simulada (partícula
// presa por mola amortecida à posição que teria se fosse rígida) puxa o osso:
// o giro que leva a ponta rígida até a simulada é escrito no osso, limitado a
// poucos graus (o tecido não pode atravessar o corpo que está por dentro).
//
// Estável por construção: passo fixo de 1/120 s (no máximo 8 por quadro), sem
// passo com dt <= 0 (pausa), reinício quando o dt é grande, quando a junta pula
// mais de 0,8 m (teletransporte, repetição, reinício de jogada) ou se algo vira NaN.
import * as THREE from 'three';

const H = 1 / 120, MAXSUB = 8;
const _pw = new THREE.Vector3(), _tw = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3();
const _eq = new THREE.Vector3(), _side = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _s = new THREE.Vector3(), _pos = new THREE.Vector3();

export class Swing {
  // bone: osso de tecido (filho da junta, pivô em bone.position, giro de repouso nulo).
  // tip: ponta em repouso, no referencial da junta. o: { hz (frequência), zeta, maxAng, grav, flutter, billow, phase }
  constructor(bone, tip, o) {
    this.bone = bone;
    this.tip = new THREE.Vector3().copy(tip);
    this.L = this.tip.distanceTo(bone.position);
    const w = 2 * Math.PI * (o.hz || 2);
    this.k = w * w; this.c = 2 * (o.zeta ?? 0.35) * w;
    this.maxAng = o.maxAng ?? 0.1; this.grav = o.grav ?? 0.3; this.flutter = o.flutter ?? 0; this.billow = o.billow ?? 0;
    this.phase = o.phase || 0;
    this.P = new THREE.Vector3(); this.V = new THREE.Vector3();
    this.lastT = new THREE.Vector3(); this.tv = new THREE.Vector3();
    this.ok = false; this.t = 0; this.bw = 0;
  }

  reset() { this.ok = false; }

  step(dt) {
    const bone = this.bone, par = bone.parent, M = par.matrixWorld;
    _pw.copy(bone.position).applyMatrix4(M);
    _tw.copy(this.tip).applyMatrix4(M);
    const jump = _tw.distanceToSquared(this.lastT) > 0.64;
    if (!this.ok || !(dt < 0.25) || jump || !Number.isFinite(this.P.x + this.P.y + this.P.z)) {
      this.P.copy(_tw); this.V.set(0, 0, 0); this.tv.set(0, 0, 0); this.lastT.copy(_tw);
      this.ok = true; this.bw = 0;
      bone.quaternion.identity(); bone.scale.set(1, 1, 1);
      return;
    }
    if (dt <= 0) return; // pausa: fica como está
    // Velocidade da ponta rígida (suavizada): balanço e enfunar crescem com ela.
    const a = 1 - Math.exp(-dt * 10);
    _d.copy(_tw).sub(this.lastT).multiplyScalar(1 / dt);
    this.tv.lerp(_d, a);
    this.lastT.copy(_tw);
    const sp = this.tv.length();
    this.t += dt;

    // Equilíbrio: a ponta rígida, um pouco puxada para baixo pela gravidade
    // (corpo inclinado: o tecido tende a ficar na vertical) e, correndo, um tremular.
    _r.copy(_tw).sub(_pw).multiplyScalar(1 / this.L);           // direção de repouso
    _eq.copy(_tw);
    _eq.x -= _r.x * this.L * this.grav; _eq.y += (-1 - _r.y) * this.L * this.grav; _eq.z -= _r.z * this.L * this.grav;
    if (this.flutter > 0 && sp > 1.5) {
      const f = this.flutter * this.L * Math.min(1, (sp - 1.5) / 6);
      _side.crossVectors(this.tv, _up);
      const ls = _side.length();
      if (ls > 1e-4) {
        _side.multiplyScalar(1 / ls);
        const w = this.t * (9 + 0.4 * sp) + this.phase;
        _eq.addScaledVector(_side, f * Math.sin(w)).addScaledVector(_up, 0.5 * f * Math.sin(w * 1.7 + 1.3));
      }
    }
    // Mola amortecida em passo fixo.
    const n = Math.min(MAXSUB, Math.max(1, Math.ceil(dt / H))), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.V.x += (this.k * (_eq.x - this.P.x) - this.c * this.V.x) * h;
      this.V.y += (this.k * (_eq.y - this.P.y) - this.c * this.V.y) * h;
      this.V.z += (this.k * (_eq.z - this.P.z) - this.c * this.V.z) * h;
      this.P.addScaledVector(this.V, h);
    }
    // Ponta sobre a esfera do pivô, a no máximo maxAng da direção de repouso.
    _d.copy(this.P).sub(_pw);
    let l = _d.length();
    if (!(l > 1e-5)) { _d.copy(_r); l = 1; }
    _d.multiplyScalar(1 / l);
    let cosA = _d.dot(_r);
    if (cosA < Math.cos(this.maxAng)) {
      // Traz para a borda do cone: componente perpendicular normalizada.
      _s.copy(_d).addScaledVector(_r, -cosA);
      const ls = _s.length();
      if (ls > 1e-6) _s.multiplyScalar(1 / ls); else _s.set(0, 0, 0);
      _d.copy(_r).multiplyScalar(Math.cos(this.maxAng)).addScaledVector(_s, Math.sin(this.maxAng));
      cosA = Math.cos(this.maxAng);
      // A partícula volta para a borda e perde a velocidade que a levaria para fora.
      _pos.copy(_pw).addScaledVector(_d, this.L);
      this.V.multiplyScalar(0.5);
      this.P.copy(_pos);
    } else this.P.copy(_pw).addScaledVector(_d, this.L);
    // Giro no mundo (repouso → simulada) levado para o referencial da junta.
    _qw.setFromUnitVectors(_r, _d);
    M.decompose(_pos, _qp, _s);
    _qi.copy(_qp).invert();
    bone.quaternion.copy(_qi).multiply(_qw).multiply(_qp);
    // Enfunar (só a barra da camisa): abre um pouco para fora correndo.
    if (this.billow > 0) {
      this.bw += (Math.min(1, sp / 7) - this.bw) * a;
      const b = 1 + this.billow * this.bw;
      bone.scale.set(b, 1, b);
    }
  }
}
