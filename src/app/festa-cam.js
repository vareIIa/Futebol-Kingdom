// Câmera da comemoração (sim/celebration.js). Pouco depois da bola entrar a transmissão corta para
// quem fez o gol e anda com ele, baixa e perto: do lado que ladoDaCamera (sim/festa.js) diz, o mesmo
// para o qual ele se vira quando para. Abre quando ele corre, fecha no gesto e sobe se alguém fica na
// frente. O direcional passa a valer na direção dela (vira).
import * as THREE from 'three';
import { clamp, angleDiff, smoothstep } from '../sim/util.js';
import { ladoDaCamera } from '../sim/festa.js';

const CORTA = 0.75;        // s depois do gol
const FAIXA = 2.7;         // até quando a faixa de GOL cobre a parte de baixo da tela (ui/hud.js)
const LONGE = 14;          // m: mudando de pessoa com mais do que isto entre elas, é outro corte
const P = new THREE.Vector3(), Q = new THREE.Vector3();

export class FestaCam {
  constructor() {
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.on = false; this.az = 0; this.d = 8; this.h = 1.7; this.quem = -1;
    this.preso = null; // direcional que já vinha empurrado no corte: segue valendo como antes até mudar
  }

  // Um quadro. Devolve true enquanto a câmera é daqui; corta: true no quadro em que o plano muda.
  update(m, alpha, dt) {
    const F = m.festa, id = F ? (F.dono || F.by < 0 ? F.eu : F.by) : -1, p = id >= 0 ? m.players[id] : null;
    this.corta = false;
    if (!p || m.phase !== 'goal' || F.t < CORTA) { this.on = false; this.quem = -1; return false; }
    const x = p.px + (p.x - p.px) * alpha, z = p.pz + (p.z - p.pz) * alpha, J = F.junto, s = p.speed;
    const { halfLength: HL, halfWidth: HW, pequeno } = m.campo, fx = pequeno ? -0.6 : 4.6, fz = pequeno ? -0.8 : 3; // até onde ela vai além das linhas (na quadra há muro)
    const novo = !this.on || (this.quem !== id && Math.hypot(x - this.look.x, z - this.look.z) > LONGE);
    if (novo) { this.corta = true; if (!this.on) this.preso = undefined; } // (undefined: vira() guarda o direcional deste instante)
    this.on = true; this.quem = id;
    // De perto no gesto, mais aberta correndo, e o bastante para caber a turma no abraço.
    const quer = J && J.k === 'grupo' ? 6.4 : p.celebPhase === 'gesto' ? (p.celebKind === 'danca' || p.celebKind === 'remada' ? 6.8 : 5.4) : 5.7 + 2.3 * smoothstep(1.5, 6.5, s);
    const k = (r) => (novo ? 1 : 1 - Math.exp(-r * dt));
    this.d += (quer - this.d) * k(1.8);
    this.az = novo ? ladoDaCamera(x, z, F.lado) : this.az + angleDiff(this.az, ladoDaCamera(x, z, F.lado)) * k(2.2);
    const c = Math.cos(this.az), n = Math.sin(this.az);
    // Alguém entre os dois: ela sobe e olha por cima.
    let tapa = 0;
    for (const q of m.players) {
      if (q === p || q.sentOff) continue;
      const dx = q.x - x, dz = q.z - z, f = dx * c + dz * n, l = Math.abs(dz * c - dx * n);
      if (f > 1.6 && f < this.d + 1) tapa = Math.max(tapa, 1 - smoothstep(0.5, 1.1, l));
    }
    this.h += (1.65 + 1.9 * tapa - this.h) * k(2.4);
    // Correndo, olha um pouco adiante dele. Com a faixa de GOL na tela, ele fica acima dela.
    P.set(clamp(x + c * this.d, -HL - fx, HL + fx), this.h, clamp(z + n * this.d, -HW - fz, HW + (pequeno ? 1.6 : 3.4)));
    Q.set(x + p.vx * 0.22, (F.t < FAIXA ? 0.42 : 0.86) + 0.35 * p.celebY, z + p.vz * 0.22);
    this.pos.lerp(P, k(5)); this.look.lerp(Q, k(7));
    return true;
  }

  // O direcional na direção da tela: para cima é para longe da câmera. inp do controle → o (objeto reaproveitado).
  vira(inp, o) {
    Object.assign(o, inp);
    if (!this.on) return o;
    const x = inp.moveX || 0, z = inp.moveZ || 0, l = Math.hypot(x, z);
    if (this.preso === undefined) this.preso = l > 0.3 ? Math.atan2(z, x) : null;
    if (this.preso !== null && (l < 0.3 || Math.abs(angleDiff(this.preso, Math.atan2(z, x))) > 0.6)) this.preso = null;
    // Cima da tela (−z do controle) = −(c, n); direita da tela = (n, −c), com a câmera em (c, n) olhando para ele.
    const c = Math.cos(this.az), n = Math.sin(this.az), g = (a, b) => [n * a + c * b, -c * a + n * b];
    if (this.preso === null) [o.moveX, o.moveZ] = g(x, z);
    return o;
  }
}
