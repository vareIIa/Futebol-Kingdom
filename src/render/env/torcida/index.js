// Torcida: uma figura por torcedor (atlas.js), cadeiras e bandeiras, tudo instanciado.
//
// Quem senta, levanta, aplaude, ergue o cachecol ou pula é decidido na placa de vídeo, pela
// empolgação do jogo e por um sorteio de cada pessoa: a CPU só atualiza três números por quadro.
import * as THREE from 'three';
import { TEAMS } from '../../../config.js';
import { rng, tagEnv } from '../common.js';
import { ANGULOS, DEPE, FIG, PASSO, SENTADAS, fotografa } from './atlas.js';
import { lugares } from './lugares.js';

const PELE = [0xf0c8a6, 0xdca57c, 0xc08a5e, 0x9c6640, 0x75492d, 0x543322], CABELO = [0x17110e, 0x2a1c13, 0x4a3020, 0x7a5432, 0xb08a4e, 0x8c8c8c];
const NEUTRO = [0xe9e9e6, 0x23262d, 0x5d6672, 0xb4bcc4, 0x7d5238, 0x33425f, 0x4d5b45, 0x8d2f2c, 0xc9b28a, 0x40404a], CALCA = [0x26324a, 0x3d5175, 0x1c1d22, 0x54585e, 0x6e5d46, 0x2b2b31, 0x4c678f, 0xa89878];
const COMUM = 'vec3 lin(vec3 c) { return pow(c, vec3(2.2)); } float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }';

export class Crowd {
  // faixas([cores 0], [cores 1]): pinta o que mais leva a cor das torcidas · L: outra arquibancada
  // que não a do estádio, no formato de lugares.js
  constructor(scene, renderer, faixas = null, L = lugares()) {
    const P = L.filter((q) => !q.vazio), n = P.length, R = rng(43); this.count = n; this.gente = P;
    this.uniforms = { uTime: { value: 0 }, uExcite: { value: 0.2 }, uJump0: { value: 0 }, uJump1: { value: 0 }, uShade: { value: 1 }, tForma: { value: null }, tParte: { value: null }, uCorte: { value: 0.02 } };
    this.jump = [0, 0]; this.faixas = faixas; this.junto = []; // quem mais ouve setTeams, celebrate e update (a beira do campo)

    // Sorteio de cada um (não muda com os times): pessoa, tamanho, pele, cabelo, roupa.
    const lugar = new Float32Array(n * 4), dado = new Uint8Array(n * 4); this.cor = new Uint8Array(n * 4); this.cor2 = new Uint8Array(n * 4); this.sorte = new Float32Array(n * 3);
    const byte = (h, A, i) => { A[i] = (h >> 16) & 255; A[i + 1] = (h >> 8) & 255; A[i + 2] = h & 255; };
    P.forEach((q, i) => {
      const g = q.org ? (R() < 0.62 ? 0 : 1) : R() < 0.42 ? 0 : R() < 0.66 ? 1 : 2;
      lugar.set([q.x + (R() - 0.5) * 0.08, q.y, q.z + (R() - 0.5) * 0.08, q.ry + (R() - 0.5) * 0.35 - Math.atan2(q.x, 60) * (q.ry === 0 ? 0.35 : q.ry === Math.PI ? -0.35 : 0)], i * 4);
      dado[i * 4] = g; dado[i * 4 + 1] = (q.fan ? 1 : 0) + (q.org ? 2 : 0); dado[i * 4 + 2] = Math.floor(R() * 256); dado[i * 4 + 3] = Math.floor(R() * 256);
      byte(CALCA[Math.floor(R() * CALCA.length)], this.cor2, i * 4); const c = R(); this.cor2[i * 4 + 3] = Math.floor(R() * PELE.length) * 16 + (g === 2 && R() < 0.5 ? 5 : c < 0.42 ? 0 : c < 0.7 ? 1 : c < 0.86 ? 2 : c < 0.94 ? 3 : 4);
      this.sorte.set([g === 2 ? R() * 1.5 : q.org ? R() * 0.5 : R(), R(), R()], i * 3);
    });
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('normal', quad.attributes.normal); geo.instanceCount = n;
    geo.setAttribute('aLugar', new THREE.InstancedBufferAttribute(lugar, 4)); geo.setAttribute('aDado', new THREE.InstancedBufferAttribute(dado, 4)); geo.setAttribute('aCor', new THREE.InstancedBufferAttribute(this.cor, 4, true)); geo.setAttribute('aCor2', new THREE.InstancedBufferAttribute(this.cor2, 4, true));
    this.figuras = tagEnv(new THREE.Mesh(geo, this.materialGente())); this.figuras.frustumCulled = false; this.figuras.visible = false; this.figuras.name = 'torcida';
    // Com suavização, a borda da figura vira cobertura parcial; sem ela, corte seco no meio.
    let visto = null; this.figuras.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t !== visto) { visto = t; const gl = r.getContext(); this.uniforms.uCorte.value = (t ? t.samples : gl.getParameter(gl.SAMPLES)) > 0 ? 0.02 : 0.5; } };
    this.cadeiras = this.fazCadeiras(L); this.bandeiras = this.fazBandeiras(P);
    scene.add(this.figuras, this.cadeiras, this.bandeiras);
    this.paint([TEAMS[0].shirt, TEAMS[1].shirt], null);
    this.pronta = renderer ? fotografa(renderer).then((a) => { if (!a) return false; this.uniforms.tForma.value = a.forma; this.uniforms.tParte.value = a.parte; this.figuras.visible = true; return true; }) : Promise.resolve(false);
  }

  materialGente() {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.alphaToCoverage = true;
    const pal = (l) => ({ value: l.map((h) => new THREE.Color(h)) }), f = (v) => v.toFixed(5);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, { uPele: pal(PELE), uCabelo: pal(CABELO) });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aLugar, aDado, aCor, aCor2; uniform float uTime, uExcite, uJump0, uJump1; uniform vec3 uPele[${PELE.length}], uCabelo[${CABELO.length}];
        varying vec2 vFig; varying float vAlto; flat varying vec3 vCamisa, vCalca, vTom, vFio, vLado, vPara; ${COMUM}`)
        .replace('#include <begin_vertex>', `
          int gente = int(aDado.x + 0.5), marca = int(aDado.y + 0.5); bool time1 = (marca & 1) == 1, org = marca >= 2; float s = aDado.z / 255.0 + aLugar.x * 0.013, t = uTime;
          float festa = time1 ? uJump1 : uJump0, outra = time1 ? uJump0 : uJump1;
          float vez = floor(t / (5.0 + 6.0 * h1(s)) + s * 31.0), r = h1(s * 17.0 + vez), r2 = h1(s * 53.0 + vez * 1.7), calma = h1(s * 3.3);
          float palma = step(0.5, fract(t * (2.0 + 0.8 * calma) + s * 9.0)), balanca = step(0.5, fract(t * (1.1 + 0.5 * calma) + s * 5.0)), quer = uExcite + 0.24 * (r - 0.5);
          float pose = 0.0; bool pe = true;
          if (festa > 0.1 + 0.4 * calma) pose = r2 < 0.55 ? 3.0 + balanca : r2 < 0.72 ? 5.0 : r2 < 0.86 ? 6.0 : 1.0 + palma;
          else if (outra > 0.2 && r2 < 0.45) pose = 7.0;
          else if (org) pose = r < 0.24 ? 0.0 : r < 0.52 ? 1.0 + palma : r < 0.76 ? 6.0 : r < 0.9 ? 3.0 + balanca : 5.0;
          else if (quer > 0.6 + 0.55 * calma) pose = r2 < 0.62 ? 0.0 : r2 < 0.7 ? 7.0 : 1.0 + palma;
          else { pe = false; pose = r < 0.4 ? 0.0 : r < 0.64 ? 1.0 : r < 0.87 || quer < 0.24 ? 2.0 : 3.0 + palma; }
          vec3 V = cameraPosition - aLugar.xyz; float esp = h1(s * 41.0) < 0.5 ? -1.0 : 1.0, az = atan(V.x, V.z) - aLugar.w; az = (mod(az + PI, 2.0 * PI) - PI) * esp;
          float ang = clamp(floor(az / ${f(PASSO)} + ${f(ANGULOS / 2)} + (h1(s * 29.0) - 0.5) * 0.8), 0.0, ${f(ANGULOS - 1)});
          float np = pe ? ${f(DEPE.length)} : ${f(SENTADAS.length)}, H = pe ? ${f(FIG.hp)} : ${f(FIG.hs)}, idx = (float(gente) * np + pose) * ${f(ANGULOS)} + ang, fila = floor(idx / ${f(FIG.cols)}), col = idx - fila * ${f(FIG.cols)};
          vec2 q = vec2((position.x * esp + 0.5) * ${f(FIG.w - 1)} + 0.5, position.y * (H - 1.0) + 0.5);
          vFig = (vec2(col * ${f(FIG.w)}, (pe ? ${f(FIG.y0)} : 0.0) + fila * H) + q) / vec2(${f(FIG.W)}, ${f(FIG.H)});
          vPara = vec3(normalize(V.xz), 0.0).xzy; vec3 lado = vec3(vPara.z, 0.0, -vPara.x); vLado = lado * esp;
          float tam = 0.93 + 0.13 * aDado.w / 255.0, alto = q.y / ${f(FIG.pxm)} - ${f(FIG.base)}; vAlto = pe ? alto * 0.8 : alto;
          float pulo = (festa * 0.34 + (org ? 0.10 + 0.08 * uExcite : 0.0)) * abs(sin(t * (org ? 5.2 : 6.4 + 2.0 * calma) + (org ? calma * 0.9 : s * 6.28))) * (pe ? 1.0 : 0.0);
          vec3 transformed = aLugar.xyz + lado * (position.x * ${f(FIG.w / FIG.pxm)} * tam + sin(t * 1.1 + s * 40.0) * 0.012) + vec3(0.0, alto * tam + pulo, 0.0) + normalize(V) * 0.34;
          // Câmera no meio da arquibancada (repetição atrás do gol): quem está colado na lente some, e
          // quem está logo à frente abaixa até ficar no pé da imagem.
          float longe = length(V.xz); if (longe < 11.0) { vec4 topo = projectionMatrix * viewMatrix * vec4(aLugar.xyz + vec3(0.0, 2.3, 0.0), 1.0); if (longe < 1.8 && abs(V.y) < 6.0) transformed = aLugar.xyz; else transformed.y -= (1.0 - smoothstep(7.0, 11.0, longe)) * max(0.0, topo.y / projectionMatrix[1][1] + 0.62 * topo.w / projectionMatrix[1][1]); }
          int pc = int(aCor2.a * 255.0 + 0.5); vTom = uPele[pc / 16]; vFio = uCabelo[pc - (pc / 16) * 16]; vCamisa = lin(aCor.rgb); vCalca = lin(aCor2.rgb);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tForma, tParte; uniform float uShade, uCorte; varying vec2 vFig; varying float vAlto; flat varying vec3 vCamisa, vCalca, vTom, vFio, vLado, vPara; float luzFig;`)
        .replace('#include <map_fragment>', `
          vec4 fo = texture2D(tForma, vFig); float ba = clamp((fo.a - 0.5) / max(fwidth(fo.a), 1e-4) + 0.5, 0.0, 1.0); if (ba < uCorte) discard;
          fo.rgb /= max(fo.a, 1e-3); vec4 pa = texture2D(tParte, vFig) / max(fo.a, 1e-3);
          // Pernas na sombra da fileira da frente.
          luzFig = fo.b * mix(0.42, 1.0, smoothstep(0.05, 0.8, vAlto));
          diffuseColor.rgb = (vCamisa * pa.r + vTom * pa.g + vCalca * pa.b + vFio * pa.a + vec3(0.62) * clamp(1.0 - pa.r - pa.g - pa.b - pa.a, 0.0, 1.0)) * uShade; diffuseColor.a = ba;`)
        .replace('#include <normal_fragment_begin>', `
          vec2 nq = fo.rg * 2.0 - 1.0; vec3 nM = vLado * nq.x + vec3(0.0, nq.y, 0.0) + vPara * sqrt(max(0.0, 1.0 - dot(nq, nq)));
          vec3 normal = normalize((viewMatrix * vec4(nM, 0.0)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= luzFig; reflectedLight.directDiffuse *= mix(0.45, 1.0, luzFig);');
    };
    m.customProgramCacheKey = () => 'torcida-2'; return m;
  }

  // Cadeira de concha: assento e encosto, só as faces que aparecem.
  fazCadeiras(L) {
    const V = [], N = [], I = [], face = (a, b, c, d, n) => { const k = V.length / 3; V.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const w = 0.225, y = 0.43, f = 0.22, t = -0.2, h = 0.84;
    face([-w, y, f], [w, y, f], [w, y - 0.03, t], [-w, y - 0.03, t], [0, 1, 0.08]); face([-w, y - 0.09, f], [w, y - 0.09, f], [w, y, f], [-w, y, f], [0, 0.2, 1]);
    face([-w, y - 0.04, t], [w, y - 0.04, t], [w * 0.86, h, t - 0.07], [-w * 0.86, h, t - 0.07], [0, 0.17, 1]); face([w, y - 0.04, t - 0.03], [-w, y - 0.04, t - 0.03], [-w * 0.86, h, t - 0.1], [w * 0.86, h, t - 0.1], [0, -0.1, -1]);
    face([-w * 0.86, h, t - 0.07], [w * 0.86, h, t - 0.07], [w * 0.86, h, t - 0.1], [-w * 0.86, h, t - 0.1], [0, 1, 0]);
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.instanceCount = L.length;
    const A = new Float32Array(L.length * 4); L.forEach((q, i) => A.set([q.x, q.y, q.z, q.ry], i * 4)); g.setAttribute('aLugar', new THREE.InstancedBufferAttribute(A, 4));
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); this.corCadeira = { value: new THREE.Color(0x35507a) };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uShade: this.uniforms.uShade, uCadeira: this.corCadeira });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aLugar; uniform vec3 uCadeira; varying vec3 vCad; ${COMUM}`)
        .replace('#include <beginnormal_vertex>', 'float cC = cos(aLugar.w), sC = sin(aLugar.w); vec3 objectNormal = vec3(normal.x * cC + normal.z * sC, normal.y, normal.z * cC - normal.x * sC);')
        .replace('#include <begin_vertex>', 'vec3 transformed = aLugar.xyz + vec3(position.x * cC + position.z * sC, position.y, position.z * cC - position.x * sC); vCad = uCadeira * (0.82 + 0.3 * h1(aLugar.x + aLugar.z * 1.7)) * mix(0.35, 1.0, smoothstep(0.3, 0.8, position.y));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShade; varying vec3 vCad;').replace('#include <map_fragment>', 'diffuseColor.rgb = vCad * uShade;');
    };
    m.customProgramCacheKey = () => 'cadeira-1'; const c = tagEnv(new THREE.Mesh(g, m)); c.frustumCulled = false; c.name = 'cadeiras'; return c;
  }

  // Bandeiras das organizadas, atrás dos gols.
  fazBandeiras(P) {
    const R = rng(77), org = P.filter((q) => q.org && q.r > 1 && q.r < 10), por = 9, S = [0, 1].flatMap((f) => { const l = org.filter((q) => q.fan === f), s = []; for (let i = 0; i < por; i++) s.push(l[Math.floor(((i + 0.3 + 0.4 * R()) / por) * l.length)]); return s; }).filter(Boolean);
    // Pano e, com uv.x = -1, o mastro (duas lâminas cruzadas).
    const pano = new THREE.PlaneGeometry(1, 1, 14, 6), g = new THREE.InstancedBufferGeometry(), at = { position: [...pano.attributes.position.array], normal: [...pano.attributes.normal.array], uv: [...pano.attributes.uv.array] }, ix = [...pano.index.array];
    for (const [ax, az] of [[0.022, 0], [0, 0.022]]) { const o = at.uv.length / 2; for (const [l, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { at.position.push(l * ax, y, l * az); at.normal.push(0, 0, 1); at.uv.push(-1, y); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g.setIndex(ix); for (const k in at) g.setAttribute(k, new THREE.Float32BufferAttribute(at[k], k === 'uv' ? 2 : 3)); g.instanceCount = S.length;
    const A = new Float32Array(S.length * 4), D = new Float32Array(S.length * 4); S.forEach((q, i) => { A.set([q.x, q.y + 2.1, q.z, q.ry], i * 4); D.set([q.fan, R(), 1.5 + R() * 0.9, Math.floor(R() * 4)], i * 4); });
    g.setAttribute('aLugar', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aDado', new THREE.InstancedBufferAttribute(D, 4));
    this.corBandeira = { value: [0, 1, 2, 3].map(() => new THREE.Color(1, 1, 1)) };
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uShade: this.uniforms.uShade, uTime: this.uniforms.uTime, uExcite: this.uniforms.uExcite, uJump0: this.uniforms.uJump0, uJump1: this.uniforms.uJump1, uBand: this.corBandeira });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLugar, aDado; uniform float uTime, uExcite, uJump0, uJump1; varying vec2 vPano; varying float vOnda; flat varying float vTime, vEst; float ondaB(vec2 q, float t) { return (sin(q.x * 7.0 - t * 5.5 + q.y * 1.4) * 0.16 + sin(q.x * 13.0 - t * 8.7 + 1.7) * 0.05) * smoothstep(0.0, 0.5, q.x); }')
        .replace('#include <beginnormal_vertex>', `
          float tB = uTime * (0.85 + 0.3 * aDado.y) + aDado.y * 40.0, viva = max(uExcite, aDado.x > 0.5 ? uJump1 : uJump0); bool mastro = uv.x < -0.5; vec2 qB = mastro ? vec2(0.0) : vec2(position.x + 0.5, position.y + 0.5);
          float oz = ondaB(qB, tB), dx = (ondaB(qB + vec2(0.02, 0.0), tB) - oz) / 0.02, balB = sin(tB * (0.9 + viva)) * (0.35 + 0.45 * viva), cB = cos(balB), sB = sin(balB), cC = cos(aLugar.w), sC = sin(aLugar.w);
          vec3 nB = normalize(vec3(-dx, 0.0, 1.0)); nB = vec3(nB.x * cB, nB.x * sB, nB.z); vec3 objectNormal = vec3(nB.x * cC + nB.z * sC, nB.y, nB.z * cC - nB.x * sC);`)
        .replace('#include <begin_vertex>', `
          vec2 pB = vec2(qB.x * aDado.z * 1.45, (qB.y - 0.5) * aDado.z - 0.12 * qB.x); if (mastro) pB = vec2(position.x, mix(-1.7, aDado.z * 0.52, uv.y)); vec3 lB = vec3(pB.x * cB - (pB.y + 0.9) * sB, pB.x * sB + (pB.y + 0.9) * cB, mastro ? position.z : oz * aDado.z);
          vec3 transformed = aLugar.xyz + vec3(lB.x * cC + lB.z * sC, lB.y, lB.z * cC - lB.x * sC); if (length(cameraPosition.xz - aLugar.xz) < 7.0) transformed = aLugar.xyz; vPano = mastro ? vec2(-1.0) : qB; vOnda = dx; vTime = aDado.x; vEst = aDado.w;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShade; uniform vec3 uBand[4]; varying vec2 vPano; varying float vOnda; flat varying float vTime, vEst;')
        .replace('#include <map_fragment>', `
          vec3 c1 = vTime > 0.5 ? uBand[2] : uBand[0], c2 = vTime > 0.5 ? uBand[3] : uBand[1]; float k = vEst < 0.5 ? step(0.5, fract(vPano.y * 2.5)) : vEst < 1.5 ? step(abs(vPano.x - 0.5) + abs(vPano.y - 0.5), 0.36) : vEst < 2.5 ? step(0.5, vPano.x) : step(abs(vPano.y - vPano.x), 0.18);
          diffuseColor.rgb = mix(c1, c2, k) * uShade * (1.0 - 0.10 * vOnda); if (vPano.x < -0.5) diffuseColor.rgb = vec3(0.55, 0.5, 0.42) * uShade;`);
    };
    m.customProgramCacheKey = () => 'bandeira-3'; const b = tagEnv(new THREE.Mesh(g, m)); b.frustumCulled = false; b.name = 'bandeiras'; return b;
  }

  // Maioria com a camisa do time daquela parte do estádio; o resto variado.
  // second: segunda cor de cada time (calção), usada por uma parte da torcida.
  paint(main, second) {
    const c = new THREE.Color(), x = {}, A = this.cor;
    this.gente.forEach((q, i) => {
      const [quem, qual, tom] = [this.sorte[i * 3], this.sorte[i * 3 + 1], this.sorte[i * 3 + 2]], f = q.fan;
      c.setHex(quem < 0.66 ? (second && qual < 0.2 ? second[f] : main[f]) : NEUTRO[Math.floor(qual * NEUTRO.length)]); c.getHSL(x, THREE.SRGBColorSpace); c.setHSL(x.h, x.s * (0.86 + 0.14 * tom), Math.max(0.03, Math.min(0.95, x.l + (tom - 0.5) * 0.1)), THREE.SRGBColorSpace);
      const h = c.getHex(); A[i * 4] = (h >> 16) & 255; A[i * 4 + 1] = (h >> 8) & 255; A[i * 4 + 2] = h & 255;
    });
    this.figuras.geometry.attributes.aCor.needsUpdate = true;
    const claro = 0xf2f2ee; [main[0], second?.[0] ?? claro, main[1], second?.[1] ?? claro].forEach((h, i) => this.corBandeira.value[i].setHex(h));
    for (const i of [0, 2]) { const [a, b] = [this.corBandeira.value[i], this.corBandeira.value[i + 1]]; if (Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.25) b.setHex(a.r + a.g + a.b > 1.5 ? 0x15181e : claro); }
    this.faixas?.([main[0], second?.[0] ?? claro], [main[1], second?.[1] ?? claro]);
  }

  // Fora do estádio, uma camisa para cada um: f(i) devolve a cor.
  tinge(f) { this.gente.forEach((q, i) => { const h = f(i); this.cor[i * 4] = (h >> 16) & 255; this.cor[i * 4 + 1] = (h >> 8) & 255; this.cor[i * 4 + 2] = h & 255; }); this.figuras.geometry.attributes.aCor.needsUpdate = true; }

  // Cores conforme os times da partida: kit = { shirt, shorts, socks, gk }.
  // A torcida 0 fica na ponta x < 0 e na metade x < 0 das laterais.
  setTeams(kitA, kitB) { if (!kitA || !kitB) return; this.paint([kitA.shirt, kitB.shirt], [kitA.shorts ?? kitA.shirt, kitB.shorts ?? kitB.shirt]); for (const j of this.junto) j.setTeams(kitA, kitB); }

  // Escurece a torcida (noite: a luz dos refletores mira o campo, não as arquibancadas).
  setShade(s) { this.uniforms.uShade.value = s; }

  // excite 0..1 (pressão perto do gol); celebrate(team) dispara a festa (e o lamento do outro lado).
  celebrate(team, seconds = 6) { this.jump[team] = seconds; for (const j of this.junto) j.celebrate(team); }

  // A comemoração continua: a torcida dele segue pulando.
  anima(team, seconds = 3) { this.jump[team] = Math.max(this.jump[team], seconds); }

  // Lances da partida para quem está na beira do campo.
  event(e) { for (const j of this.junto) j.event(e); }

  update(dt, excite) {
    const u = this.uniforms; u.uTime.value += dt; u.uExcite.value += (excite - u.uExcite.value) * (1 - Math.exp(-2 * dt));
    for (const t of [0, 1]) { this.jump[t] = Math.max(0, this.jump[t] - dt); const alvo = Math.min(1, this.jump[t] / 1.5), k = t ? u.uJump1 : u.uJump0; k.value += (alvo - k.value) * (1 - Math.exp(-6 * dt)); }
    for (const j of this.junto) j.update(dt, u.uExcite.value);
  }
}
