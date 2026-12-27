// No estúdio dos menus (showcase.js): objetos em volta do jogador e gente dos modelos no lugar dele.
import * as THREE from 'three';
import { modelo } from './index.js';
import { pintura } from './pintura.js';
import { completa, mistura, peNoChao, posa, POSES } from './pose.js';

// ---------- objetos ----------
// item: { id: arquivo de assets/modelos, x, y, z, yaw, escala, cores: { material: { cor } }, placa: [linhas],
//         mao: true (vai nas mãos do primeiro boneco, na pose 'taca') }
const _c = new THREE.Vector3();
let mancha = null;
// Sombra de contato de coisa com base reta: retângulo macio, do tamanho da base.
function manchaTex() {
  if (mancha) return mancha; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), d = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = Math.max(0, Math.abs(x - 63.5) / 64 - 0.66) / 0.34, v = Math.max(0, Math.abs(y - 63.5) / 64 - 0.66) / 0.34, r = Math.min(1, Math.hypot(u, v)); d.data[(y * 128 + x) * 4 + 3] = 255 * (1 - r) ** 2; }
  g.putImageData(d, 0, 0); return (mancha = new THREE.CanvasTexture(cv));
}

export class Enfeites {
  constructor(scene, renderer, camera) { this.scene = scene; this.renderer = renderer; this.camera = camera; this.mats = new Map(); this.itens = []; this.vez = 0; this.nivel = 0; }
  // Material por aparência, guardado até o estúdio fechar: trocar de tela não recompila nada.
  material(m, it) {
    const k = JSON.stringify([it.id, it.cores, it.placa]); if (this.mats.has(k)) return this.mats.get(k);
    const mat = m.material(it.placa ? { pintura: { ...m.pintura, linhas: it.placa } } : undefined); if (it.cores) mat.userData.pinta(it.cores);
    if (it.id.startsWith('taca')) { mat.envMap = this.scene.environment; mat.envMapIntensity = 0.95; }
    this.mats.set(k, mat); return mat;
  }
  async monta(it) {
    const m = await modelo(it.id); if (!m) return null; const g = m.niveis[Math.min(this.nivel, m.niveis.length - 1)], o = new THREE.Mesh(g, this.material(m, it)); o.castShadow = o.receiveShadow = true;
    if (it.mao) o.rotation.y = Math.PI / 2; else { o.position.set(it.x || 0, it.y || 0, it.z || 0); o.rotation.y = it.yaw || 0; } o.scale.setScalar(it.escala || 1);
    if (!it.mao && !it.y) { const b = g.boundingBox, q = new THREE.Mesh(new THREE.PlaneGeometry((b.max.x - b.min.x) * 1.34, (b.max.z - b.min.z) * 1.34 + 0.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: manchaTex(), color: 0, transparent: true, depthWrite: false, opacity: 0.5 })); q.position.y = 0.003; q.renderOrder = 1; o.add(q); o.userData.mancha = q; }
    o.userData.item = it; try { await this.renderer.compileAsync(o, this.camera, this.scene); } catch { /* compila na hora de desenhar */ }
    return o;
  }
  async set(lista) {
    const vez = ++this.vez; this.tira(); const novos = lista.map((it) => this.monta(it)); // (já guardado, chega no mesmo quadro)
    for (const p of novos) { const o = await p; if (!o) continue; if (vez !== this.vez) { this.solta(o); continue; } this.itens.push(o); if (!o.userData.item.mao) this.scene.add(o); }
  }
  // Lê e compila antes da hora, para nada aparecer atrasado.
  async prepara(ids) { for (const id of ids) { const o = await this.monta({ id }); if (o) this.solta(o); await new Promise((r) => setTimeout(r, 30)); } }
  solta(o) { o.removeFromParent(); const q = o.userData.mancha; if (q) { q.geometry.dispose(); q.material.dispose(); } }
  tira() { for (const o of this.itens) this.solta(o); this.itens = []; }
  // Objetos no chão que contam para a sombra e o reflexo do piso.
  get chao() { return this.itens.filter((o) => !o.userData.item.mao); }
  update(boneco) {
    const v = boneco && boneco.view, no = v && v.menuProp;
    for (const o of this.itens) if (o.userData.item.mao) { if (no && o.parent !== no) no.add(o); o.visible = !!no && v.p.menuPose === 'taca'; }
  }
  dispose() { this.vez++; this.tira(); for (const m of this.mats.values()) { m.userData.tinta.value.dispose(); m.dispose(); } this.mats.clear(); }
}

// ---------- gente ----------
// item: { pessoa: arquivo, pose (nome dos menus), cores, rosto: { iris, sobr: { cor } }, fala: true, escala }
// Quem fala gesticula. Numa cena, falar(true ou false) decide na hora, e a boca acompanha.
const DOS_MENUS = { espera: 'parado', perfilado: 'parado', bracos_cruzados: 'bracosCruzados', maos_cintura: 'cintura', apresenta: 'explica' }, P = {};
const pose = (n) => P[n] || (P[n] = completa(POSES[n] || POSES.parado));
const suave = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, vira = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Pessoa {
  constructor(scene, i, { renderer, camera }) { this.scene = scene; this.renderer = renderer; this.camera = camera; this.raiz = new THREE.Group(); scene.add(this.raiz); this.view = null; this.t = i * 3.7; this.s = 7 + i; this.vez = 0; this.base = 'parado'; this.k = 1; this.tempo = 0.7; this.para = 'parado'; this.fica = 2; this.cab = { y: 0, p: 0, ay: 0, ap: 0, vez: 0 }; this.pisca = 2; this.olha = 0; this.tex = new Map(); this.cabeca = new THREE.Vector3(0, 1.66, 0); }
  rnd() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  set(item) {
    this.item = item; const k = JSON.stringify([item.pessoa, item.cores, item.rosto, item.escala]);
    if (k !== this.chave) { this.chave = k; this.s = 1 + (k.length * 7919) % 99991; this.carrega(item); }
    this.pose(item.pose || 'espera');
  }
  pose(n) { const b = DOS_MENUS[n] || (POSES[n] ? n : 'parado'); if (b !== this.base || !this.de) { this.base = b; this.vai(b, 2.2 + this.rnd() * 2, this.de ? 0.7 : 0); } }
  vai(n, fica, tempo) { this.de = mistura(this.atual || pose(n), this.atual || pose(n), 0); this.para = n; this.k = tempo ? 0 : 1; this.tempo = tempo || 1; this.fica = fica; }
  async carrega(item) {
    const vez = ++this.vez, m = await modelo(item.pessoa); if (!m || vez !== this.vez) return;
    const face = { ...m.pintura, ...item.rosto, olho: { ...m.pintura.olho, ...item.rosto?.olho }, sobr: { ...m.pintura.sobr, ...item.rosto?.sobr }, boca: { ...m.pintura.boca, ...item.rosto?.boca } }, mat = m.material({ pintura: face }); if (item.cores) mat.userData.pinta(item.cores);
    const b = m.boneco(0, mat); b.castShadow = b.receiveShadow = true; b.scale.setScalar(item.escala || 1); try { await this.renderer.compileAsync(b, this.camera, this.scene); } catch { /* compila na hora de desenhar */ }
    if (vez !== this.vez) { mat.dispose(); return; }
    this.larga(); this.corpo = b; this.mat = mat; this.face = face; this.tex.set('0|0|0', mat.userData.tinta.value); this.raiz.add(b); this.update(0);
  }
  // Rosto pronto para cada abertura da pálpebra (p) e da boca (b) e direção do olhar (o).
  rosto(p, o, b) { const k = `${p}|${o}|${b}`; if (!this.tex.has(k)) this.tex.set(k, pintura({ ...this.face, olho: { ...this.face.olho, pisca: p / 2, olha: (this.face.olho.olha || 0) + o * 0.0032 }, boca: { ...this.face.boca, aberta: b / 2 } })); this.mat.userData.tinta.value = this.tex.get(k); }
  falar(on) { this.voz = on; }
  place(x, z, yaw) { this.raiz.position.set(x, 0, z); this.raiz.rotation.y = yaw; this.yaw0 = yaw; }
  // foge: para que lado desvia o olhar (−1, 1); 0, para qualquer um.
  update(dt, olho, foge = 0) {
    this.t += dt; if (!this.corpo) return; const t = this.t, r = () => this.rnd();
    // Quem fala gesticula: sai da pose de base, explica com as mãos e volta.
    this.fica -= dt; if (this.k >= 1 && this.fica <= 0) { if (this.para !== this.base) this.vai(this.base, 2.5 + r() * 4, 0.7); else if (this.voz ?? this.item.fala !== false) this.vai(['explica', 'explica2', 'explica3'][Math.floor(r() * 3)], 0.7 + r() * 1.4, 0.5); else this.fica = this.voz == null ? 3 : 0.25; }
    this.k = Math.min(1, this.k + dt / this.tempo); const p = this.atual = mistura(this.de, pose(this.para), suave(this.k), this.atual || {}), q = this.q = mistura(p, p, 0, this.q || {}), resp = Math.sin(t * 1.55), peso = Math.sin(t * 0.43) + 0.4 * Math.sin(t * 0.91 + 1), gesto = this.para !== this.base ? suave(this.k) : 0;
    q.peito[0] += 0.012 * resp; q.quadril[1] += 0.022 * peso; q.coluna[1] -= 0.018 * peso; q.peito[1] -= 0.008 * peso; q.maoE[1] += 0.004 * resp + 0.014 * gesto * Math.sin(t * 5.1); q.maoD[1] += 0.004 * resp + 0.014 * gesto * Math.sin(t * 5.1 + 0.6); q.maoE[0] += 0.012 * gesto * Math.sin(t * 3.3); q.maoD[0] -= 0.012 * gesto * Math.sin(t * 3.3 + 0.4);
    // Cabeça: quase sempre para quem olha; os olhos vão antes dela.
    // (Mudou para onde olha, ou a câmera cortou: começa olhando para lá.)
    const c = this.cab; if (olho !== c.olho) { c.olho = olho; c.ay = c.ap = 0; c.vez = 2 + r() * 3; } c.vez -= dt; if (c.vez <= 0) { const fora = r() < 0.28; c.ay = fora ? (foge || (r() < 0.5 ? -1 : 1)) * (0.25 + 0.3 * r()) : 0; c.ap = fora ? 0.05 - 0.12 * r() : 0.02 * r(); c.fora = fora; c.vez = fora ? 0.7 + r() * 0.9 : 2 + r() * 3; }
    let alvo = c.ay; if (olho) alvo += Math.max(-0.75, Math.min(0.75, vira(Math.atan2(olho.x - this.raiz.position.x, olho.z - this.raiz.position.z) - this.yaw0))) * 0.8;
    const e = 1 - Math.exp(-6 * dt); c.y += (alvo - c.y) * e; c.p += (c.ap - c.p) * e; q.cabeca[2] = p.cabeca[2] * 0.25 + c.y * 0.72; q.pescoco[2] += c.y * 0.28; q.cabeca[0] += c.p + 0.018 * Math.sin(t * 2.2) + 0.03 * gesto * Math.sin(t * 6.3); q.cabeca[1] += 0.02 * Math.sin(t * 0.7) + 0.05 * Math.max(-1, Math.min(1, c.ay * 2));
    this.pisca -= dt; if (this.pisca < -0.16) this.pisca = 1.8 + r() * 3.6; const lado = Math.abs(alvo - c.y) > 0.12 ? Math.sign(alvo - c.y) : 0;
    const olhos = this.pisca > 0 ? 0 : this.pisca > -0.04 || this.pisca < -0.12 ? 1 : 2, som = 0.55 * Math.sin(t * 12.7) + 0.45 * Math.sin(t * 7.9 + 1);
    this.rosto(olhos, lado, this.voz && !olhos ? (som > 0.42 ? 2 : som > -0.15 ? 1 : 0) : 0);
    posa(this.corpo, q); this.corpo.position.y = -peNoChao(this.corpo) * (this.item.escala || 1); this.raiz.updateMatrixWorld(true); this.cabeca.setFromMatrixPosition(this.corpo.userData.esq.B.cabeca.matrixWorld);
  }
  larga() { if (!this.corpo) return; this.raiz.remove(this.corpo); this.corpo.skeleton.dispose(); for (const x of this.tex.values()) x.dispose(); this.tex.clear(); this.mat.dispose(); this.corpo = null; }
  dispose() { this.vez++; this.larga(); this.scene.remove(this.raiz); }
}
