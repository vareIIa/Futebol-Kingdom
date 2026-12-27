// Beira do campo: bancos com reservas, técnicos que acompanham o jogo e câmeras de TV com operador.
// Tudo vem dos modelos prontos (render/modelos). Quem fica parado vira uma malha só; os dois
// técnicos têm esqueleto e reagem: orientam, aplaudem, comemoram, põem a mão na cabeça.
import * as THREE from 'three';
import { HL, HW, rng, tagEnv } from './common.js';
import { modelo } from '../modelos/index.js';
import { materialLonge, materialModelo } from '../modelos/material.js';
import { assa, completa, mistura, posa, POSES } from '../modelos/pose.js';

const Z_BANCO = -HW - 5.95, X_BANCO = 10.5, X_TEC = 6.6, Z_TEC = -HW - 2.75, PERTO = 34;
const ASSENTOS = [-1.41, -0.8, -0.26, 0.26, 0.8, 1.41];
// Câmeras: [x, z, para onde olha]. As de trás do gol ficam atrás das placas.
const CAMERAS = [[-33, -HW - 5.7, 0, 0], [33, -HW - 5.7, 0, 0], ...[-1, 1].flatMap((s) => [[s * (HL + 7.1), -12.5, s * 38, 4], [s * (HL + 7.1), 12.5, s * 38, -4]])];

// Tabela de materiais de quem fica parado: três peles, três cabelos e a roupa de cada grupo.
const T = { peleA: 0, peleB: 1, peleC: 2, preto: 3, castanho: 4, claro: 5, blusa0: 6, calca0: 7, colete0: 8, blusa1: 9, calca1: 10, colete1: 11, tenis: 12, sola: 13, equipe: 14, jeans: 15 };
const TABELA = [
  { nome: 'peleA', tipo: 'pele', cor: 0xe0ac86, pintado: 1 }, { nome: 'peleB', tipo: 'pele', cor: 0xa8704a, pintado: 1 }, { nome: 'peleC', tipo: 'pele', cor: 0x5f3b26, pintado: 1 },
  { nome: 'preto', tipo: 'cabelo', cor: 0x16110e, cor2: 0x3a2c22 }, { nome: 'castanho', tipo: 'cabelo', cor: 0x3b2a1d, cor2: 0x6b4a30 }, { nome: 'claro', tipo: 'cabelo', cor: 0x8a6538, cor2: 0xc79f63 },
  { nome: 'blusa0', tipo: 'malha' }, { nome: 'calca0', tipo: 'malha' }, { nome: 'colete0', tipo: 'malha' }, { nome: 'blusa1', tipo: 'malha' }, { nome: 'calca1', tipo: 'malha' }, { nome: 'colete1', tipo: 'malha' },
  { nome: 'tenis', tipo: 'couro', cor: 0xe8e8e4 }, { nome: 'sola', tipo: 'borracha', cor: 0xd6d5cf }, { nome: 'equipe', tipo: 'malha', cor: 0xc6d63c }, { nome: 'jeans', tipo: 'jeans', cor: 0x2b3850, cor2: 0x71859f },
];

const calmo = ['bracosCruzados', 'cintura', 'parado'], C = Object.fromEntries(['bracosCruzados', 'cintura', 'parado', 'instrui', 'chama', 'aplaude1', 'aplaude2', 'festa1', 'festa2', 'punho', 'lamenta'].map((k) => [k, completa(POSES[k])]));
const gira = (p, k, i, v) => { p[k][i] += v; };

class Tecnico {
  constructor(m, mat, x, time) {
    this.b = tagEnv(m.boneco(1, mat)); this.b.position.set(x, 0, Z_TEC); this.b.castShadow = true; this.b.receiveShadow = true; this.x = x; this.time = time; this.R = rng(91 + time);
    this.de = mistura(C.bracosCruzados, C.bracosCruzados, 0); this.para = 'bracosCruzados'; this.t = 0; this.fica = 3 + time * 2; this.muda = 1; this.dura = 0.6; this.rumo = 0; this.humor = ''; this.humorT = 0; this.relogio = time * 7.3; this.p = mistura(C.bracosCruzados, C.bracosCruzados, 0);
  }
  vai(nome, fica, dura = 0.6) { this.de = mistura(this.p, this.p, 0); this.para = nome; this.muda = 0; this.dura = dura; this.fica = fica; }
  sente(humor, seg) { this.humor = humor; this.humorT = seg; this.fica = 0; }
  update(dt, bola, excite) {
    this.relogio += dt; this.humorT -= dt; if (this.humorT <= 0) this.humor = ''; this.fica -= dt; const r = this.R();
    if (this.fica <= 0 && this.muda >= 1) {
      if (this.humor === 'festa') this.vai(this.para === 'festa1' ? 'festa2' : r < 0.25 ? 'punho' : 'festa1', 0.12, 0.28);
      else if (this.humor === 'lamenta') this.vai('lamenta', 2.5, 0.45);
      else if (this.humor === 'aplaude') this.vai(this.para === 'aplaude1' ? 'aplaude2' : 'aplaude1', 0, 0.13);
      else if (r < 0.18 + 0.5 * excite) this.vai(this.R() < 0.6 ? 'instrui' : 'chama', 1.4 + this.R() * 1.6, 0.45);
      else this.vai(calmo[Math.floor(this.R() * calmo.length)], 4 + this.R() * 6, 0.8);
    }
    this.muda = Math.min(1, this.muda + dt / this.dura); const k = this.muda * this.muda * (3 - 2 * this.muda), p = mistura(this.de, C[this.para], k, this.p), t = this.relogio;
    // Corpo acompanha a bola aos poucos; a cabeça vai na frente.
    const alvo = Math.max(-1.15, Math.min(1.15, Math.atan2(bola.x - this.x, bola.z - Z_TEC))), falta = alvo - this.rumo; if (Math.abs(falta) > 0.35 || this.virando) { this.rumo += falta * (1 - Math.exp(-1.6 * dt)); this.virando = Math.abs(falta) > 0.06; }
    const vira = Math.max(-0.7, Math.min(0.7, falta)), resp = Math.sin(t * 1.5) * 0.012, peso = Math.sin(t * 0.37 + this.time * 2) * 0.03;
    const q = this.q = mistura(p, p, 0, this.q); gira(q, 'cabeca', 2, vira * 0.7); gira(q, 'peito', 2, vira * 0.25); gira(q, 'peito', 0, resp); gira(q, 'quadril', 1, peso); gira(q, 'coluna', 1, -peso * 0.8);
    this.b.rotation.y = this.rumo; posa(this.b, q);
  }
}

export class Beira {
  // bola: função que devolve o lugar da bola; camera: a do jogo (para trocar o nível de detalhe).
  constructor(scene, { bola, camera }) {
    this.bola = bola; this.camera = camera; this.tecnicos = []; this.grupo = tagEnv(new THREE.Group()); this.grupo.name = 'beira'; scene.add(this.grupo);
    this.pronta = this.monta().catch((e) => { console.warn('beira do campo: ' + e.message); });
  }

  async monta() {
    const [banco, cam, homem, tec] = await Promise.all(['banco-01', 'camera-tv-01', 'torcedor-01', 'tecnico-01'].map(modelo)); if (!banco || !cam || !homem || !tec) return;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), eixo = new THREE.Vector3(0, 1, 0), em = (x, y, z, ry, e = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(eixo, ry), new THREE.Vector3(e, e, e));
    const varios = (geo, mat, lugares) => { const m = new THREE.InstancedMesh(geo, mat, lugares.length); lugares.forEach((q, i) => m.setMatrixAt(i, q)); m.receiveShadow = true; m.computeBoundingSphere(); this.grupo.add(m); return m; };
    varios(banco.niveis[1], banco.material(), [-1, 1].map((s) => em(s * X_BANCO, 0, Z_BANCO, 0)));
    const cams = CAMERAS.map(([x, z, ax, az]) => em(x, 0, z, Math.atan2(ax - x, az - z))); const cor3 = cam.material(); this.cams = [varios(cam.niveis[1], cor3, cams), varios(cam.niveis[2], materialLonge(cor3), cams)];

    // Reservas: agasalho do time, alguns de colete; operadores atrás das câmeras.
    const R = rng(58), gente = [], cor = (t, i) => ({ pele: [T.peleA, T.peleB, T.peleC, T.peleB][i % 4], cabelo: [T.preto, T.castanho, T.preto, T.claro, T.preto][(i * 3 + t) % 5], camisa: i % 3 === 1 ? T['colete' + t] : T['blusa' + t], calca: T['calca' + t], sapato: T.tenis, sola: T.sola });
    for (const t of [0, 1]) ASSENTOS.forEach((x, i) => {
      if (i === (t ? 4 : 1)) return; const pose = completa(POSES[['sentado', 'atento', 'cruzado', 'sentado', 'atento', 'cruzado'][(i + t * 2) % 6]]); pose.cabeca[2] += (R() - 0.5) * 0.7; pose.coluna[0] += (R() - 0.5) * 0.12; pose.coluna[1] += (R() - 0.5) * 0.1;
      gente.push({ pose, troca: cor(t, i + t), lugar: em((t ? 1 : -1) * X_BANCO + x, 0.09, Z_BANCO - 0.27, (R() - 0.5) * 0.15, 0.96 + R() * 0.07) });
    });
    CAMERAS.forEach(([x, z, ax, az], i) => { const ry = Math.atan2(ax - x, az - z), l = em(0.03, 0, -0.93, 0, 0.98).premultiply(em(x, 0, z, ry)); gente.push({ pose: POSES.cinegrafista, troca: { pele: [T.peleB, T.peleA, T.peleC][i % 3], cabelo: i % 2 ? T.castanho : T.preto, camisa: T.equipe, calca: T.jeans, sapato: T.tenis, sola: T.sola }, lugar: l }); });
    const mat = this.roupa = materialModelo(TABELA, { repouso: true, pintura: homem.pintura });
    this.gente = [1, 2].map((nivel) => { const m = new THREE.Mesh(assa(gente.map((q) => ({ ...q, m: homem, nivel }))), nivel > 1 ? materialLonge(mat) : mat); m.receiveShadow = true; this.grupo.add(m); return m; });

    // Técnicos: um de cabelo grisalho, outro de cabelo escuro; o terno puxa a cor do time.
    this.ternos = [0, 1].map((t) => { const m = tec.material(); m.userData.pinta(t ? { cabelo: { cor: 0x1a1411, cor2: 0x43342a }, barba: { cor: 0x1a1411, cor2: 0x3d2f26 }, pele: { cor: 0xb07a52 } } : {}); const q = new Tecnico(tec, m, (t ? 1 : -1) * X_TEC, t); q.niveis = [[tec.niveis[1], m], [tec.niveis[2], materialLonge(m)]]; this.tecnicos.push(q); this.grupo.add(q.b); return m; });
    if (this.kits) this.setTeams(...this.kits); this.update(0, 0.3);
  }

  setTeams(a, b) {
    this.kits = [a, b]; if (!this.roupa) return; const c = new THREE.Color(), x = {}, escuro = (h, l) => { c.setHex(h).getHSL(x, THREE.SRGBColorSpace); return c.setHSL(x.h, Math.min(0.55, x.s * 0.7), l, THREE.SRGBColorSpace).getHex(); }, claro = (h) => c.setHex(h).getHSL(x, THREE.SRGBColorSpace).l;
    [a, b].forEach((k, i) => { const calca = claro(k.shorts ?? k.shirt) > 0.6 ? escuro(k.shirt, 0.16) : k.shorts ?? k.shirt; this.roupa.userData.pinta({ ['blusa' + i]: { cor: k.shirt }, ['calca' + i]: { cor: calca }, ['colete' + i]: { cor: k.gk ?? 0xf2c230 } }); const t = escuro(k.shirt, 0.2); this.ternos[i].userData.pinta({ paleto: { cor: t }, calca: { cor: t } }); });
  }

  celebrate(team) { for (const t of this.tecnicos) t.sente(t.time === team ? 'festa' : 'lamenta', t.time === team ? 6 : 5); }
  aplaude(team, seg = 2.5) { this.tecnicos[team]?.sente('aplaude', seg); }

  // Lances da partida (só lê): defesa e bote limpo rendem aplauso; bola na trave e falta, a reação de cada banco.
  event(e) {
    const sente = (team, humor, seg) => { const t = this.tecnicos[team]; if (t && t.humor !== 'festa' && t.humor !== 'lamenta') t.sente(humor, seg); };
    if (e.type === 'shot') this.chutou = e.team;
    else if (e.type === 'save') { sente(e.team, 'aplaude', 2.6); if (e.how !== 'smother') sente(1 - e.team, 'lamenta', 2.2); }
    else if (e.type === 'post' && this.chutou !== undefined) sente(this.chutou, 'lamenta', 3);
    else if (e.type === 'tackle' && e.kind === 'slide' && e.won) sente(e.team, 'aplaude', 2);
    else if (e.type === 'foul') this.tecnicos[1 - e.team]?.vai('instrui', 2.2, 0.35);
  }

  update(dt, excite) {
    if (!this.gente) return; const c = this.camera.position, b = this.bola();
    // (Os primeiros quadros desenham a versão de perto mesmo fora da vista: a placa a prepara ali, e não no meio do lance.)
    const frio = (this.frio = (this.frio ?? 3) - 1) >= 0, perto = frio || Math.hypot(c.x - Math.sign(c.x) * X_BANCO, c.z - Z_BANCO) < PERTO || Math.abs(c.x) > HL - 14;
    for (const l of [this.gente, this.cams]) { l[0].visible = perto; l[1].visible = !perto; l[0].frustumCulled = !frio; }
    for (const t of this.tecnicos) { [t.b.geometry, t.b.material] = t.niveis[perto ? 0 : 1]; t.update(dt, b, excite); }
  }
}
