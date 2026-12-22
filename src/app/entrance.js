// Entrada em campo: os 22 perfilados no meio do campo, a câmera passando pelos
// rostos, subindo para o estádio e descendo até a câmera do jogo, já com todos no
// lugar da saída de bola. Só desenho: a simulação fica parada e os jogadores são
// emprestados (o lugar de cada um é guardado e devolvido).
import * as THREE from 'three';

const GAP = 0.86, LINE_Z = -1.4, FACES = 6.9; // distância entre eles, fila (m) e passagem pelos rostos (s)
const SWAP = 8.9, END = 11.2;                 // só o estádio no quadro: todos vão para a saída; e o fim (s)
const EDGE = 0.75 + 10 * GAP;                 // ponta da fila
const KEEP = ['x', 'z', 'px', 'pz', 'vx', 'vz', 'facing', 'pFacing'];

export class Entrance {
  // home: índice na simulação do time que fica à esquerda.
  // finalPose: () → { pos, look } da câmera do jogo.
  constructor(match, cam, home, finalPose) {
    this.match = match; this.cam = cam;
    this.t = 0; this.out = false;
    this.face = null; // o jogador diante da câmera (para a tela mostrar o nome)
    this.saved = match.players.map((p) => Object.fromEntries(KEEP.map((k) => [k, p[k]])));
    this.eye = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    const end = finalPose();
    // [t, posição, para onde olha]
    this.path = [
      [0, [-EDGE - 0.5, 1.64, 1.05], [-EDGE + 0.9, 1.5, LINE_Z]],
      [0.5, [-EDGE + 0.1, 1.64, 1.05], [-EDGE + 1.3, 1.5, LINE_Z]],
      [FACES, [EDGE - 0.6, 1.64, 1.05], [EDGE + 0.2, 1.5, LINE_Z]],
      [SWAP, [9, 15, 27], [-2, 22, -60]],
      [END, end.pos.toArray(), end.look.toArray()],
    ];
    for (const p of match.players) {
      const x = 0.75 + p.slot * GAP;
      p.x = p.px = p.team === home ? -x : x; p.z = p.pz = LINE_Z;
      p.vx = p.vz = 0; p.facing = p.pFacing = Math.PI / 2;
      p.menuPose = 'perfilado'; p.menuT = 0; p.menuEye = this.eye.pos;
    }
    this.aim();
  }

  // Curva suave pelos pontos, com o tempo de cada um (Hermite; parada nas pontas).
  aim() {
    const K = this.path, t = Math.min(this.t, END);
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u;
    const slope = (j, w, a) => (j <= 0 || j >= K.length - 1 ? 0 : (K[j + 1][w][a] - K[j - 1][w][a]) / (K[j + 1][0] - K[j - 1][0]));
    // Na passagem pelos rostos a velocidade é constante: a subida só começa depois.
    const v = (j, w, a) => (j === 1 || j === 2 ? (K[2][w][a] - K[1][w][a]) / (K[2][0] - K[1][0]) : slope(j, w, a));
    const at = (w, a) => (2 * u3 - 3 * u2 + 1) * K[i][w][a] + (u3 - 2 * u2 + u) * h * v(i, w, a) + (3 * u2 - 2 * u3) * K[i + 1][w][a] + (u3 - u2) * h * v(i + 1, w, a);
    this.eye.pos.set(at(1, 0), at(1, 1), at(1, 2));
    this.eye.look.set(at(2, 0), at(2, 1), at(2, 2));
    this.cam.override = this.eye;
  }

  // Um quadro. false: acabou.
  update(dt) {
    this.t += Math.min(dt, 0.05);
    if (this.t >= END) return false;
    if (this.t >= SWAP) this.release();
    else for (const p of this.match.players) p.menuT += dt;
    this.aim();
    this.face = null;
    if (this.t < FACES) {
      let d = GAP;
      const x = this.eye.pos.x + 0.55;
      for (const p of this.match.players) if (Math.abs(p.x - x) < d) { d = Math.abs(p.x - x); this.face = p; }
    }
    return true;
  }

  // Devolve cada um ao seu lugar.
  release() {
    if (this.out) return;
    this.out = true;
    this.match.players.forEach((p, i) => { Object.assign(p, this.saved[i]); p.menuPose = null; p.menuEye = null; p.menuT = 0; });
  }
}
