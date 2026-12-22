// Câmeras do jogo. cam.mode (tela de opções) escolhe:
//   'tv'       transmissão: lateral, acompanha a bola
//   'perto'    transmissão aproximada no jogador, com a bola sempre no quadro
//   'jogador'  atrás e acima do jogador, olhando para o gol que ele ataca
import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const PITCH_X = 52.5, PITCH_Z = 34;
const HEIGHT = (back) => 5.4 + back * 0.13; // câmera do jogador: altura pelo recuo (m)
export const CAMERA_MODES = ['tv', 'perto', 'jogador'];

// Suavização, antecipação do ataque, aproximação leve em lances perto do gol e
// tremor pequeno em chutes fortes e na trave valem para todas. Nenhuma pode
// esconder a bola: as duas que seguem o jogador recuam o quanto for preciso.
export class BroadcastCamera {
  constructor(camera) {
    this.camera = camera;
    this.look = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, 30, 62);
    this.target = new THREE.Vector3(); // para onde a câmera olha (com pos, o quadro atual)
    this.lead = new THREE.Vector2();
    this.zoom = 0;          // 0 = aberta, 1 = aproximação máxima
    this.dist = 1;          // distância escolhida nas opções (1 = a de transmissão)
    this.mode = 'tv';
    this.lastMode = '';
    this.back = 0; this.pitch = 0.3; this.yaw = 0; // 'jogador': recuo (m), inclinação e giro (rad)
    this.side = 0;          // 'perto': meia distância jogador–bola que o quadro abraça (m)
    this.shakeA = 0; this.shakeT = 0;
    this.override = null;   // { pos, look } na repetição e na entrada em campo
    this.cut = false;       // próximo update sem suavização (corte de câmera)
  }

  shake(amount) { this.shakeA = Math.min(1, Math.max(this.shakeA, amount)); }

  // opt: by (altura da bola), vx, vz (velocidade dela), attack (-1, 0, 1: para onde o time com a
  // bola ataca), zoom (0..1 desejado), focus ({ x, z, dir }: o jogador seguido e
  // para que lado ele ataca; sem ele, a transmissão).
  update(bx, bz, dt, opt = {}) {
    if (this.override) {
      this.camera.position.copy(this.override.pos);
      this.camera.lookAt(this.override.look);
      return;
    }
    const F = opt.focus, mode = F ? this.mode : 'tv';
    if (mode !== this.lastMode || (F && F.dir !== this.lastDir)) { this.lastMode = mode; this.lastDir = F ? F.dir : 0; this.cut = true; }
    // Aproximação suave: entra devagar e sai mais devagar ainda.
    const zt = clamp(opt.zoom || 0, 0, 1);
    this.zoom += (zt - this.zoom) * this.k(zt > this.zoom ? 1.8 : 0.9, dt);

    if (mode === 'jogador') this.behind(bx, opt.by || 0, bz, F, dt);
    else this.lateral(bx, bz, dt, opt, mode === 'perto' ? F : null);

    // Tremor: deslocamento pequeno e rápido que morre em ~0,4 s.
    this.shakeT += dt;
    this.shakeA *= Math.exp(-7 * dt);
    if (this.shakeA > 0.002) {
      const a = this.shakeA * 0.22, t = this.shakeT;
      this.pos.x += Math.sin(t * 53) * a;
      this.pos.y += Math.sin(t * 61 + 1.3) * a * 0.7;
      this.pos.z += Math.sin(t * 47 + 2.1) * a * 0.5;
    }
    this.cut = false;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
  }

  // Fração do caminho até o alvo neste quadro (tudo, no corte).
  k(rate, dt) { return this.cut ? 1 : 1 - Math.exp(-rate * dt); }

  // Transmissão. Com F ('perto'), centra entre o jogador e a bola e fecha o
  // quadro até onde os dois ainda cabem.
  lateral(bx, bz, dt, opt, F) {
    const vx = opt.vx || 0, vz = opt.vz || 0, attack = opt.attack || 0;
    // Antecipação: olha um pouco à frente da bola e para o lado do ataque.
    const lx = clamp(vx * 0.35, -5, 5) + attack * 3.5, lz = clamp(vz * 0.2, -2.5, 2.5), kl = this.k(1.6, dt);
    this.lead.x += (lx - this.lead.x) * kl;
    this.lead.y += (lz - this.lead.y) * kl;

    let tx = clamp(bx * 0.9 + this.lead.x, -44, 44), tz = bz * 0.55 + this.lead.y, f = 1;
    if (F) {
      // Distância em que os dois cabem: meia largura visível = distância × wide.
      const wide = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect * 0.8;
      bx += vx * 0.25; bz += vz * 0.25; // a bola rápida é esperada, não perseguida
      const need = Math.max(Math.abs(F.x - bx) / 2 / wide, Math.abs(F.z - bz) * 1.35) + 4;
      this.side += (need - this.side) * this.k(need > this.side ? 7 : 1.2, dt);
      f = clamp(this.side / 57, 0.56, 1.3);
      // De perto manda o jogador; aberto, o meio dos dois. Longe demais para os
      // dois, fica a bola (o rótulo na borda da tela diz onde ele está).
      const wb = 0.36 + 0.14 * clamp((f - 0.56) / 0.3, 0, 1), half = 57 * f * wide * 0.85;
      tx = clamp(clamp(F.x * (1 - wb) + bx * wb + this.lead.x * 0.5, bx - half, bx + half), -48, 48);
      tz = clamp((F.z + bz) / 2 * 0.85, -20, 20);
    }
    const k = this.k(F ? 5 : 4, dt);
    this.look.x += (tx - this.look.x) * k;
    this.look.z += (tz - this.look.z) * k;
    f *= (1 - 0.2 * this.zoom * (F ? 0.4 : 1)) * this.dist; // no máximo 20% mais perto: o campo continua jogável
    this.pos.set(this.look.x * 0.92, 27 * f, this.look.z + 50 * f);
    this.target.set(this.look.x, 0.5, this.look.z);
  }

  // Atrás do jogador, virada para o gol que ele ataca (o direcional segue a
  // câmera: session.js). Se a bola fica para trás ou aberta de um lado, a câmera
  // recua até os dois caberem; vira e inclina só um pouco.
  behind(bx, by, bz, F, dt) {
    const d = F.dir, hv = this.camera.fov * Math.PI / 360, hh = Math.atan(Math.tan(hv) * this.camera.aspect);
    const cz = F.z + clamp((bz - F.z) * 0.35, -12, 12), fwd = (bx - F.x) * d; // bola à frente (+) ou atrás (-) dele
    let need = 11 * this.dist;
    for (; need < 90; need *= 1.08) {
      const db = need + fwd, h = HEIGHT(need);
      if (db < 4) continue;
      const v = Math.abs(Math.atan(h / db) - Math.atan(h / need)), l = Math.abs(Math.atan((bz - cz) / db) - Math.atan((F.z - cz) / need));
      if (v < hv * 1.6 && l < hh * 1.6) break;
    }
    this.back += (need - this.back) * this.k(need > this.back ? 7 : 1.4, dt);
    this.look.x += (F.x - this.look.x) * this.k(8, dt);
    this.look.z += (cz - this.look.z) * this.k(5, dt);
    // Atrás do gol sobe por cima da arquibancada (de 8,5 m da linha para trás).
    const x = (this.look.x * d - this.back) * d, h = Math.max(HEIGHT(this.back), 4 + (-x * d - PITCH_X - 7) * 0.62);
    this.pos.set(x, h, clamp(this.look.z, -PITCH_Z - 4, PITCH_Z + 4));
    const dp = Math.max(1, (F.x - x) * d), db = Math.max(1, (bx - x) * d);
    // Inclinação e giro: o jogador no terço de baixo, de frente para o gol; se um
    // dos dois sairia do quadro, cede até ele entrar.
    const hold = (want, a, b, half) => Math.max(Math.min(want, Math.min(a, b) + half), Math.max(a, b) - half);
    const p = hold(Math.atan((h - 0.6) / (this.back * 1.2 + 3)), Math.atan(h / dp), Math.atan((h - by) / db), hv * 0.8);
    const y = clamp(hold(0, Math.atan((F.z - this.pos.z) / dp), Math.atan((bz - this.pos.z) / db), hh * 0.8), -0.5, 0.5);
    this.pitch += (p - this.pitch) * this.k(6, dt);
    this.yaw += (y - this.yaw) * this.k(6, dt);
    const c = 20 * Math.cos(this.pitch);
    this.target.set(x + d * c * Math.cos(this.yaw), h - 20 * Math.sin(this.pitch), this.pos.z + c * Math.sin(this.yaw));
  }
}
