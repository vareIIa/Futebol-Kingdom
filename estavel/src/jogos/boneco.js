// Um boneco da partida fora dela: na cena de um jogo da cidade, com uma pose de menu
// (anim/gestures/menu.js) que o jogo comanda pelos campos do Player.
//
//   const b = new Boneco(cena, { look, height, number, name }, { id, pose, hero, abrigo, casco });
//   b.poe(x, z, yaw)     lugar no chão · b.y: quanto o corpo inteiro sobe (banco de carro)
//   b.anda(dt)           todo quadro, depois de poe
//   b.vai(x, z, yaw, dt, { v, bola })   no lugar dos dois: larga a pose e caminha até lá com o movimento
//                        da partida; devolve true quando parou, e aí b.fica(pose) volta à pose
//
// Ele fica direto na cena, e não dentro do kart ou do carro: o calçado é desenhado por cena.
// casco: { geos, mats } de um capacete (coisas.js). id: único na página inteira.
import { SIM_DT } from '../config.js';
import { PESO, avanca, chegada, gira, rumoDe } from '../sim/motion.js';
import { Player } from '../sim/player.js';
import { angleDiff, stepLength } from '../sim/util.js';
import { PlayerView } from '../render/actors.js';
import { disposeBody } from '../render/anim/body/index.js';
import { entraNaPose } from '../render/anim/gestures/menu.js';
import { veste } from './monta.js';

const KIT = { shirt: 0xf3f5f4, shorts: 0x15181c, socks: 0xf3f5f4, gk: 0xf4d21f, trim: 0x15181c };
const LONGE = { x: 0, y: 0.11, z: 60, px: 0, py: 0.11, pz: 60, vx: 0, vy: 0, vz: 0, spinY: 0 };

export class Boneco {
  constructor(cena, q, { id, pose, hero = 1, abrigo = 0, casco = null }) {
    const p = this.p = new Player(id, 0, -1, 'FW', 0, 0), look = { ...q.look }; this.y = 0;
    if (casco) { look.hair = { ...(look.hair || {}), style: 'raspado' }; if (look.roupa) look.roupa = { ...look.roupa, cabeca: null, rosto: null }; }
    Object.assign(p, { height: q.height, look, hero, number: q.number, name: q.name, menuPose: pose, menuT: 0 });
    const v = this.view = new PlayerView(cena, p); v.abrigo = abrigo; v.setKit(KIT, false);
    if (casco) { this.casco = veste(casco.geos, casco.mats); const hs = v.bodyState.look.hs; this.casco.position.set(0.022, 0.055 * hs, 0); this.casco.scale.setScalar(hs); v.bodyState.headB.add(this.casco); }
  }
  poe(x, z, yaw) { const p = this.p; p.x = p.px = x; p.z = p.pz = z; p.facing = p.pFacing = yaw; }
  anda(dt, bola = LONGE) { this.p.menuT += dt; this.view.update(1, dt, false, false, bola); if (this.y) { this.view.root.position.y = this.y; this.view.root.updateMatrixWorld(true); } }
  vai(x, z, yaw, dt, { v = 1.8, bola = LONGE } = {}) {
    const p = this.p; if (p.menuPose) { p.menuPose = null; p.vx = p.vz = 0; p.savePrev(); p.savePrev(); this.resto = 0; } this.resto += dt;
    for (; this.resto >= SIM_DT; this.resto -= SIM_DT) {
      p.savePrev(); const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), q = d < 0.03 ? 0 : Math.min(v, chegada(d)) / d; p.tvx = dx * q; p.tvz = dz * q;
      avanca(p, p.tvx, p.tvz, PESO, SIM_DT); gira(p, d > 0.35 ? rumoDe(p, p.tvx, p.tvz) ?? yaw : yaw, 1, SIM_DT); p.stride += (Math.PI * p.speed * SIM_DT) / stepLength(p.speed, false);
    }
    this.view.update(this.resto / SIM_DT, dt, false, false, bola); return p.speed < 0.12 && Math.hypot(x - p.x, z - p.z) < 0.12 && Math.abs(angleDiff(p.facing, yaw)) < 0.12;
  }
  fica(pose) { const p = this.p; Object.assign(p, { menuPose: pose, menuT: 0, vx: 0, vz: 0, px: p.x, pz: p.z, pFacing: p.facing }); entraNaPose(this.view); }
  dispose() { if (this.casco) this.casco.removeFromParent(); disposeBody(this.view); }
}
