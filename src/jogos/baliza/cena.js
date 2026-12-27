// A prova da baliza, da chegada ao carimbo: junta a conta (prova.js) com o que se vê (rua.js,
// carro.js) e o que se ouve (som.js). É a "vista" da tela, com a mesma interface de kart/cena.js.
//
//   const J = new JogoBaliza(stage, { gente: { volante, carona, tras }, senhora, sound, vibra });
//   await J.prepara();
//   J.fase       'vitrine' → 'prova' → 'fim'
//   J.comando    { volante, gas, freio } · J.vira()   troca entre a câmera de sempre e a de cima
//   J.prova      as regras e o carro · J.avisos   o que aconteceu, para o placar (quem lê esvazia)
//   J.veu        0..1: a tela escurece enquanto o carro volta para a segunda tentativa
import * as THREE from 'three';
import { Pessoa } from '../../render/modelos/estudio.js';
import { Fumaca } from '../efeitos.js';
import { Mundo } from '../mundo.js';
import { Carro3D, soltaCarros } from './carro.js';
import { CORPO, DT, Prova } from './prova.js';
import { CADEIRA, Rua } from './rua.js';
import { SomBaliza } from './som.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), macio = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const respira = () => new Promise((r) => { setTimeout(r); });

// Linhas no chão: por onde passam os cantos do carro se o volante ficar como está. Daí em diante
// vermelhas, com uma barra no lugar da batida, se ele for encostar; verdes, dentro da vaga.
const PASSOS = 18, SEGUE = new THREE.Color(0xffd23f), BATE = new THREE.Color(0xff3b2f), CERTO = new THREE.Color(0x35d06f), LINHA = 0.035;
class Guia {
  constructor(cena) {
    const barra = (PASSOS + 1) * 4, n = barra + 4, I = [barra, barra + 1, barra + 2, barra, barra + 2, barra + 3]; for (const l of [0, 2]) for (let i = 0; i < PASSOS; i++) { const a = i * 4 + l; I.push(a, a + 4, a + 1, a + 4, a + 5, a + 1); }
    const g = this.g = new THREE.BufferGeometry(); g.setIndex(I); for (const [k, t] of [['position', 3], ['color', 4]]) { const a = new THREE.BufferAttribute(new Float32Array(n * t), t); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = this.malha = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.frustumCulled = false; m.renderOrder = 2; cena.add(m);
  }
  poe(P, forca) {
    if (!(this.malha.visible = forca > 0.01)) return;
    const { pontos, bate } = P.rumo(PASSOS), lx = P.marcha > 0 ? CORPO.frente : -CORPO.tras, boa = P.dentro() ? CERTO : SEGUE, A = this.g.attributes.position, C = this.g.attributes.color;
    const no = (k, [x, z, yaw], a, q, cor, alfa) => { const c = Math.cos(yaw), s = Math.sin(yaw); A.setXYZ(k, x + c * (lx + a) - s * q, 0.014, z + s * (lx + a) + c * q); C.setXYZW(k, cor.r, cor.g, cor.b, alfa); };
    pontos.forEach((p, i) => { const ruim = bate >= 0 && i >= bate, alfa = forca * (1 - i / PASSOS) ** 0.8 * (ruim ? 0.55 : 0.9); [-CORPO.meia - LINHA, -CORPO.meia + LINHA, CORPO.meia - LINHA, CORPO.meia + LINHA].forEach((q, k) => no(i * 4 + k, p, 0, q, ruim ? BATE : boa, alfa)); });
    const b = pontos[Math.max(0, bate)], o = (PASSOS + 1) * 4, alfa = bate >= 0 ? forca * 0.95 : 0; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, w], k) => no(o + k, b, u * LINHA * 1.3, w * (CORPO.meia + LINHA), BATE, alfa)); A.needsUpdate = C.needsUpdate = true;
  }
}

export class JogoBaliza {
  constructor(stage, { gente, senhora, sound = null, vibra = null }) {
    Object.assign(this, { stage, gente, senhora, vibra, fase: 'vitrine', avisos: [], comando: { volante: 0, gas: 0, freio: 0 }, parado: false, pronto: false, t: 0, acc: 0, fimT: 0, veu: 0, cima: false, desloca: null });
    this.prova = new Prova(); this.som = new SomBaliza(sound); this.susto = this.sustoT = this.guiaF = this.sujo = this.bate = 0; this.tranco = this.trancoV = 0; this.nome = 'vitrine'; this.pose = null; this.de = null; this.mira = new THREE.Vector3(); this.olho = new THREE.Vector3();
  }

  async prepara() {
    const M = this.mundo = new Mundo(this.stage, 'manha'); await respira(); if (this.fora) return false;
    this.rua = new Rua(M); this.fumaca = new Fumaca(M.cena, 40); this.guia = new Guia(M.cena); await respira(); if (this.fora) return false;
    this.carro = new Carro3D(M.cena, { gente: this.gente }); await respira(); if (this.fora) return false;
    const [x, z, d, y] = CADEIRA, s = this.sra = new Pessoa(M.cena, 3, { renderer: M.renderer, camera: M.camera }); s.set({ ...this.senhora, pose: 'sentado', fala: false }); s.place(x, z, Math.PI + d); s.raiz.position.y = y;
    this.poe(0); this.camera(0); await M.prepara(); this.pronto = !this.fora; return this.pronto;
  }

  comeca() { if (this.fase !== 'vitrine') return; this.fase = 'prova'; this.passa('prova', 2.1, 0.62); this.som.partida(); }
  pausa(p) { this.parado = p; this.som.pausa(p); }
  vira() { if (this.fase !== 'prova') return; this.cima = !this.cima; this.passa(this.cima ? 'cima' : 'prova', 0.75); }
  eu() { return { x: this.vx, z: this.vz, yaw: this.vyaw }; }

  // ---------- um quadro ----------

  update(dt) {
    if (!this.pronto) return; this.mundo.quadro(dt * 1000); if (this.parado) dt = 0; this.t += dt; const P = this.prova;
    if (this.fase !== 'vitrine') { this.acc += Math.min(dt, 0.1); while (this.acc >= DT) { P.passo(DT, this.comando); this.acc -= DT; if (P.sinais.length) this.ouve(P.sinais.splice(0)); } }
    if (this.fase === 'fim') this.fimT += dt;
    // Escurece no fim da espera e clareia já com o carro de volta.
    this.veu = P.fase === 'errou' && P.tentativa < 2 ? macio(2.45, 2.95, P.espera) : Math.max(0, this.veu - dt * 1.8);
    this.poe(dt); this.plateia(dt); this.camera(dt); this.barulho(dt); this.rua.update(dt); this.fumaca.update(dt);
  }
  render() { if (this.pronto) this.mundo.render(); }

  poe(dt) {
    const P = this.prova, v = P.v, a = this.fase === 'vitrine' ? 1 : this.acc / DT, passou = this.fase === 'fim' && P.ok; this.vx = mix(v.px, v.x, a); this.vz = mix(v.pz, v.z, a); this.vyaw = mix(v.pyaw, v.yaw, a);
    // Quem está no carro sente o cone chegando antes de ele encostar.
    this.sustoT -= dt; const perto = P.fase === 'prova' && P.perto < 0.16 && Math.abs(v.u) > 0.12 ? 0.55 : 0, alvo = this.sustoT > 0 ? 1 : perto; this.susto += (alvo - this.susto) * (1 - Math.exp(-dt * (alvo > this.susto ? 11 : 3.2)));
    const re = P.marcha < 0 && this.fase === 'prova', freia = this.fase === 'vitrine' || Math.abs(v.u) < 0.08 || v.ax * v.u < -0.25; this.carro.poe(this.vx, this.vz, this.vyaw);
    this.carro.anima(dt, v, { freia, re, susto: this.susto, palmas: passou ? 1 : 0, festa: passou ? macio(0.1, 0.5, this.fimT) : 0, olha: re ? 0.55 * Math.sign(v.vol || 1) : lim(v.vol * 0.5, -0.5, 0.5) });
    this.rua.cones(P.cones); const quer = P.fase === 'prova' && this.fase === 'prova' ? 1 : 0; this.guiaF += (quer - this.guiaF) * (1 - Math.exp(-dt * 6)); this.guia.poe(P, this.guiaF);
    if ((this.sujo += dt) > 0.13) { this.sujo = 0; const c = Math.cos(this.vyaw), s = Math.sin(this.vyaw); this.fumaca.solta(this.vx - c * 1.95 - s * 0.42, 0.21, this.vz - s * 1.95 + c * 0.42, { vx: -c * 0.5, vz: -s * 0.5, vy: 0.12, tam: 0.07, cresce: 0.42, dura: 0.8, cor: [0.7, 0.71, 0.74], a: 0.1 + 0.1 * Math.abs(v.gas) }); }
  }

  // A senhora da cadeira acompanha tudo com a cabeça; se ele passa, levanta e aplaude.
  plateia(dt) {
    const s = this.sra, [x, z, d, y] = CADEIRA; this.olho.set(this.vx, 1, this.vz);
    if (this.fase === 'fim' && this.prova.ok) {
      const u = macio(0.35, 1.3, this.fimT); s.place(x - Math.sin(d) * 0.42 * u, z - Math.cos(d) * 0.42 * u, Math.PI + d); s.raiz.position.y = y; this.bate -= dt;
      if (this.bate <= 0) { const de = s.para === 'aplaude1' ? 'aplaude2' : 'aplaude1', ja = s.para.startsWith('aplaude'); s.base = de; s.vai(de, 9, ja ? 0.17 : 0.8); this.bate = ja ? 0.2 : 0.8; }
    } else s.pose(this.sustoT > 0 || this.prova.fase === 'errou' ? 'atento' : 'sentado');
    s.update(dt, this.olho);
  }

  // ---------- câmera ----------

  // Em volta de (x, y, z): az é o ângulo (0 à frente do carro, −π/2 à esquerda), el a elevação e d a
  // distância; lado, quanto o assunto sai do centro, em fração da tela.
  vista(nome) {
    const { vx: x, vz: z, vyaw: yaw, t } = this, folha = this.desloca ?? 0.2;
    if (nome === 'vitrine') return { x, y: 0.7, z, az: yaw - 0.68 + 0.24 * Math.sin(t * 0.17), el: 0.17 + 0.035 * Math.sin(t * 0.12), d: 7, fov: 36, lado: folha };
    if (nome === 'cima') return { x: mix(x, 0, 0.5), y: 0, z: 0.75, az: -Math.PI, el: 1.44, d: 17.5, fov: 42, lado: 0 };
    if (nome === 'fim') { const u = macio(1.9, 5.2, this.fimT); return { x, y: 0.72, z, az: mix(-2.42, -0.8 + 0.12 * Math.sin(t * 0.21), u), el: mix(0.25, 0.19, u), d: mix(8.4, 7.2, u), fov: mix(41, 36, u), lado: folha * macio(1.4, 2.6, this.fimT) }; }
    const perto = macio(9, 2, Math.abs(x)); return { x: mix(x, -0.3, x > 0 ? 0.6 : 0.42), y: 0.3, z: mix(z, 1.7, 0.5), az: -2.6, el: mix(0.42, 0.62, perto), d: mix(13, 11.2, perto), fov: 42, lado: 0 };
  }
  // salto: quanto a câmera sobe no meio do caminho (para não atravessar as casas da esquerda).
  passa(nome, dura, salto = 0) { this.nome = nome; this.de = { ...this.pose }; this.passT = 0; this.passD = dura; this.salto = salto; }
  camera(dt) {
    const cam = this.mundo.camera, alvo = this.vista(this.nome); let p = alvo;
    if (this.de) { this.passT += dt; const u = macio(0, 1, this.passT / this.passD); p = {}; for (const k in alvo) p[k] = mix(this.de[k], alvo[k], u); p.el += this.salto * Math.sin(u * Math.PI); if (u >= 1) this.de = null; }
    this.pose = p; this.trancoV += (-this.tranco * 260 - this.trancoV * 15) * dt; this.tranco += this.trancoV * dt;
    const h = Math.cos(p.el) * p.d; cam.position.set(p.x + Math.cos(p.az) * h, p.y + Math.sin(p.el) * p.d - this.tranco * 0.1, p.z + Math.sin(p.az) * h); cam.up.set(0, 1, 0); cam.lookAt(this.mira.set(p.x, p.y, p.z)); cam.rotateZ(this.tranco * 0.03);
    cam.fov = p.fov; cam.view = p.lado ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: -p.lado, offsetY: 0, width: 1, height: 1 } : null; cam.updateProjectionMatrix(); this.mundo.ilumina(p.x + 1.5, 0.4, 15);
  }

  // ---------- o que aconteceu ----------

  ouve(S) {
    const v = this.prova.v, pan = (e) => (e ? lim((-(e[0] - v.x) * Math.sin(-2.6 + Math.PI) + (e[1] - v.z) * Math.cos(-2.6 + Math.PI)) / 4, -0.6, 0.6) : 0);
    for (const s of S) {
      const e = s.extra, f = lim(s.k / 1.5, 0.15, 1);
      if (s.tipo === 'marcha') { this.som.marcha(); this.vibra?.(50, 0.18, 0.1); }
      else if (s.tipo === 'toque') { this.sustoT = 1.1; if (e) { this.som.cone(f, pan(e)); this.vibra?.(110, 0.3 + 0.3 * f, 0.4); this.trancoV += 1.2; } this.avisos.push({ tipo: 'toque', n: this.prova.toques, meio: !e }); }
      else if (s.tipo === 'caiu') { this.sustoT = 1.6; this.som.cone(1, pan(e)); this.som.tomba(pan(e)); this.vibra?.(180, 0.6, 0.5); this.trancoV += 2; }
      else if (s.tipo === 'meiofio') { this.som.meiofio(f, pan(e)); this.vibra?.(160, 0.55, 0.2); this.trancoV += 1.6; }
      else if (s.tipo === 'cavalete') { this.sustoT = 1; this.som.cavalete(f); this.vibra?.(140, 0.6, 0.4); this.trancoV += 3; }
      else if (s.tipo === 'passou' || s.tipo === 'reprovou') {
        this.fase = 'fim'; this.fimT = 0; this.cima = false; this.passa('fim', 1.5); this.avisos.push({ tipo: s.tipo });
        if (s.tipo === 'passou') { this.som.festa(0.42); this.som.buzina(0.55); this.vibra?.(300, 0.4, 0.6); }
      } else this.avisos.push({ tipo: s.tipo, n: s.k, motivo: e }); // manobra, errou, denovo
    }
  }
  barulho(dt) { const v = this.prova.v; this.som.quadro(dt, { vel: Math.abs(v.u) / 4, gas: this.fase === 'prova' ? Math.max(this.comando.gas, this.comando.freio) : 0, re: this.prova.marcha < 0 && v.u < -0.05, raspa: this.prova.raspa || 0, vira: Math.abs(v.vol - (this.volA ?? v.vol)) / Math.max(dt, 1e-3) }); this.volA = v.vol; }

  dispose() { this.fora = true; this.pronto = false; this.som.dispose(); if (!this.mundo) return; if (this.sra) this.sra.dispose(); if (this.carro) this.carro.dispose(); soltaCarros(); this.mundo.dispose(); }
}
