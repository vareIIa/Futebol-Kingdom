// Uma altinha na laje, da primeira bola à última: junta a conta (roda.js) com o que se vê (laje.js e
// três bonecos) e o que se ouve (som.js). É a "vista" da tela, com a mesma interface de kart/cena.js.
//
//   const J = new JogoAltinha(stage, { gente: [eu, binho, colega], melhor, dono, donos, camisa, seed, sound, vibra });
//       dono: de quem é o recorde pintado no muro · donos: quem assina o próximo (sem ele, o mesmo)
//   await J.prepara();
//   J.fase         'vitrine' (a roda toca sozinha) → 'jogo' → 'fim'
//   J.comando      { mira }: 1 para o do fundo, -1 para o da frente · J.aperta('pe' | 'coxa' | 'peito' | 'testa')
//   J.aneis()      os próximos toques de quem joga na tela: [{ c, x, y, r, falta }] (r: o raio da bola), em pixels e segundos
//   J.naTela(q)    onde está a cabeça de alguém, em pixels · J.roda, J.avisos   a conta e o que aconteceu
//
// A dois (dupla: { elo, eu, gente, semente }), gente é [pessoa 0, pessoa 1, binho] e J.lado é qual delas está
// nesta tela. J.oficial é a roda igual nas duas máquinas, andada por J.D (jogos/dupla.js) com os comandos
// dos dois, que chegam uns passos depois do aperto. J.roda, a da tela, é uma cópia dela adiantada nos meus
// apertos: o som e a marca saem na hora, e as duas dão no mesmo porque o toque vale pela hora do aperto.
import * as THREE from 'three';
import { BALL } from '../../config.js';
import { BallView } from '../../render/actors.js';
import { sample } from '../../render/anim/timeline.js';
import { Boneco } from '../boneco.js';
import { Dupla } from '../dupla.js';
import { Mundo } from '../mundo.js';
import { Laje } from './laje.js';
import { CASA, PARTES, Roda } from './roda.js';
import { SomAltinha } from './som.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), macio = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, volta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const respira = () => new Promise((r) => { setTimeout(r); });

// Quanto do gesto está feito em volta do toque (s): 1 nele, um pouco mais logo depois.
const PERNA = [[-0.3, 0], [-0.17, 0.22], [0, 1], [0.05, 1.08], [0.17, 0.5], [0.31, 0]];
const GESTO = { pe: PERNA, coxa: PERNA, peito: [[-0.42, 0], [-0.16, 0.5], [0, 1], [0.13, 0.86], [0.36, 0]], testa: [[-0.38, 0], [-0.14, 0.5], [0, 1], [0.06, 1.1], [0.2, 0.45], [0.36, 0]] };
const ESPERA = 0.72; // até onde o corpo de quem joga vai sozinho: o resto é o aperto
const FURA = [[0, ESPERA], [0.3, 0]], CANELA = [[0, ESPERA], [0.06, 1.12], [0.2, 0.55], [0.38, 0]];
const CAMPO = { pe: 'passPressed', coxa: 'lobPressed', peito: 'shootPressed', testa: 'throughPressed' }, PASSO = 1 / 60;
const ACERTA = 0.35; // s de diferença entre a roda da tela e a oficial até copiar esta de novo
const BEIRA = [[-0.75, -2.35], [0.62, -2.5], [2.05, -2.3]]; // de onde os três olham a última bola descer
const VISTAS = {
  jogo: { x: 0, y: 1.42, z: 0, az: Math.PI / 2, el: 0.05, d: 6.25, fov: 36, lado: 0 },
  fim: { x: 0.35, y: 0.95, z: -2.2, az: 1.72, el: 0.2, d: 6.1, fov: 38, lado: 0 },
};

export class JogoAltinha {
  constructor(stage, { gente, melhor = 0, dono = '', donos = dono, camisa, seed = 1, dupla = null, sound = null, vibra = null }) {
    Object.assign(this, { stage, gente, melhor, dono, donos, camisa, seed, sound, vibra, fase: 'vitrine', avisos: [], comando: { mira: 0 }, parado: false, pronto: false, t: 0, fimT: 0, feito: 0, desloca: null, engano: null, festa: 0, olha: { x: 0, y: 0 }, lado: dupla ? dupla.eu : 0, hs: [1, 1, 1], mudo: false, apertos: [], faltam: 0, longe: 0, dele: 0, salta: false, desvio: { x: 0, y: 0, z: 0 } });
    this.corpos = CASA.map(([x, z, yaw]) => ({ x, z, yaw, vx: 0, vz: 0, vy: 0, chama: 0, ai: 0, sorri: 0.25, anda: false, repara: 0.3 })); this.nome = 'vitrine'; this.pose = null; this.de = null; this.b = {}; this.mira = new THREE.Vector3(); this.giro = new THREE.Vector3(0, 0, -5); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.depois = []; this.oficial = null; this.D = dupla && new Dupla(dupla, this, { conta: false });
  }

  async prepara() {
    const M = this.mundo = new Mundo(this.stage, 'laje'); await respira(); if (this.fora) return false;
    this.laje = new Laje(M, { recorde: this.melhor || 'A BATER', dono: this.melhor ? this.dono : '', camisa: this.camisa }); await respira(); if (this.fora) return false;
    this.bonecos = []; for (const [i, q] of this.gente.entries()) { this.bonecos.push(new Boneco(M.cena, q, { id: 960 + i, pose: 'altinha', hero: i === this.lado ? 2 : 1 })); await respira(); if (this.fora) return false; }
    this.hs = this.bonecos.map((b) => b.view.bodyState.look.hs); this.roda = new Roda({ hs: this.hs, seed: this.seed }); this.som = new SomAltinha(this.sound, this.roda, this.lado); this.bola = new BallView(M.cena, { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0 }).mesh; this.laje.acende(44); this.laje.vizinhos(0);
    await this.laje.pronta; M.ilumina(0, -0.4, 6.6); this.poe(0); this.camera(0); await M.prepara(); this.pronto = !this.fora; return this.pronto;
  }

  comeca() { if (this.fase !== 'vitrine') return; this.fase = 'jogo'; if (this.D) this.D.comeca(); else this.roda.comeca(); this.passa('jogo', 1.5); this.luzes(); }
  recomeca() { this.feito = Math.max(this.feito, this.roda.melhor); this.roda.recomeca(); this.outra(); }
  outra() { this.fase = 'jogo'; this.fimT = 0; this.avisos.length = 0; this.depois.length = 0; this.corpos.forEach((k) => { k.ai = 0; }); this.passa('jogo', 1.1); this.laje.vizinhos(this.publico = 0); this.luzes(); }
  pausa(p) { this.parado = p; if (this.som) this.som.pausa(p); }
  aperta(parte) {
    if (this.fase !== 'jogo') return; const { D } = this; if (!D) { this.roda.aperta(parte); return; }
    if (!D.P || D.parou || D.conta || D.ate) return; const { n, f } = D.hora, q = Math.round(f * 127) / 127; this.apertos.push({ parte, n, f: q }); this.faltam++; this.roda.aperta(parte, this.lado, this.oficial.t + q * PASSO);
  }
  eu() { return this.corpos[this.lado]; }
  luzes() { const R = this.roda, n = this.fase === 'vitrine' ? 44 : 14 + 0.62 * (R.vale ? R.n : 0) + 7 * R.base; this.laje.acende(n); }

  // ---------- a dois: o que o condutor pede (jogos/dupla.js) ----------

  regra() { return { hs: this.hs, seed: this.seed }; }
  adota(r, rodada) {
    const bom = (v, a, b, falta) => (Number.isFinite(v) ? lim(v, a, b) : falta), R = this.oficial = new Roda({ hs: [0, 1, 2].map((i) => bom(r.hs?.[i], 0.6, 1.4, 1)), seed: Math.round(bom(r.seed, 0, 4294967295, 1)) + rodada, gente: [0, 1] });
    for (const p of R.pessoas) p.visto = 0; R.comeca(); R.sinais.length = 0; this.apertos.length = 0; this.faltam = 0; this.dele = 0; this.copia(true);
  }
  // nova: é outra roda, com outro relógio; senão, a de agora, com o que já soou.
  copia(nova = false) {
    const soou = nova ? [] : this.roda.fila.filter((c) => c.som).map((c) => c.b), V = this.roda = this.oficial.copia(); for (const c of V.fila) if (soou.includes(c.b)) c.som = true;
    this.longe = 0; this.salta = true; if (nova) this.tB = V.t; if (this.som) { this.som.R = V; this.som.passo = null; }
  }
  // O comando leva a hora do aperto na tela (o passo, contado de 128 em 128, e a fração dele); sem aperto, a
  // hora em que o controle foi lido, que diz até onde já se sabe que a pessoa não apertou.
  le(n) { const a = this.apertos.shift(), o = { moveX: this.comando.mira, aimX: ((a ? a.n : n) & 127) / 127, aimZ: a ? a.f : 0 }; if (a) o[CAMPO[a.parte]] = true; return o; }
  anda(cmds, s, dt) {
    const R = this.oficial, V = this.mudo ? null : this.roda, agora = this.D.P.t - 1;
    cmds.forEach((c, i) => {
      if (c.aimX === undefined) return; const t = R.t - (((agora - Math.round(c.aimX * 127)) & 127) - c.aimZ) * dt, dele = i !== this.lado;
      for (const Q of V && dele ? [R, V] : [R]) { const p = Q.pessoa(i); if (!p) continue; p.mira = Math.round(c.moveX); for (const k in CAMPO) if (c[CAMPO[k]]) Q.aperta(k, i, t); p.visto = Math.max(p.visto, t); }
      if (!dele && this.faltam) for (const k in CAMPO) if (c[CAMPO[k]]) this.faltam--;
    });
    R.passo(dt); R.sinais.length = 0;
  }
  numeros() { return this.oficial.numeros(); }
  get acabou() { return this.oficial.fase === 'fim'; }
  larga(i) { this.dele = this.toques(i); this.oficial.larga(i); if (this.roda !== this.oficial) this.roda.larga(i); }
  refeita() { this.fase = 'jogo'; this.copia(true); this.luzes(); }
  // Quantos toques a pessoa i deu nesta rodada, mesmo que já tenha ido embora.
  toques(i) { const p = (this.oficial || this.roda).pessoa(i); return p ? p.toques : this.dele; }
  // A roda da tela vai até a hora do quadro. Se destoar da oficial por mais tempo do que um comando demora
  // (ele mudou a mira depois do aperto), recomeça dela.
  adianta(dt) {
    const R = this.oficial, t = R.t + this.D.resto * PASSO, p = this.roda.pessoa(this.lado); if (p) { p.visto = this.roda.t; p.mira = this.comando.mira; } const V = this.roda, d = t - V.t; if (d > 0) V.passo(d);
    const igual = V.s === R.s && V.n === R.n && V.fase === R.fase && V.series.length === R.series.length; this.longe = igual || this.faltam ? 0 : this.longe + dt; if (this.longe > ACERTA) { this.copia(); this.roda.passo(Math.max(0, t - R.t)); } return d > 0;
  }

  // ---------- um quadro ----------

  update(dt) {
    if (!this.pronto) return; this.mundo.quadro(dt * 1000); if (this.D) this.D.quadro(dt); if (this.parado) dt = 0; dt = Math.min(dt, 0.1); this.t += dt; let anda = true;
    if (this.oficial) anda = this.adianta(dt); else { this.roda.pessoas[0].mira = this.comando.mira; this.roda.passo(dt); } const R = this.roda; if (R.sinais.length) this.ouve(R.sinais.splice(0)); while (this.depois.length && this.depois[0].t <= R.t) this.ouve([{ ...this.depois.shift(), t: 0 }]);
    if (this.fase === 'fim') this.fimT += dt; this.poe(dt); this.camera(dt); this.festa = Math.max(0, this.festa - dt * 0.35);
    this.laje.update(dt, { batida: R.batida(R.t), forca: R.fase === 'roda' ? 0.42 + 0.11 * (R.auto ? 1 : R.nivel) : 0.1 }); if (anda) this.som.quadro();
  }
  render() { if (this.pronto) this.mundo.render(); }

  poe(dt) {
    const R = this.roda, t = R.t, foi = R.fase === 'fim' || !!R.foi, errou = R.fase === 'caiu' || foi ? R.series[R.series.length - 1] : null;
    // O toque do outro chega depois da hora dele: em vez de pular, a bola desliza até onde devia estar.
    const B = this.b, D = this.desvio; if (this.salta && B.x !== undefined) { const { x, y, z } = B; R.onde(this.tB, B); D.x = x - B.x; D.y = y - B.y; D.z = z - B.z; } this.salta = false; this.tB = t; R.onde(t, B);
    if (this.oficial) { const k = Math.exp(-dt * 13); for (const e of ['x', 'y', 'z']) { D[e] *= k; B[e] += D[e]; } }
    this.corpos.forEach((k, q) => {
      // O corpo vai para onde a bola dele vai cair, sem pressa de correr; a última, todos vão ver da mureta.
      const c = R.fila.find((n) => n.q === q), [hx, hz, hy] = CASA[q], para = Math.atan2(B.z - k.z, B.x - k.x), [ax, az, ay] = foi ? [...BEIRA[q], -Math.PI / 2 + 0.25 * (1 - q)] : c ? [c.px, c.pz, c.yaw] : [hx, hz, hy + 0.35 * lim(volta(para - hy), -1, 1)], w = 6.5, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, b = this.bonecos[q], longe = foi || Math.hypot(ax - k.x, az - k.z) > 0.8;
      // Longe assim (até a mureta e de volta) ele caminha de verdade; cada um repara na sua hora.
      if (longe && dt && !k.anda && Math.hypot(ax - k.x, az - k.z) > 0.3 && (k.repara -= dt) <= 0) k.anda = true;
      if (k.anda) { const p = b.p, bola = { x: B.x, y: B.y, z: B.z, px: B.x, py: B.y, pz: B.z, vx: 0, vy: 0, vz: 0, spinY: 0 }; const parou = b.vai(ax, az, ay, dt, { v: foi ? 2 : 1.7, bola }); Object.assign(k, { x: p.x, z: p.z, yaw: p.facing, vx: 0, vz: 0, vy: 0, repara: 0.25 + 0.16 * q }); if (!parou) return; k.anda = false; b.fica('altinha'); }
      else if (!longe) for (let i = 0; i < n; i++) { k.vx += (w * w * (ax - k.x) - 2 * w * k.vx) * h; k.vz += (w * w * (az - k.z) - 2 * w * k.vz) * h; k.vy += (30 * volta(ay - k.yaw) - 11 * k.vy) * h; k.x += k.vx * h; k.z += k.vz * h; k.yaw += k.vy * h; }
      const chama = R.chama && R.chama.q === q && t >= R.chama.t ? 1 : 0, ai = foi && t > R.foi - 2.6 ? 1 : 0; k.chama += (chama - k.chama) * Math.min(1, dt * 9); k.ai += (ai - k.ai) * Math.min(1, dt * 5); k.sorri += ((R.fase === 'caiu' ? (errou.q === q ? 0.1 : 0.9) : 0.35 + 0.1 * R.nivel + this.festa) - k.sorri) * Math.min(1, dt * 4);
      const co = Math.cos(k.yaw), si = Math.sin(k.yaw), dx = B.x - k.x, dz = B.z - k.z; b.poe(k.x, k.z, k.yaw); b.p.menuAlta = { bola: { x: co * dx + si * dz, y: B.y, z: -si * dx + co * dz }, batida: R.batida(t), apoio: c && PARTES[c.parte].s ? (c.i ? -1 : 1) * macio(-0.55, -0.25, t - c.t) : 0, toques: this.gestos(q, k, B, c), chama: k.chama, braco: q === 1 ? 0 : 1, ai: k.ai, sorri: lim(k.sorri, 0, 1) }; b.anda(dt);
    });
    this.bola.position.set(B.x, B.y, B.z); if (R.livre) { const v = this.v.set(B.x, 0, B.z).sub(this.ant || this.v).divideScalar(Math.max(dt, 1e-3)); if (R.livre.T[R.livre.i].rola || R.livre.i) this.giro.set(v.z / BALL.radius, 0, -v.x / BALL.radius); } this.ant = (this.ant || new THREE.Vector3()).set(B.x, 0, B.z);
    const g = this.giro.length(); if (g > 1e-3 && dt) this.bola.quaternion.premultiply(this.q.setFromAxisAngle(this.v.copy(this.giro).divideScalar(g), g * dt));
  }
  // O que o corpo q faz agora: o toque que acabou de sair e o que vem chegando.
  gestos(q, k, B, c) {
    const R = this.roda, t = R.t, L = [], co = Math.cos(k.yaw), si = Math.sin(k.yaw), a = R.ult[q], ruim = R.fase === 'roda' ? null : R.series[R.series.length - 1], em = (p) => { const x = p.x - k.x, z = p.z - k.z; return { f: co * x + si * z, s: -si * x + co * z, y: p.y }; };
    if (a && a.tc !== null && t - a.tc < 0.4) { const d = t - a.tc, furou = !a.auto && a.p === null || (ruim && ruim.q === q); L.push({ parte: a.parte, i: a.i, e: sample(furou ? (R.foi ? CANELA : FURA) : GESTO[a.parte], Math.max(0, d)), ...em(a), chao: !!a.levanta, sai: a.levanta ? macio(0, 0.12, d) * (1 - macio(0.16, 0.36, d)) : 0 }); }
    if (c && c.t - t < 0.5) {
      const d = t - c.t; let e = sample(GESTO[c.parte], Math.min(0, d));
      if (!c.auto) { e = Math.min(e, ESPERA); if (c.p !== null) e = mix(Math.min(ESPERA, sample(GESTO[c.parte], Math.min(0, c.p - c.t))), 1, lim((t - c.p) / Math.max(0.02, Math.min(c.tc - c.p, 0.1)), 0, 1)); }
      L.push({ parte: c.parte, i: c.i, e, ...em(d > 0 ? B : c), chao: !!c.levanta });
    }
    // Botão errado: o corpo começa o gesto errado.
    const x = this.engano; if (x && x.q === q) { const d = t - x.t; if (d > 0.26) this.engano = null; else { const P = PARTES[x.parte]; L.push({ parte: x.parte, i: x.i, e: 0.6 * Math.sin((Math.PI * d) / 0.26), f: P.f, s: (x.i ? 1 : -1) * P.s, y: P.y > 1.03 ? 1.03 + (P.y - 1.03) * R.hs[q] : P.y }); } }
    return L;
  }

  // ---------- câmera ----------

  // Em volta de (x, y, z): az 90° olha para a mureta. Na vitrine ela passeia; no jogo, só acompanha a bola.
  vista(nome) {
    const t = this.t, folha = this.desloca ?? 0.2, o = this.olha;
    if (nome === 'vitrine') return { x: 0, y: 1.3, z: 0, az: Math.PI / 2 + 0.3 * Math.sin(t * 0.13), el: 0.09 + 0.05 * Math.sin(t * 0.1 + 1), d: 6.9, fov: 36, lado: folha };
    const v = { ...VISTAS[nome] }; if (nome === 'jogo') { v.x += o.x; v.y += o.y; v.d -= 0.3 * macio(0, 3, this.roda.nivel); } else { v.lado = folha * macio(0.4, 1.6, this.fimT); v.az += 0.05 * Math.sin(t * 0.2); } return v;
  }
  passa(nome, dura) { this.nome = nome; this.de = { ...this.pose }; this.passT = 0; this.passD = dura; }
  camera(dt) {
    const cam = this.mundo.camera, B = this.b, o = this.olha, k = Math.min(1, dt * 2.2); o.x += (0.12 * lim(B.x, -2, 2) - o.x) * k; o.y += (0.1 * lim(B.y - 1.2, -0.6, 1.8) - o.y) * k;
    const alvo = this.vista(this.nome); let p = alvo; if (this.de) { this.passT += dt; const u = macio(0, 1, this.passT / this.passD); p = {}; for (const n in alvo) p[n] = mix(this.de[n], alvo[n], u); if (u >= 1) this.de = null; }
    // Tela estreita: abre o campo até caber a roda.
    const larg = innerWidth / innerHeight, fov = Math.max(p.fov, 2 * Math.atan((2.7 / p.d) / larg) * 57.3); this.pose = p; const h = Math.cos(p.el) * p.d; cam.position.set(p.x + Math.cos(p.az) * h, p.y + Math.sin(p.el) * p.d, p.z + Math.sin(p.az) * h); cam.up.set(0, 1, 0); cam.lookAt(this.mira.set(p.x, p.y, p.z)); cam.fov = fov;
    cam.view = p.lado ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: -p.lado, offsetY: 0, width: 1, height: 1 } : null; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  ponto(x, y, z) { const v = this.v.set(x, y, z).project(this.mundo.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }
  aneis() { const R = this.roda, cam = this.mundo.camera, f = (BALL.radius * innerHeight) / 2 / Math.tan((cam.fov * Math.PI) / 360); return this.fase !== 'jogo' || R.fase === 'fim' ? [] : R.fila.filter((c) => c.q === this.lado && !c.auto && c.p === null).map((c) => ({ c, falta: R.hora(c) - R.t, r: f / cam.position.distanceTo(this.v.set(c.x, c.y, c.z)), ...this.ponto(c.x, c.y, c.z) })); }
  naTela(q) { const k = this.corpos[q]; return this.ponto(k.x, 2.02, k.z); }
  outro() { return this.D ? { d: 5, ...this.naTela(1 - this.lado) } : null; }

  // ---------- o que aconteceu ----------

  ouve(S) {
    const R = this.roda, pan = (x) => lim(x / 3.2, -0.6, 0.6);
    for (const s of S) {
      if (s.t > R.t) { this.depois.push(s); this.depois.sort((a, b) => a.t - b.t); continue; } // ainda vai acontecer
      if (s.tipo === 'toque') {
        const meu = s.q === this.lado && !s.auto, dele = !!this.oficial && s.q === 1 - this.lado && !s.auto; if (dele) this.salta = true; const d = (Math.random() - 0.5) * 4; this.giro.set(d, d * 0.6, (s.parte === 'pe' ? 7 : s.parte === 'testa' ? -5 : 2.5) * (s.q ? -1 : 1)); if (meu) { this.som.toque(s.parte, s.nota, pan(s.x)); this.vibra?.(s.nota > 1 ? 70 : 45, s.nota > 1 ? 0.35 : 0.2, 0.15); if (s.nota > 1) this.festa = Math.min(0.4, this.festa + 0.12); }
        if (s.vale) { this.luzes(); const k = [12, 28, 55].filter((n) => s.n >= n).length; if (k > (this.publico || 0)) { this.publico = k; this.laje.vizinhos(k); this.som.festa(0.14 + 0.09 * k); this.avisos.push({ tipo: 'publico', k }); } }
        if (meu || s.vale) this.avisos.push({ ...s, meu, dele });
      } else if (s.tipo === 'nada') { this.engano = { q: s.q, parte: s.parte, i: s.i, t: R.t }; if (s.q === this.lado) { this.som.erra(); this.vibra?.(60, 0.1, 0.35); this.avisos.push(s); } }
      else if (s.tipo === 'nivel') { this.som.vira(s.k); this.avisos.push(s); }
      else if (s.tipo === 'atendeu') { this.som.brinde(); this.avisos.push(s); }
      else if (s.tipo === 'caiu') { if (this.oficial && s.q !== this.lado) this.salta = true; this.som.cai(s.ultima); this.vibra?.(260, 0.5, 0.6); this.festa = 0; this.luzes(); this.giro.multiplyScalar(0.4); if (s.ultima) this.giro.set(-9, 2, 3); this.avisos.push(s); }
      else if (s.tipo === 'quica') this.som.quica(s.f, pan(this.b.x || 0));
      else if (s.tipo === 'rua') { this.som.rua(); this.avisos.push(s); }
      else if (s.tipo === 'devolve') { this.som.quica(0.5, 0); this.avisos.push(s); }
      else if (s.tipo === 'fim') { this.fase = 'fim'; this.fimT = 0; this.passa('fim', 1.8); this.laje.vizinhos(this.publico = 0 /* acabou, cada um entra */); this.feito = Math.max(this.feito, R.melhor); if (this.feito > this.melhor) this.laje.escreve(this.melhor = this.feito, this.donos); }
    }
  }

  dispose() { this.fora = true; this.pronto = false; if (this.som) this.som.dispose(); if (this.D) this.D.fecha(); if (!this.mundo) return; for (const b of this.bonecos || []) b.dispose(); this.mundo.dispose(); }
}
