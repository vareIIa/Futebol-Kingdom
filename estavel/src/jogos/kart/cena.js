// Uma ida ao kartódromo, do sobrevoo à bandeirada: junta a conta (corrida.js) com o que se vê
// (cenario.js, modelo.js) e o que se ouve (som.js). É a "vista" da tela: ui/flow.js chama
// update(dt) e render() a cada quadro.
//
//   const J = new JogoKart(stage, { modo, voltas, pilotos, seed, fantasma, marca, recorde, dono, sound, vibra });
//   await J.prepara();     monta aos poucos, para a página não travar
//   J.fase                 'vitrine' (parado, câmera passeando) → 'corrida' → 'fim'
//   J.comeca()             acende as luzes; no recorde, o kart arranca
//   J.comando              { volante, gas, freio, tras } de quem joga, lido a cada passo; null: piloto automático
//   J.corrida · J.avisos   posições e tempos · o que aconteceu, para o placar (quem lê esvazia)
//
// pilotos[0] é quem joga: { nome, ritmo, coragem, mao, vaga, cor, cor2, numero, look, height }.
// No recorde, fantasma é o rastro da melhor volta dele (J.fantasma da outra vez) e marca, o tempo
// dela em segundos. Os dois mudam assim que ele a supera.
import * as THREE from 'three';
import { Fumaca, Marcas } from '../efeitos.js';
import { Mundo } from '../mundo.js';
import { Cenario } from './cenario.js';
import { Corrida, DT } from './corrida.js';
import { Kart3D, RODAS, soltaKarts } from './modelo.js';
import { LARGADA, entre, giro, onde, pista } from './pista.js';
import { SomKart } from './som.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), macio = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const TOPO = 17; // m/s: a velocidade que enche o som, o campo de visão e o tremor
const respira = () => new Promise((r) => { setTimeout(r); });

// Câmera em volta do kart: th é o ângulo a partir da frente dele (π fica atrás), r a distância,
// h a altura, frente e y para onde olha, lado quanto o assunto sai do centro (fração da tela).
const ATRAS = { th: Math.PI, r: 3.5, h: 1.42, frente: 5.4, y: 0.6, fov: 61, lado: 0 };
const VITRINE = { th: 1.1, r: 4.7, h: 0.95, frente: -0.1, y: 0.52, fov: 38, lado: 0.2 };
const FESTA = { th: 0.75, r: 3.7, h: 1.05, frente: 0.1, y: 0.62, fov: 40, lado: 0.2 };

// Tempo de uma volta gravada a cada vinte metros, para comparar com a de agora.
function parciais(f) {
  const P = pista(), D = f.d, out = [0], q = {}, perto = (v) => v - P.L * Math.round(v / P.L); let m = 0, t0 = 0, antes = 0;
  for (let k = 0; k < D.length / 3; k++) {
    onde(P, D[k * 3] / 100, D[k * 3 + 1] / 100, k ? q.i : Math.round(LARGADA / P.ds), q, 14); const ds = k ? perto(q.s - antes) : 0, a = k ? m : perto(q.s - LARGADA); antes = q.s;
    if (k === 1) t0 = m / Math.max(1, ds); // a primeira amostra já passou um pouco da linha
    m = a + ds; while (k && out.length * 20 <= m) out.push((k - 1 + (out.length * 20 - a) / ds + t0) / f.hz);
  }
  return out;
}

export class JogoKart {
  constructor(stage, { modo = 'corrida', voltas = 3, pilotos, seed = 1, fantasma = null, marca = 0, recorde, dono, sound = null, vibra = null }) {
    Object.assign(this, { stage, modo, pilotos, seed, fantasma, marca, base: fantasma ? parciais(fantasma) : null, vibra, fase: 'vitrine', avisos: [], comando: { volante: 0, gas: 0, freio: 0, tras: false }, parado: false, t: 0, acc: 0, lento: 1, capacete: false, pronto: false });
    this.placa = { recorde, dono }; this.corrida = new Corrida({ modo, voltas, pilotos, seed }); this.som = new SomKart(sound, Math.min(3, pilotos.length - 1));
    this.pose = { ...VITRINE }; this.de = null; this.cy = this.corrida.karts[0].v.yaw; this.tranco = 0; this.trancoV = 0; this.treme = 0; this.empurra = 0; this.olhaCurva = 0; this.pos = this.corrida.karts[0].pos; this.sujo = 0;
  }

  async prepara() {
    const { stage } = this, M = this.mundo = new Mundo(stage, 'noite'); await respira(); if (this.fora) return false;
    this.cenario = new Cenario(M, this.placa); this.marcas = new Marcas(M.cena); this.fumaca = new Fumaca(M.cena); this.cone = new THREE.Vector3(); await respira();
    this.karts = []; for (const [i, p] of this.pilotos.entries()) { if (this.fora) return false; this.karts.push(new Kart3D(M.cena, { cor: p.cor, cor2: p.cor2, numero: p.numero, id: 940 + i, hero: 1, piloto: { look: p.look, height: p.height, number: p.numero, name: p.nome } })); await respira(); }
    if (this.modo === 'recorde') this.vulto = new Kart3D(M.cena, { numero: 0, fantasma: true });
    if (this.fora) return false; await this.cenario.povo.pronta; this.poe(0); this.camera(0); await M.prepara(); this.pronto = !this.fora; return this.pronto;
  }

  comeca() { if (this.fase !== 'vitrine') return; this.fase = 'corrida'; this.t = 0; this.passa(ATRAS, this.modo === 'corrida' ? 1.9 : 1.1); }
  // Do zero, no mesmo mundo: a mesma corrida ou outra tentativa.
  recomeca() {
    this.corrida = new Corrida({ modo: this.modo, voltas: this.corrida.voltas, pilotos: this.pilotos, seed: (this.seed += 1) });
    this.avisos.length = 0; this.marcas.limpa(); this.fase = 'vitrine'; this.lento = 1; this.acc = 0; this.pos = this.corrida.karts[0].pos; this.cy = this.corrida.karts[0].v.yaw; for (const k of this.karts) k.gesto.festa = 0; this.cenario.semaforo(0); this.pose = { ...VITRINE }; this.de = null; this.comeca();
  }
  pausa(p) { this.parado = p; this.som.pausa(p); }

  // ---------- um quadro ----------

  update(dt) {
    if (!this.pronto) return; this.mundo.quadro(dt * 1000); if (this.parado) dt = 0; this.t += dt; const C = this.corrida;
    if (this.fase !== 'vitrine') {
      // Bandeirada em câmera lenta: o tempo cai e volta sozinho.
      this.lento += (1 - this.lento) * Math.min(1, dt * 1.1); this.acc += Math.min(dt, 0.1) * this.lento;
      while (this.acc >= DT) { C.passo(DT, this.comando); this.acc -= DT; if (C.sinais.length) this.ouve(C.sinais); }
      const eu = C.karts[0]; if (eu.pos !== this.pos && !eu.fim && C.fase === 'valendo' && C.t > 1.5) { const outro = C.karts.find((k) => k.id && (eu.pos < this.pos ? k.pos === eu.pos + 1 : k.pos === eu.pos - 1)); this.avisos.push({ tipo: eu.pos < this.pos ? 'passou' : 'perdeu', nome: outro && outro.nome }); this.pos = eu.pos; } else if (eu.pos !== this.pos) this.pos = eu.pos;
    }
    this.poe(dt); this.camera(dt); this.luzes(dt); this.efeitos(dt); this.barulho(dt); this.cenario.update(dt, this.fase === 'corrida' && C.fase === 'grade' ? 0.75 : 0.42);
  }
  render() { if (this.pronto) this.mundo.render(); }

  // Onde está quem joga, no desenho.
  eu() { const k = this.corrida.karts[0]; return { x: k.vx, z: k.vz, yaw: k.vyaw }; }
  // Cada kart no ponto certo entre dois passos da conta.
  poe(dt) {
    const a = this.fase === 'vitrine' ? 1 : this.acc / DT, C = this.corrida, P = C.P;
    C.karts.forEach((k, i) => {
      const v = k.v, x = mix(v.px, v.x, a), z = mix(v.pz, v.z, a), yaw = v.pyaw + giro(v.yaw - v.pyaw) * a, q = this.karts[i]; k.vx = x; k.vz = z; k.vyaw = yaw;
      const s = k.s + 7 + v.u * 0.35, olha = lim(giro(Math.atan2(entre(P, P.tz, s), entre(P, P.tx, s)) - yaw), -0.7, 0.7); q.poe(x, z, yaw); q.anima(dt, v, v.u > 2 ? olha : 0, k.treme);
    });
    const G = this.vulto, f = this.fantasma, eu = C.karts[0]; if (!G) return; const t = f ? (C.t - eu.t0) * f.hz : 0, i = Math.floor(t); G.raiz.visible = !!f && this.fase === 'corrida' && eu.volta > 0 && !eu.fim && i + 1 < f.d.length / 3;
    if (G.raiz.visible) { const u = t - i, D = f.d, o = i * 3, y0 = D[o + 2] / 100; G.poe(mix(D[o], D[o + 3], u) / 100, mix(D[o + 1], D[o + 4], u) / 100, y0 + giro(D[o + 5] / 100 - y0) * u); }
  }

  // ---------- câmera ----------

  passa(para, dura) { this.de = { ...this.pose }; this.para = para; this.passT = 0; this.passD = dura; }
  camera(dt) {
    const cam = this.mundo.camera, C = this.corrida, k = C.karts[0], v = k.v, P = C.P, vel = lim(v.vel / TOPO, 0, 1.15), p = this.pose;
    if (this.fase === 'vitrine') Object.assign(p, VITRINE, { th: 1.35 + 0.62 * Math.sin(this.t * 0.13 - 0.55), h: 0.9 + 0.22 * Math.sin(this.t * 0.11), lado: this.desloca ?? VITRINE.lado });
    else if (this.de) { this.passT += dt; const u = macio(0, 1, this.passT / this.passD), alvo = this.para === FESTA ? { ...FESTA, th: FESTA.th + 0.16 * Math.sin(this.t * 0.3), lado: this.desloca ?? FESTA.lado } : this.para; for (const c in p) p[c] = mix(this.de[c], alvo[c], u); if (u >= 1 && this.para !== FESTA) this.de = null; }
    // Rumo da câmera: o do kart, puxado para onde ele escorrega e para a curva que vem, com atraso.
    const s = k.s + 6 + v.u * 0.62, curva = lim(giro(Math.atan2(entre(P, P.tz, s), entre(P, P.tx, s)) - k.vyaw), -0.75, 0.75), anda = macio(2, 8, v.u); this.olhaCurva += (curva * anda - this.olhaCurva) * (1 - Math.exp(-dt * 3.2));
    const rumo = k.vyaw + Math.atan2(v.v, Math.max(4, v.u)) * 0.4 * anda + this.olhaCurva * 0.2; this.cy += giro(rumo - this.cy) * (1 - Math.exp(-dt * mix(5, 8.5, vel)));
    this.empurra += (lim(v.ax * 0.05, -0.3, 0.24) - this.empurra) * (1 - Math.exp(-dt * 4)); // arranca: fica para trás; freia: chega perto
    // Tremor: piso, velocidade e pancada (uma mola que balança e para).
    const chao = k.chao === 'grama' ? 0.02 : k.chao === 'zebra' ? 0.012 : 0.0022; this.treme += (chao * lim(v.vel / 9, 0, 1) - this.treme) * Math.min(1, dt * 12); this.trancoV += (-this.tranco * 260 - this.trancoV * 15) * dt; this.tranco += this.trancoV * dt;
    const T = this.t * 31, ty = (Math.sin(T * 1.9) + Math.sin(T * 3.1 + 1)) * this.treme * 0.5, tx = Math.sin(T * 2.3 + 2) * this.treme * 0.5;
    if (this.capacete && !this.de && this.fase === 'corrida' && !k.fim) this.dentro(cam, k, ty, tx, vel);
    else {
      const c = this.cy, a = c + p.th, r = p.r + (p.th === Math.PI ? this.empurra + 0.34 * vel : 0), traz = this.comando?.tras && !this.de && this.fase === 'corrida' ? Math.PI : 0;
      cam.position.set(k.vx + Math.cos(a + traz) * r, p.h + ty - this.tranco * 0.12, k.vz + Math.sin(a + traz) * r); this.cone.set(k.vx + Math.cos(c + traz) * p.frente, p.y + ty * 0.4, k.vz + Math.sin(c + traz) * p.frente); cam.up.set(0, 1, 0); cam.lookAt(this.cone);
      cam.rotateZ(tx * 0.5 + this.tranco * 0.05 - (p.th === Math.PI ? lim(v.ay / 12, -1, 1) * 0.014 : 0)); this.lente(cam, p.fov + (this.fase === 'corrida' && !k.fim ? 15 * vel ** 1.6 : 0), p.lado);
    }
  }
  // Do capacete: os olhos do boneco, sem o balanço inteiro da cabeça.
  dentro(cam, k, ty, tx, vel) {
    const c = k.vyaw, e = this.karts[0].view.bodyState.headB.matrixWorld.elements, q = this.olhoY ?? e[13]; this.olhoY = q + (e[13] - q) * 0.2; const f = 0.1; cam.position.set(e[12] + Math.cos(c) * f, this.olhoY + 0.06 + ty * 0.6, e[14] + Math.sin(c) * f);
    const a = c + this.olhaCurva * 0.55; this.cone.set(cam.position.x + Math.cos(a) * 6, cam.position.y - 1.0, cam.position.z + Math.sin(a) * 6); cam.up.set(0, 1, 0); cam.lookAt(this.cone); cam.rotateZ(tx * 0.5 + this.tranco * 0.07 + lim(k.v.ay / 12, -1, 1) * 0.03); this.lente(cam, 66 + 10 * vel, 0);
  }
  // Campo de visão e o assunto fora do centro (o papel cobre um lado da tela).
  lente(cam, fov, lado) { cam.fov = fov; cam.view = lado ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: -lado, offsetY: 0, width: 1, height: 1 } : null; cam.updateProjectionMatrix(); }

  // ---------- luz ----------

  // A sombra gira conforme se passa pelas torres: a luz vem de quem está mais perto.
  luzes(dt) {
    const k = this.corrida.karts[0], x = k.vx, z = k.vz; let dx = 0, dz = 0, dy = 0; for (const [a, b] of this.cenario.torres) { const w = 1 / (90 + (a - x) ** 2 + (b - z) ** 2) ** 1.3, d = Math.hypot(a - x, b - z) + 6; dx += ((a - x) / d) * w; dz += ((b - z) / d) * w; dy += w; }
    const L = this.de3 || (this.de3 = [dx / dy, 0, dz / dy]), e = dt ? 1 - Math.exp(-dt * 3) : 1; L[0] += (dx / dy - L[0]) * e; L[2] += (dz / dy - L[2]) * e; const h = Math.hypot(L[0], L[2]);
    const forca = this.cenario.luz(x, z); this.claro = (this.claro ?? forca) + (forca - (this.claro ?? forca)) * e; this.mundo.sol.intensity = 2.0 + 1.5 * this.claro; const olho = this.fase === 'corrida' ? 9 : 2; this.mundo.ilumina(x + Math.cos(this.cy) * olho, z + Math.sin(this.cy) * olho, this.fase === 'corrida' ? 19 : 9, [L[0], 0.42 + 0.55 * (1 - h), L[2]]);
  }

  // ---------- marcas, fumaça e poeira ----------

  efeitos(dt) {
    const C = this.corrida, cam = this.mundo.camera.position; this.sujo += dt; const solta = this.sujo > 0.03; if (solta) this.sujo = 0;
    if (dt && this.fase !== 'vitrine') C.karts.forEach((k, q) => {
      const v = k.v, c = Math.cos(k.vyaw), s = Math.sin(k.vyaw), pico = v.T.pico, anda = macio(1.5, 4, v.vel), fr = macio(1.35, 2.5, Math.abs(v.af) / pico) * anda, tr = Math.max(macio(1.15, 2.3, Math.abs(v.ar) / pico) * anda, v.trava * anda, v.gira * 0.8), perto = Math.hypot(k.vx - cam.x, k.vz - cam.z) < 34, luz = perto && solta ? 0.3 + 0.7 * this.cenario.luz(k.vx, k.vz) : 1;
      RODAS.forEach(([a, b], i) => {
        const x = k.vx + c * a - s * b, z = k.vz + s * a + c * b, f = k.chao === 'grama' ? 0 : i < 2 ? fr * 0.7 : tr; this.marcas.risca(q * 4 + i, x, z, k.vyaw, f, i < 2 ? 0.1 : 0.16);
        if (!solta || !perto) return;
        if (k.chao === 'grama' && v.vel > 2.5 && Math.random() < 0.55) this.fumaca.solta(x, 0.08, z, { vx: -c * v.u * 0.25 + (Math.random() - 0.5) * 1.6, vz: -s * v.u * 0.25 + (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random() * 1.1, tam: 0.2, cresce: 1.0, dura: 0.65, cor: [0.30 * luz, 0.25 * luz, 0.17 * luz], a: 0.75 });
        else if (i > 1 && f > 0.42) this.fumaca.solta(x, 0.07, z, { vx: c * v.u * 0.18 + (Math.random() - 0.5), vz: s * v.u * 0.18 + (Math.random() - 0.5), vy: 0.35 + Math.random() * 0.5, tam: 0.3, cresce: 1.5, dura: 0.85, cor: [0.6 * luz, 0.61 * luz, 0.65 * luz], a: 0.2 + 0.5 * (f - 0.4) });
      });
    });
    this.fumaca.update(dt);
  }

  // ---------- o que aconteceu ----------

  ouve(S) {
    const C = this.corrida, k = C.karts[0], pan = (e) => (e ? lim(((e[0] - k.v.x) * -Math.sin(this.cy) + (e[1] - k.v.z) * Math.cos(this.cy)) / 3, -0.7, 0.7) : 0);
    for (const s of S.splice(0)) {
      if (s.tipo === 'contramao') this.avisos.push(s);
      else if (s.tipo === 'luz') { this.cenario.semaforo(s.k); this.som.luz(); this.avisos.push(s); this.vibra?.(60, 0.12, 0.2); }
      else if (s.tipo === 'verde') { this.cenario.semaforo(4); this.som.luz(true); this.som.festa(0.5); this.cenario.povo.celebrate(0, 1.6); this.avisos.push(s); this.vibra?.(160, 0.3, 0.5); }
      else if (s.tipo === 'barreira' || s.tipo === 'toque') {
        const meu = s.id === 0, e = s.extra, d = e ? Math.hypot(e[0] - k.v.x, e[1] - k.v.z) : 0; this.som.pancada(s.k * (meu ? 1 : 0.7 / (1 + d / 6)), pan(e), s.tipo === 'barreira');
        if (meu) { this.trancoV += (s.tipo === 'barreira' ? 5.5 : 3) * s.k; this.vibra?.(80 + 170 * s.k, 0.25 + 0.6 * s.k, 0.2 + 0.4 * s.k); }
        if (e && s.k > 0.25) for (let i = 0; i < 6; i++) this.fumaca.solta(e[0], 0.25, e[1], { vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, vy: 0.6 + Math.random(), tam: 0.12, cresce: 0.8, dura: 0.5, cor: [0.55, 0.53, 0.5], a: 0.3 });
      } else if (s.tipo === 'volta' && s.id === 0) {
        // Melhorou a marca: o vulto passa a correr esta volta.
        if (this.modo === 'recorde' && (!this.marca || s.k < this.marca)) { this.marca = s.k; this.base = k.boas; this.fantasma = JogoKart.gravacao(C.melhorVolta); s.nova = true; }
        const ultima = k.volta === C.voltas; this.avisos.push({ ...s, ultima }); if (ultima && C.modo === 'corrida') this.som.sino();
      }
      else if (s.tipo === 'chegou' && s.id === 0) {
        const bem = this.modo !== 'corrida' || k.pos <= 3; this.fase = 'fim'; this.lento = 0.22; this.avisos.push(s); this.som.festa(this.modo === 'corrida' && k.pos === 1 ? 1 : 0.55); this.cenario.povo.celebrate(0, bem ? 6 : 2.5); if (k.pos <= 3) this.cenario.povo.celebrate(1, 4); this.vibra?.(320, 0.4, 0.7);
        this.passa(FESTA, 2.6); if (bem) this.karts[0].gesto.festa = 1;
      }
    }
  }
  barulho() {
    const C = this.corrida, k = C.karts[0], v = k.v, r = [-Math.sin(this.cy), Math.cos(this.cy)], perto = C.karts.slice(1).map((o) => { const dx = o.vx - k.vx, dz = o.vz - k.vz, d = Math.hypot(dx, dz) || 1, c = Math.cos(o.vyaw), s = Math.sin(o.vyaw), foge = ((o.v.u * c - v.u * Math.cos(k.vyaw)) * dx + (o.v.u * s - v.u * Math.sin(k.vyaw)) * dz) / d; return { d, pan: (dx * r[0] + dz * r[1]) / (d + 1.5), vel: o.v.u / TOPO, gas: this.fase === 'vitrine' ? 0 : o.v.acelera ?? o.v.gas, foge }; }).sort((a, b) => a.d - b.d);
    const arq = 1 / (1 + ((k.vz + 52) / 26) ** 2) / (1 + ((k.vx - 3) / 40) ** 2); this.som.quadro({ vel: lim(v.vel / TOPO, 0, 1.1), gas: this.fase === 'vitrine' ? 0 : v.acelera ?? v.gas, derrapa: v.derrapa, chao: k.chao, zebra: v.vel, gira: v.gira }, perto, 0.15 + arq);
    if (this.vibra && this.fase === 'corrida' && !this.parado) { this.vt = (this.vt || 0) - 1 / 60; if (this.vt <= 0) { const g = k.chao === 'grama' ? [0.3, 0.12] : k.chao === 'zebra' ? [0.1, 0.42] : v.derrapa > 0.35 ? [0, 0.12 + 0.2 * v.derrapa] : null; if (g && v.vel > 3) { this.vibra(110, ...g); this.vt = 0.09; } } }
  }

  // Guarda a melhor volta de um jeito leve: cinco pontos por segundo, em centímetros.
  static gravacao(d, hz = 15) { const o = []; for (let i = 0; i < d.length; i += 9) o.push(Math.round(d[i] * 100), Math.round(d[i + 1] * 100), Math.round(d[i + 2] * 100)); return { hz: hz / 3, d: o }; }
  // Quanto ele está à frente (−) ou atrás (+) da marca, neste ponto da volta.
  diferenca() { return this.corrida.diferenca(this.base); }

  dispose() { this.fora = true; this.pronto = false; this.som.dispose(); if (!this.mundo) return; for (const k of this.karts || []) k.dispose(); if (this.vulto) this.vulto.dispose(); soltaKarts(); this.mundo.dispose(); }
}
