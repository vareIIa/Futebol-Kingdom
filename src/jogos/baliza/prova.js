// A prova da baliza em conta: a rua, a vaga entre quatro cones, o carro e as regras do instrutor.
// O que se vê está em rua.js, carro.js e cena.js.
//
//   const P = new Prova({ tentativas });      (a dois, uma de cada: revezo.js)
//   P.passo(DT, { volante, gas, freio })     gas anda para a frente, freio para trás
//   P.fase      'prova' → 'errou' (espera e volta ao começo, uma vez) → 'fim', com P.ok
//   P.sinais    o que aconteceu, para o som e o placar (quem lê esvazia)
//   P.rumo(n)   por onde o carro passa se o volante ficar como está
//
// Metros. A rua corre em x; z cresce para a direita, onde estão a vaga e o meio-fio.
import { Math } from '../../core/mat.js';
import { Veiculo } from '../veiculo.js';

export const DT = 1 / 120;
// Popular de dois volumes: entre-eixos de 2,36 m, vira em 4,7 m.
export const CARRO = {
  massa: 930, a: 1.06, b: 1.30, h: 0.52, giro: 1150, bitola: 1.36, mu: [1, 1.02], pico: 0.14, queda: 1.3,
  potencia: 36e3, empurra: 2800, arrasto: 0.6, rola: 160, freia: 0.8, atras: 0.35, re: 2.4, trava: 0.62, ajuda: 0, solta: [1.9, 2.8],
};
// Do centro de massa ao para-choque da frente, ao de trás e à lateral; canto: raio da quina.
export const CORPO = { frente: 1.78, tras: 1.94, meia: 0.79, canto: 0.16 };
export const RUA = { meio: 3.6, x0: -15.5, x1: 12.5 };          // meios-fios em z = ±meio, cavaletes nas pontas
export const VAGA = { x0: -3.2, x1: 3.2, z0: 1.18, z1: RUA.meio };
export const REGRAS = { manobras: 3, toques: 2, tempo: 120, tentativas: 2 };
const SAIDA = [-10.4, -0.5], CONES = [[VAGA.x0, VAGA.z0], [VAGA.x1, VAGA.z0], [VAGA.x0, 3.28], [VAGA.x1, 3.28]];
const CONE = 0.09;                 // raio dele na altura do para-choque
const RODA = 0.77;                 // do meio do carro à face de fora do pneu
const VEL = { 1: 4.0, [-1]: 1.35 }; // m/s com o pedal no fundo
const TORTO = 6 * Math.PI / 180;
const REAGE = 0.35, BOA = 2.42;    // s entre o instrutor falar e o volante mexer · z do carro bem estacionado

const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Prova {
  constructor({ tentativas = REGRAS.tentativas } = {}) { this.v = new Veiculo(CARRO); this.sinais = []; this.tentativas = tentativas; this.tentativa = 0; this.fase = 'prova'; this.ok = false; this.arruma(); }

  // Mais uma tentativa: carro na largada, cones em pé, contas zeradas.
  arruma() {
    this.v.poe(...SAIDA, 0); this.cones = CONES.map(([x, z]) => ({ x, z, livre: 9, anda: 0, caiu: false, ang: 0, va: 0, dx: 1, dz: 0 }));
    Object.assign(this, { fase: 'prova', tentativa: this.tentativa + 1, manobras: 0, toques: 0, t: 0, marcha: 1, troca: 0, dando: false, meioT: 9, quieto: 0, espera: 0, motivo: '', perto: 0, virou: false });
  }
  avisa(tipo, k = 0, extra = null) { this.sinais.push({ tipo, k, extra }); }

  passo(dt, c) {
    if (this.fase === 'fim') { this.solta(dt); return; }
    if (this.fase === 'errou') { this.solta(dt); if ((this.espera += dt) > 3) { if (this.tentativa < this.tentativas) { this.arruma(); this.avisa('denovo'); } else this.acaba(false); } return; }
    const v = this.v, andou = this.t > 0 || c.gas > 0.06 || c.freio > 0.06; if (andou) this.t += dt; // o relógio espera o primeiro pedal
    this.pedais(dt, c); v.passo(dt, { mu: 1, arrasto: 0 }); this.encosta(dt);
    // Cada entrada de ré é uma manobra.
    if (!this.dando && v.u < -0.1) { this.dando = true; this.manobras++; this.avisa('manobra', this.manobras); if (this.manobras > REGRAS.manobras) { this.erra('manobras'); return; } } else if (this.dando && v.u > 0.1) this.dando = false;
    if (this.fase !== 'prova') return;
    if (this.marcha > 0) this.virou = false; else if (!this.virou && v.yaw < -0.35) this.virou = this.chega() > BOA;
    if (this.t >= REGRAS.tempo) { this.erra('tempo'); return; }
    const dentro = this.dentro(); this.quieto = dentro && Math.abs(v.u) < 0.05 && c.gas < 0.06 && c.freio < 0.06 ? this.quieto + dt : 0;
    if (this.quieto > 0.6) this.acaba(true);
  }
  erra(motivo) { this.fase = 'errou'; this.motivo = motivo; this.espera = 0; this.avisa('errou', this.tentativa, motivo); }
  acaba(ok) { this.fase = 'fim'; this.ok = ok; this.avisa(ok ? 'passou' : 'reprovou', 0, this.motivo); }
  solta(dt) { this.pedais(dt, { volante: this.v.vol, gas: 0, freio: 0 }); this.v.passo(dt, { mu: 1, arrasto: 0 }); this.balanca(dt); }

  // Um pedal para cada lado, e o carro anda na velocidade que ele pede. Para trocar o sentido é
  // preciso parar e segurar o pedal um instante: quem só queria frear tem tempo de soltar.
  pedais(dt, c) {
    const v = this.v, T = v.T, quer = lim(c.gas, 0, 1) - lim(c.freio, 0, 1), lado = Math.abs(quer) < 0.06 ? 0 : Math.sign(quer), u = v.u; v.volante = c.volante; v.gas = v.freio = 0;
    if (lado && lado !== this.marcha && Math.abs(u) < 0.06) { if ((this.troca += dt) > 0.24) { this.marcha = lado; this.troca = 0; this.avisa('marcha', lado); } } else this.troca = 0;
    const alvo = lado === this.marcha ? lado * Math.abs(quer) * VEL[lado] : 0; if (!alvo && Math.abs(u) < 0.06) return;
    const freia = alvo * u < 0 || Math.abs(alvo) < Math.abs(u) - 0.05, max = freia ? (lado && lado !== this.marcha ? 3.4 : 1.7) : 1.25, a = lim((alvo - u) * 4.5, -max, max), F = Math.abs(a) * T.massa;
    if (a > 0) v.gas = lim(F / T.empurra, 0, 1); else v.freio = lim(u > 0.4 ? F / (T.freia * T.massa * 9.81) : F / (T.empurra * 0.8), 0, 1);
  }

  // Distância da lataria a um ponto (negativa: dentro) e a normal, para fora do carro.
  dista(px, pz) {
    const v = this.v, c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = px - v.x, dz = pz - v.z, lx = c * dx + s * dz, lz = -s * dx + c * dz, q = CORPO.canto, ax = lim(lx, -CORPO.tras + q, CORPO.frente - q), az = lim(lz, -CORPO.meia + q, CORPO.meia - q), ex = lx - ax, ez = lz - az, d = Math.hypot(ex, ez);
    return { d: d - q, nx: d > 1e-6 ? (c * ex - s * ez) / d : 0, nz: d > 1e-6 ? (s * ex + c * ez) / d : 1 };
  }
  encosta(dt) {
    const v = this.v; this.perto = 9;
    for (const [i, k] of this.cones.entries()) {
      k.livre += dt; if (k.caiu) continue; const q = this.dista(k.x, k.z), fundo = CONE - q.d; this.perto = Math.min(this.perto, -fundo); if (fundo <= 0) continue;
      const [ex, ez] = v.em(k.x - v.x, k.z - v.z), vel = Math.max(0, ex * q.nx + ez * q.nz), novo = k.livre > 0.6; k.livre = 0; k.x += q.nx * fundo; k.z += q.nz * fundo; k.anda += fundo; k.dx = q.nx; k.dz = q.nz; k.va += novo ? 1.6 + 2.4 * vel : vel * dt * 14;
      if (k.anda > 0.2) { k.caiu = true; k.va = Math.max(k.va, 2.6); this.avisa('caiu', vel, [k.x, k.z, i]); this.erra('cone'); return; }
      if (novo) { this.toques++; this.avisa('toque', vel, [k.x, k.z, i]); if (this.toques >= REGRAS.toques) { this.erra('toques'); return; } }
    }
    // Meio-fio: o pneu encosta e o carro escorrega ao longo dele. Só o da vaga conta toque.
    let raspa = 0; this.meioT += dt;
    for (const lado of [1, -1]) for (const lx of [v.T.a, -v.T.b]) {
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw), z = v.z + s * lx + c * lado * RODA, fundo = (z - lado * RUA.meio) * lado; if (fundo <= 0) continue;
      const [, vz] = v.em(c * lx - s * lado * RODA, s * lx + c * lado * RODA), vel = Math.max(0, vz * lado); v.z -= lado * fundo * 0.62; v.yaw -= (lado * fundo * 0.38) / lx; v.u *= 1 - Math.min(0.9, dt * (1.2 + 5 * vel)); raspa = Math.max(raspa, vel);
      if (this.meioT > 0.6 && vel > 0.06) { this.avisa('meiofio', vel, [v.x + c * lx, lado * RUA.meio]); if (lado > 0) { this.toques++; this.avisa('toque', vel, null); if (this.toques >= REGRAS.toques) { this.erra('toques'); return; } } } this.meioT = 0;
    }
    this.raspa = raspa;
    for (const [x, nariz] of [[RUA.x1, CORPO.frente], [RUA.x0, -CORPO.tras]]) { const p = v.x + Math.cos(v.yaw) * nariz, f = (p - x) * Math.sign(nariz); if (f > 0) { v.x -= f * Math.sign(nariz); if (v.u * nariz > 0.3) this.avisa('cavalete', Math.abs(v.u)); if (v.u * nariz > 0) v.u = 0; } }
    this.balanca(dt);
  }
  // Cone de borracha: inclina para longe da pancada e volta; se passou do ponto, deita.
  balanca(dt) { for (const k of this.cones) { if (k.caiu) { k.va += 26 * Math.sin(Math.max(0.15, k.ang)) * dt; k.ang += k.va * dt; if (k.ang > 1.36) { k.ang = 1.36; k.va *= -0.28; } } else { k.va += (-140 * k.ang - 11 * k.va) * dt; k.ang = lim(k.ang + k.va * dt, 0, 0.5); if (!k.ang && k.va < 0) k.va *= -0.5; } } }

  // ---------- onde ele está ----------

  cantos(x = this.v.x, z = this.v.z, yaw = this.v.yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); return [[CORPO.frente, -CORPO.meia], [CORPO.frente, CORPO.meia], [-CORPO.tras, CORPO.meia], [-CORPO.tras, -CORPO.meia]].map(([a, b]) => [x + c * a - s * b, z + s * a + c * b]); }
  dentro() { return Math.abs(this.v.yaw) < TORTO && this.cantos().every(([x, z]) => x > VAGA.x0 && x < VAGA.x1 && z > VAGA.z0); }
  // Da roda mais longe até o meio-fio (m) e o quanto está torto (graus).
  get folga() { const v = this.v, s = Math.sin(v.yaw), c = Math.cos(v.yaw); return Math.max(...[v.T.a, -v.T.b].map((lx) => RUA.meio - (v.z + s * lx + c * RODA))); }
  get torto() { return Math.abs(this.v.yaw) * 180 / Math.PI; }

  // De ré e já torto: em que z ele fica reto, se virar tudo para a esquerda ao ouvir o instrutor.
  chega() {
    const v = this.v, T = v.T, u = Math.max(0.35, Math.abs(v.u)), dt = 0.05; let { yaw, vol } = v, z = v.z - Math.sin(yaw) * T.b;
    for (let t = 0; yaw < -0.02 && t < 12; t += dt) { if (t > REAGE) vol = Math.max(-1, vol - (vol > 0 ? T.solta[1] : T.solta[0]) * dt); z -= Math.sin(yaw) * u * dt; yaw -= (u * Math.tan(vol * T.trava) / v.L) * dt; }
    return z;
  }
  // Em que pé está a manobra, para a fala do instrutor. Os limites vêm da tabela de tools/baliza.html,
  // adiantados pelo tempo de ler e reagir.
  get etapa() {
    const v = this.v, tras = v.x - Math.cos(v.yaw) * CORPO.tras, traz = v.z - Math.sin(v.yaw) * CORPO.tras;
    if (this.dentro()) return 'pare'; if (v.z > VAGA.z0 + 0.4 && v.x > VAGA.x0 && v.x < VAGA.x1) return Math.abs(v.yaw) > TORTO ? 'alinhe' : tras < VAGA.x0 ? 'frente' : v.x + CORPO.frente > VAGA.x1 ? 'tras' : 'alinhe';
    if (this.marcha > 0) {
      if (traz > VAGA.z0 + 0.3) return 'saia'; const para = tras + Math.max(0, v.u) * (0.35 + v.u / 3.4); // onde a traseira fica se ele soltar agora
      if (para < VAGA.x1 - 0.3) return 'passe'; if (v.u > 0.25 && tras < VAGA.x1 + 0.3) return 'pareao';
    } else if (tras < VAGA.x0 + 0.3 && traz < VAGA.z0 + 0.6) return 'saia';
    if (this.virou) return 'esquerda'; return v.yaw > -0.1 && tras > VAGA.x1 + (v.u < -0.1 ? 0.1 : 0.25) ? 'volte' : 'direita';
  }

  // O caminho com o volante parado onde está: pontos do meio do carro a cada 20 cm, e o primeiro
  // em que ele encosta em alguma coisa (bate; -1 se em nenhum).
  rumo(n = 18, lado = this.marcha, d = this.v.d) {
    const v = this.v, L = v.L, out = []; let { x, z, yaw } = v, bate = -1; const guarda = [x, z, yaw];
    for (let i = 0; i <= n; i++) {
      out.push([x, z, yaw]); if (bate < 0) { v.x = x; v.z = z; v.yaw = yaw; const s = Math.sin(yaw), c = Math.cos(yaw); if (this.cones.some((k) => !k.caiu && this.dista(k.x, k.z).d < CONE) || [v.T.a, -v.T.b].some((lx) => z + s * lx + c * RODA > RUA.meio + 0.01)) bate = i; }
      const ds = 0.2 * lado, giro = Math.tan(d) / L, m = yaw + giro * ds * 0.5, b = v.T.b; const cx = x - Math.cos(yaw) * b + Math.cos(m) * ds, cz = z - Math.sin(yaw) * b + Math.sin(m) * ds; yaw += giro * ds; x = cx + Math.cos(yaw) * b; z = cz + Math.sin(yaw) * b;
    }
    [v.x, v.z, v.yaw] = guarda; return { pontos: out, bate };
  }
}
