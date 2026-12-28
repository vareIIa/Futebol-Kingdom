// A bola dentro da rede: voa, quica, rola e troca empurrão com os nós (nos dois sentidos).
// Tudo nas medidas do gol (malha.js): x = quanto passou da linha, já espelhado.
import { BALL } from '../../../config.js';
import { CHAO, POSTE, TUBO } from './malha.js';

const R = BALL.radius;
const WB = 1 / 0.43;       // massa inversa da bola
const GIRA = 1.5;          // R²·M/I: quanto o atrito gira a bola em vez de freá-la (casca oca)
const PANO = 0.45;         // atrito do fio na bola
const GRAMA = 0.45;        // e da grama
const FREIO = 20;          // quanto o trançado segura a bola que entra nele (1/s)
// Armação (d, y, z de cada ponta e raio): a bola não atravessa os tubos.
function armacao({ GH, Z, D }) {
  const T = [];
  for (const c of [-Z, Z]) T.push([0, 0, c, 0, GH, c, POSTE], [D, 0, c, D, GH, c, TUBO], [0, GH, c, D, GH, c, TUBO]);
  T.push([0, GH, -Z, 0, GH, Z, POSTE], [D, GH, -Z, D, GH, Z, TUBO]);
  return T;
}

export class BolaNaRede {
  constructor(G) {
    this.tubos = armacao(G); this.volta = G.volta;
    this.rc = 0.116;
    this.x = this.y = this.z = this.px = this.py = this.pz = 0;
    this.vx = this.vy = this.vz = 0;
    this.wx = this.wy = this.wz = 0;       // giro (rad/s)
    this.toca = 0;                          // nós encostados neste passo
    this.caiu = 0;
  }

  // a: lado do hexágono. O raio de contato é o que faz o meio do fio, e não o nó, encostar na bola.
  malha(a) { this.rc = Math.sqrt(R * R + a * a / 4) + 0.001; }

  solta(x, y, z, vx, vy, vz) {
    this.x = this.px = x; this.y = this.py = y; this.z = this.pz = z;
    this.vx = vx; this.vy = vy; this.vz = vz;
  }

  // Anda t segundos em linha reta (acerta o relógio dela com o do pano; passo: o dele).
  avanca(t, passo) {
    this.x += this.vx * t; this.y = Math.max(R, this.y + this.vy * t); this.z += this.vz * t;
    this.px = this.x - this.vx * passo; this.py = Math.max(R, this.y - this.vy * passo); this.pz = this.z - this.vz * passo;
  }

  get rapidez() { return Math.hypot(this.vx, this.vy, this.vz); }

  integra(h) {
    const k = 1 - BALL.airDrag * this.rapidez * h;
    this.px = this.x; this.py = this.y; this.pz = this.z;
    this.vx *= k; this.vz *= k;
    this.apoio = this.y <= R + 0.003 && Math.abs(this.vy) < 0.05;
    this.vy = this.vy * k - 9.81 * h;
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    this.toca = 0; this.caiu = 0; this.ax = this.ay = this.az = 0;
  }

  // Um nó dentro da bola sai pela superfície dela, e a bola recua na proporção das massas.
  // Quando os dois andaram muito entre si no passo, o que vale é por onde o nó entrou: o
  // centro da bola nunca passa para o outro lado do pano.
  contatos(P, h) {
    const { x, p, w, nos } = P, Rc = this.rc, R2 = Rc * Rc;
    for (let t = 0, m = P.nNos; t < m; t++) {
      const i = nos[t], k = i * 3;
      let rx = x[k] - this.x, ry = x[k + 1] - this.y, rz = x[k + 2] - this.z;
      const d2 = rx * rx + ry * ry + rz * rz;
      if (d2 > 0.36) continue;
      if (x[k + 1] < CHAO + 0.01 && ry < -0.06 && d2 < R2) continue; // fio na grama, embaixo dela
      // Movimento do nó em relação à bola neste passo.
      const mx = rx - (p[k] - this.px), my = ry - (p[k + 1] - this.py), mz = rz - (p[k + 2] - this.pz);
      const m2 = mx * mx + my * my + mz * mz;
      let nx = 0, ny = 0, nz = 0, C = 0;
      if (m2 > 0.0016) {
        // Quanto recuar, pelo caminho do nó, até o ponto em que ele entrou na esfera.
        const ml = Math.sqrt(m2), b = (rx * mx + ry * my + rz * mz) / ml, dentro = b * b - d2 + R2;
        const volta = dentro > 0 ? b + Math.sqrt(dentro) : -1;
        if (volta <= 0) continue; // o caminho não passa pela bola, ou ainda não chegou nela
        if (volta < ml + 0.02) { nx = -mx / ml; ny = -my / ml; nz = -mz / ml; C = volta; }
      }
      if (C === 0) {
        if (d2 >= R2) continue;
        const d = Math.sqrt(d2) || 1e-6;
        nx = rx / d; ny = ry / d; nz = rz / d; C = Rc - d;
      }
      const wi = w[i], s = C / (wi + WB);
      x[k] += nx * s * wi; x[k + 1] += ny * s * wi; x[k + 2] += nz * s * wi;
      this.x -= nx * s * WB; this.y -= ny * s * WB; this.z -= nz * s * WB;
      this.toca++; this.ax += nx * C; this.ay += ny * C; this.az += nz * C;
      // Atrito: o fio agarra a bola até um tanto do aperto; além disso escorrega.
      rx = x[k] - this.x; ry = x[k + 1] - this.y; rz = x[k + 2] - this.z;
      let tx = x[k] - p[k] - (this.x - this.px) - h * (this.wy * rz - this.wz * ry);
      let ty = x[k + 1] - p[k + 1] - (this.y - this.py) - h * (this.wz * rx - this.wx * rz);
      let tz = x[k + 2] - p[k + 2] - (this.z - this.pz) - h * (this.wx * ry - this.wy * rx);
      const tn = tx * nx + ty * ny + tz * nz;
      tx -= tn * nx; ty -= tn * ny; tz -= tn * nz;
      const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (tl < 1e-6) continue;
      const q = Math.min(1, PANO * C / tl) / (wi + WB * (1 + GIRA));
      x[k] -= tx * q * wi; x[k + 1] -= ty * q * wi; x[k + 2] -= tz * q * wi;
      const e = q * WB;
      this.x += tx * e; this.y += ty * e; this.z += tz * e;
      const g = e * GIRA / (R * R * h);
      this.wx += (ry * tz - rz * ty) * g; this.wy += (rz * tx - rx * tz) * g; this.wz += (rx * ty - ry * tx) * g;
    }
  }

  // Tubos da armação e chão.
  armacao() {
    for (const T of this.tubos) {
      const ax = T[3] - T[0], ay = T[4] - T[1], az = T[5] - T[2];
      const t = Math.min(1, Math.max(0, ((this.x - T[0]) * ax + (this.y - T[1]) * ay + (this.z - T[2]) * az) / (ax * ax + ay * ay + az * az)));
      const dx = this.x - T[0] - ax * t, dy = this.y - T[1] - ay * t, dz = this.z - T[2] - az * t, d = Math.hypot(dx, dy, dz), r = R + T[6];
      if (d >= r || d < 1e-6) continue;
      const s = (r - d) / d;
      this.x += dx * s; this.y += dy * s; this.z += dz * s;
    }
    // Atrás do gol: as placas do lado e o primeiro degrau (campos.js, volta).
    const V = this.volta, fundo = V.fundo - R, degrau = V.degrauF - R;
    if (this.x > fundo && this.y < V.altura + R && Math.abs(this.z) > V.vao) { if (this.px <= fundo) this.x = fundo; }
    if (this.x > degrau) this.x = degrau;
    if (this.y < R) { this.y = R; this.caiu = 1; }
  }

  fecha(h) {
    const inv = 1 / h, desce = this.vy;
    let vx = (this.x - this.px) * inv, vy = (this.y - this.py) * inv, vz = (this.z - this.pz) * inv;
    if (this.caiu) {
      const pula = desce < -BALL.minBounce && !this.apoio;
      // Escorregão do ponto de baixo: o atrito troca velocidade por giro até ela rolar.
      const sx = vx + this.wz * R, sz = vz - this.wx * R, s = Math.hypot(sx, sz);
      if (s > 1e-4) {
        const J = Math.min(s / (1 + GIRA), GRAMA * (pula ? -desce * (1 + BALL.restitution) : 9.81 * h)) / s;
        vx -= sx * J; vz -= sz * J;
        this.wz -= sx * J * GIRA / R; this.wx += sz * J * GIRA / R;
      }
      if (pula) vy = -desce * BALL.restitution;
      else {
        vy = Math.max(0, Math.min(vy, 0.02));
        const hs = Math.hypot(vx, vz), n = hs > 0 ? Math.max(0, hs - BALL.rollDecel * h) / hs : 0;
        vx *= n; vz *= n; this.wx *= n; this.wz *= n; this.wy *= 1 - 3 * h;
      }
    }
    // O trançado que cede e aperta em volta da bola gasta o embalo dela na proporção da
    // velocidade: é o que faz o chute de 14 afundar bem menos que o de 28.
    if (this.toca) {
      const l = Math.hypot(this.ax, this.ay, this.az) || 1, nx = this.ax / l, ny = this.ay / l, nz = this.az / l;
      const entra = vx * nx + vy * ny + vz * nz;
      if (entra > 0) { const k = entra * (1 - Math.exp(-FREIO * h * Math.min(1, entra / 4))); vx -= nx * k; vy -= ny * k; vz -= nz * k; }
    }
    this.vx = vx; this.vy = vy; this.vz = vz;
  }
}
