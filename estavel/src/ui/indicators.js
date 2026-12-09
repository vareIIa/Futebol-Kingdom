// Indicadores de leitura de jogo, discretos:
// - seta no chão do jogador controlado, na direção do direcional (ou do corpo);
//   carregando o chute ela cresce e esquenta de cor;
// - marcador sobre o companheiro que vai receber o passe (prévia fraca antes do
//   toque, cheia depois);
// - número e posição acima do jogador controlado (rótulo em HTML).
import * as THREE from 'three';

const ROLE = { GK: 'GOL', DF: 'DEF', MF: 'MEI', FW: 'ATA' };
const _p = new THREE.Vector3();

export class Indicators {
  constructor(scene, camera) {
    this.camera = camera;
    // Seta: triângulo + haste num só formato plano.
    const sh = new THREE.Shape();
    sh.moveTo(0.95, 0); sh.lineTo(0.62, 0.24); sh.lineTo(0.62, 0.08); sh.lineTo(0.0, 0.08);
    sh.lineTo(0.0, -0.08); sh.lineTo(0.62, -0.08); sh.lineTo(0.62, -0.24); sh.closePath();
    const geo = new THREE.ShapeGeometry(sh);
    geo.rotateX(-Math.PI / 2); // deitada no chão, apontando para +x
    geo.translate(0.75, 0, 0);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.75, depthWrite: false });
    this.arrow = new THREE.Mesh(geo, this.arrowMat);
    this.arrow.renderOrder = 2;
    this.arrow.visible = false;
    scene.add(this.arrow);

    // Marcador do receptor: losango que flutua acima da cabeça.
    this.markMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.9, depthTest: false });
    this.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.markMat);
    this.mark.scale.set(1, 1.6, 1);
    this.mark.renderOrder = 3;
    this.mark.visible = false;
    scene.add(this.mark);
    // Anel no chão do receptor, mais fácil de ver de longe.
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.5, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 28), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    scene.add(this.ring);

    this.label = document.getElementById('plabel');
    this.labelFor = null;
    this.t = 0;
    this.dirX = 1; this.dirZ = 0;
  }

  hide() {
    this.arrow.visible = this.mark.visible = this.ring.visible = false;
    if (this.label) this.label.classList.remove('show');
  }

  // move: [x, z] do direcional no último tick (pode ser zero).
  update(match, alpha, dt, move, enabled) {
    this.t += dt;
    const c = match.controlled;
    if (!enabled || !c || match.phase === 'goal' || match.phase === 'fulltime') { this.hide(); return; }
    const x = c.px + (c.x - c.px) * alpha, z = c.pz + (c.z - c.pz) * alpha;

    // Direção: direcional se estiver sendo usado; senão, para onde o corpo olha.
    let dx = move[0], dz = move[1];
    if (Math.hypot(dx, dz) < 0.2) { dx = Math.cos(c.facing); dz = Math.sin(c.facing); }
    const l = Math.hypot(dx, dz) || 1;
    const k = 1 - Math.exp(-18 * dt);
    this.dirX += (dx / l - this.dirX) * k; this.dirZ += (dz / l - this.dirZ) * k;
    const charge = match.charge || 0;
    this.arrow.visible = true;
    this.arrow.position.set(x, 0.04, z);
    this.arrow.rotation.y = -Math.atan2(this.dirZ, this.dirX);
    const len = 1 + charge * 1.2;
    this.arrow.scale.set(len, 1, 1 + charge * 0.3);
    this.arrowMat.color.setHSL(0.15 - 0.15 * charge, 1, 0.6);
    this.arrowMat.opacity = match.owner === c ? 0.85 : 0.45;

    // Receptor: passe já em viagem, chute armado com alvo, ou prévia pela mira.
    let target = match.passTarget, firm = !!target;
    for (const p of match.players) if (p.kick && p.kick.mate && p.team === c.team) { target = p.kick.mate; firm = true; }
    if (!target && match.owner === c && typeof match.pickPassTarget === 'function') {
      try { target = match.pickPassTarget(c, this.dirX, this.dirZ, 3, 45); } catch { target = null; }
    }
    if (target && target.team === c.team) {
      const tx = target.px + (target.x - target.px) * alpha, tz = target.pz + (target.z - target.pz) * alpha;
      this.mark.visible = this.ring.visible = true;
      this.mark.position.set(tx, 2.35 + Math.sin(this.t * 5) * 0.08, tz);
      this.mark.rotation.y = this.t * 2;
      this.ring.position.set(tx, 0.035, tz);
      this.markMat.opacity = firm ? 0.95 : 0.45;
      this.ringMat.opacity = firm ? 0.6 : 0.22;
    } else {
      this.mark.visible = this.ring.visible = false;
    }

    // Rótulo acima do controlado: número e posição.
    if (this.label) {
      if (this.labelFor !== c) {
        this.labelFor = c;
        this.label.textContent = `${c.slot + 1} · ${ROLE[c.role] || ''}`;
      }
      _p.set(x, 2.25, z).project(this.camera);
      const on = _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1;
      this.label.classList.toggle('show', on);
      if (on) {
        const sx = (_p.x * 0.5 + 0.5) * window.innerWidth, sy = (-_p.y * 0.5 + 0.5) * window.innerHeight;
        this.label.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }
}
