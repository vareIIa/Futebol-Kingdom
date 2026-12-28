// Câmeras do jogo. cam.mode (tela de opções) escolhe:
//   'tv'       transmissão: lateral, acompanha a bola
//   'perto'    transmissão aproximada no jogador, com a bola sempre no quadro
//   'jogador'  atrás e acima do jogador, olhando para o gol que ele ataca
// Na quadra (campos.js) a transmissão já mostra quase tudo: ela anda pouco. A do jogador não
// cabe entre ele e o muro: ali vale a de perto.
import * as THREE from 'three';
import { ESTADIO } from '../../data/campos.js';

const { clamp, smoothstep } = THREE.MathUtils;
const PITCH_X = 52.5, PITCH_Z = 34;
const FAR = 57;                             // distância da transmissão ao gramado (m)
const HEIGHT = (back) => 5.4 + back * 0.13; // câmera do jogador: altura pelo recuo (m)
const VAI = 0.36;    // quanto dura a ida da câmera até o jogador novo, na troca (s)
const TELEPORT = 25, TELEPORT_QUADRA = 5; // a bola pulou isto num quadro (saída de bola no meio): é outro plano, corta
export const CAMERA_MODES = ['tv', 'perto', 'jogador'];

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// Um eixo da câmera, com peso: vai atrás do alvo sem salto de velocidade nem de
// aceleração, por mais que o alvo pule (passe longo, troca de jogador, reinício),
// e chega freando, sem passar do ponto. r: pressa (1/s); A: aceleração máxima.
// T (s): alvo longe (trocou o jogador seguido) é alcançado num movimento só, que dura mais
// ou menos isso qualquer que seja a distância; a aceleração sobe o que for preciso.
const STEP = 1 / 120;
class Axis {
  constructor(x = 0) { this.x = x; this.v = 0; this.a = 0; this.A = 0; }
  set(x) { this.x = x; this.v = this.a = this.A = 0; }
  go(to, r, A, dt, T = 0) {
    if (T) { this.A = Math.max(4.6 * Math.abs(to - this.x) / (T * T), this.A * Math.exp(-dt / 0.4)); A = Math.max(A, this.A); }
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n, ka = 1 - Math.exp(-3 * r * h);
    for (let i = 0; i < n; i++) {
      const e = to - this.x, d = Math.abs(e);
      const want = Math.sign(e) * Math.min(d * r / 3, Math.sqrt(1.1 * A * d));
      this.a += (clamp((want - this.v) * r, -A, A) - this.a) * ka;
      this.v += this.a * h; this.x += this.v * h;
    }
    return this.x;
  }
}

// Antecipação do ataque, aproximação leve em lances perto do gol, um toque de peso
// em chute forte, trave e bote, e uma respiração leve com o pique de quem se
// controla valem para todas. Nenhuma pode esconder a bola: as duas que seguem o
// jogador recuam o quanto for preciso.
export class BroadcastCamera {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 30, 62);
    this.target = new THREE.Vector3(); // para onde a câmera olha (com pos, o quadro atual)
    this.lead = new THREE.Vector2();
    this.dist = 1;          // distância escolhida nas opções (1 = a de transmissão)
    this.mode = 'tv';
    this.lastMode = ''; this.lastDir = 0; this.lastX = 0;
    // De lado: ponto olhado e distância. Atrás do jogador: posição, inclinação e giro.
    this.look = { x: new Axis(), y: new Axis(0.5), z: new Axis(), far: new Axis(FAR) };
    this.eye = { x: new Axis(), y: new Axis(8), z: new Axis(), pitch: new Axis(0.3), yaw: new Axis() };
    this.run = 0; this.step = 0;   // pique de quem se controla (0..1) e fase da passada dele
    this.kick = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fy: 0, fz: 0 }; // toque de peso: desvio, velocidade e força
    this.override = null;   // { pos, look } na repetição e na entrada em campo
    this.cut = false;       // próximo update sem suavização (corte de câmera)
    this.campo = ESTADIO;
  }

  usaCampo(c) { if (c !== this.campo) { this.campo = c; this.cut = true; } }
  get modo() { return this.campo.pequeno && this.mode === 'jogador' ? 'perto' : this.mode; }
  // Meia largura visível por metro de distância, e a distância da transmissão: na quadra, a que
  // a mostra quase inteira na largura desta tela.
  get abre() { return Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect; }
  get longe() { return this.campo.pequeno ? clamp((this.campo.halfLength + 1.5) / this.abre, 17, 29) : FAR; }

  // Toque de peso: o quadro cede um pouco na direção (x, z) da pancada e volta.
  shake(amount, x = 0, z = 0) {
    if (calm.matches) return;
    const a = Math.min(1, amount), l = Math.hypot(x, z), K = this.kick;
    if (!(a > Math.hypot(K.fx, K.fy, K.fz))) return; // (duas pancadas juntas: vale a maior)
    K.fx = l > 0 ? x / l * a * 0.8 : 0; K.fz = l > 0 ? z / l * a * 0.8 : 0; K.fy = -a * 0.6;
  }

  // opt: by (altura da bola), vx, vz (velocidade do lance: de quem tem a bola, ou da
  // bola solta), free (ninguém está com ela), attack (-1, 0, 1: para onde o time com a
  // bola ataca), zoom (0..1 desejado), focus ({ x, z, vx, vz, dir, step }: o
  // jogador seguido, a velocidade dele, para que lado ataca e o giro da passada em
  // rad/s; sem ele, a transmissão).
  update(bx, bz, dt, opt = {}) {
    if (this.override) {
      this.camera.position.copy(this.override.pos);
      this.camera.lookAt(this.override.look);
      this.lastX = bx;
      return;
    }
    const F = opt.focus, mode = F ? this.modo : 'tv';
    if (mode !== this.lastMode || (F && F.dir !== this.lastDir) || Math.abs(bx - this.lastX) > (this.campo.pequeno ? TELEPORT_QUADRA : TELEPORT)) this.cut = true;
    this.lastMode = mode; this.lastDir = F ? F.dir : 0; this.lastX = bx;

    // Antecipação: olha para onde a jogada vai. Com a bola solta (passe, chute) sai
    // logo atrás dela; com alguém conduzindo, muda devagar.
    const kl = this.k(opt.free ? 4 : 1.8, dt), at = opt.attack || 0;
    this.lead.x += (clamp((opt.vx || 0) * 0.45, -9, 9) + at * 3.5 - this.lead.x) * kl;
    this.lead.y += (clamp((opt.vz || 0) * 0.25, -4, 4) - this.lead.y) * kl;
    this.run += ((F && !calm.matches ? smoothstep(Math.hypot(F.vx, F.vz), 5.8, 8.2) : 0) - this.run) * this.k(1.6, dt);

    if (mode === 'jogador') this.behind(bx, opt.by || 0, bz, F, dt, opt);
    else this.lateral(bx, opt.by || 0, bz, dt, opt.zoom || 0, mode === 'perto' ? F : null);

    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
    this.weigh(dt, F, mode);
    this.cut = false;
  }

  // Fração do caminho até o alvo neste quadro (tudo, no corte).
  k(rate, dt) { return this.cut ? 1 : 1 - Math.exp(-rate * dt); }

  go(axis, to, r, A, dt, T = 0) { if (this.cut) axis.set(to); else axis.go(to, r, A, dt, T); return axis.x; }

  // Transmissão. Com F ('perto'), centra entre o jogador e a bola e fecha o
  // quadro até onde os dois ainda cabem.
  lateral(bx, by, bz, dt, zoom, F) {
    const L = this.look, C = this.campo, q = C.pequeno, D = this.longe, lx = this.lead.x * D / FAR, lz = this.lead.y * D / FAR;
    // Até onde o olhar anda: no campo, quase até a linha de fundo; na quadra, o que falta para ela caber.
    const sobra = Math.max(1.2, C.halfLength + 1.5 - D * this.abre), px = q ? sobra : 44, qx = q ? sobra + 2 : 48, pz = q ? C.halfWidth * 0.4 : 20;
    let tx = clamp(bx * 0.9 + lx, -px, px), tz = q ? clamp(bz * 0.4 + lz, -pz, pz) : bz * 0.55 + lz, f = 1;
    if (F) {
      // Distância em que os dois cabem: meia largura visível = distância × wide.
      const wide = this.abre * 0.8, perto = q ? 0.76 : 0.56;
      bx += lx * 0.5; bz += lz; // a bola rápida é esperada, não perseguida
      const fx = F.x + F.vx * 0.2, fz = F.z + F.vz * 0.2;
      f = clamp((Math.max(Math.abs(fx - bx) / 2 / wide, Math.abs(fz - bz) * 1.35, by * 2.4) + 4) / D, perto, q ? 1.1 : 1.3);
      // De perto manda o jogador; aberto, o meio dos dois. Longe demais para os
      // dois, fica a bola (o rótulo na borda da tela diz onde ele está).
      const wb = 0.36 + 0.14 * clamp((f - perto) / 0.3, 0, 1), half = L.far.x * wide * 0.85;
      tx = clamp(clamp(fx * (1 - wb) + bx * wb + lx * 0.3, bx - half, bx + half), -qx, qx);
      tz = clamp((fz + bz) / 2 * 0.85, -pz, pz);
    }
    // No máximo 20% mais perto: o campo continua jogável. Abre depressa, fecha sem pressa.
    const far = D * f * (1 - 0.2 * clamp(zoom, 0, 1) * (F ? 0.4 : 1)) * this.dist, opens = far > L.far.x;
    this.go(L.far, far, opens ? (F ? 13 : 7) : 3.5, opens ? (F ? 18 : 14) : 9, dt, F && opens ? VAI : 0);
    this.go(L.x, tx, F ? 13 : 9, F ? 30 : 25, dt, F ? VAI : 0);
    this.go(L.z, tz, F ? 12 : 8, F ? 17 : 15, dt, F ? VAI : 0);
    this.go(L.y, 0.5 + clamp(by - 1.5, 0, 14) * 0.25, 6, 12, dt); // a bola alta puxa o olhar para cima
    const k = L.far.x / FAR;
    // (Na quadra, mais do alto: o muro da frente não pode esconder a linha.)
    this.pos.set(L.x.x * 0.92, (q ? 31 : 27) * k, L.z.x + (q ? 47.8 : 50) * k);
    this.target.set(L.x.x, L.y.x, L.z.x);
  }

  // Atrás do jogador, virada para o gol que ele ataca (o direcional segue a
  // câmera: session.js). Se a bola fica para trás ou aberta de um lado, a câmera
  // recua até os dois caberem; vira e inclina só um pouco. O que se suaviza é onde
  // ela está, não o recuo: num passe para a frente o jogador seguido muda e a câmera
  // já está quase no lugar.
  behind(bx, by, bz, F, dt, opt) {
    const E = this.eye, d = F.dir, hv = this.camera.fov * Math.PI / 360, hh = Math.atan(Math.tan(hv) * this.camera.aspect);
    // Onde os dois vão estar daqui a pouco: a câmera leva um tempo para chegar.
    const t = opt.free ? 0.45 : 0.2, qx = clamp(bx + opt.vx * t, -PITCH_X, PITCH_X), qz = clamp(bz + opt.vz * t, -PITCH_Z, PITCH_Z);
    const fx = F.x + F.vx * 0.2, fz = F.z + F.vz * 0.2, cz = fz + clamp((qz - fz) * 0.35, -12, 12);
    const sees = (b, x, z) => {
      const db = b + (x - fx) * d, h = HEIGHT(b); // (x - fx) * d: à frente (+) ou atrás (-) dele
      return db >= 4 && Math.abs(Math.atan(h / db) - Math.atan(h / b)) < hv * 1.4
        && Math.abs(Math.atan((z - cz) / db) - Math.atan((fz - cz) / b)) < hh * 1.4;
    };
    const fits = (b) => sees(b, bx, bz) && sees(b, qx, qz);
    const near = 11 * this.dist;
    let back = near;
    while (back < 90 && !fits(back)) back *= 1.15;
    if (back > near) for (let i = 0, lo = back / 1.15; i < 6; i++) { const m = (lo + back) / 2; if (fits(m)) back = m; else lo = m; }
    const x = this.go(E.x, fx - back * d, 14, 45, dt, VAI);
    const z = this.go(E.z, clamp(cz, -PITCH_Z - 4, PITCH_Z + 4), 14, 31, dt, VAI);
    // Atrás do gol sobe por cima da arquibancada (de 8,5 m da linha para trás).
    const h = this.go(E.y, Math.max(HEIGHT(back), 4 + (-x * d - PITCH_X - 7) * 0.62), 12, 17, dt, VAI);
    this.pos.set(x, h, z);
    // (Na troca, a câmera ainda não passou para trás do jogador novo: segue olhando para a
    // frente, com a bola no quadro, e ele entra por baixo; mirar nele ali era olhar para o chão.)
    const ahead = (q, lo) => Math.max(lo, (q - x) * d), dp = ahead(F.x, back * 0.75), db = ahead(bx, 4);
    // Inclinação e giro: o jogador no terço de baixo, de frente para o gol; se um
    // dos dois sairia do quadro, cede até ele entrar.
    const hold = (want, a, b, half) => Math.max(Math.min(want, Math.min(a, b) + half), Math.max(a, b) - half);
    const p = this.go(E.pitch, hold(Math.atan((h - 0.6) / (back * 1.2 + 3)), Math.atan(h / dp), Math.atan((h - by) / db), hv * 0.7), 16, 4, dt, VAI);
    const y = this.go(E.yaw, clamp(hold(0, Math.atan((F.z - z) / dp), Math.atan((bz - z) / db), hh * 0.75), -0.5, 0.5), 14, 3, dt, VAI);
    const c = 20 * Math.cos(p);
    this.target.set(x + d * c * Math.cos(y), h - 20 * Math.sin(p), z + c * Math.sin(y));
  }

  // Peso, por cima do quadro pronto: a respiração com o pique (só de perto: a
  // transmissão fica na arquibancada) e o toque das pancadas. Só desloca a câmera,
  // sem girar, em proporção à distância: poucos pontos na tela.
  weigh(dt, F, mode) {
    const K = this.kick, C = this.camera.position, D = C.distanceTo(this.target);
    if (F && mode !== 'tv' && this.run > 0.01) {
      this.step += (F.step || 0) * dt;
      const a = this.run * D * 0.0011;
      C.x += Math.sin(this.step) * a; C.y += Math.cos(this.step * 2) * a * 0.6;
    }
    if (Math.abs(K.fx) + Math.abs(K.fy) + Math.abs(K.fz) + Math.abs(K.x) + Math.abs(K.y) + Math.abs(K.z) < 1e-4) return;
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n, fade = Math.exp(-h / 0.035);
    for (let i = 0; i < n; i++) for (const q of ['x', 'y', 'z']) {
      const v = 'v' + q, f = 'f' + q;
      K[v] += (K[f] * 900 - 420 * K[q] - 19 * K[v]) * h; K[q] += K[v] * h; K[f] *= fade;
    }
    const a = D * 0.0042;
    C.x += K.x * a; C.y += K.y * a; C.z += K.z * a;
  }
}
