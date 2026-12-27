// Material dos modelos (assets/modelos): uma malha só, até 16 materiais, sem textura.
//
// Cada ponto traz o número do material, a luz ambiente que recebe e o relevo (quina ou fresta),
// medidos no modelo original (tools/modelos). Daqui saem cor, trama, desgaste das quinas e
// sujeira das frestas; trocar a cor de um material é trocar um número (pinta).
import * as THREE from 'three';
import { pintura as pinta, semPintura } from './pintura.js';

export const TIPOS = ['liso', 'malha', 'jeans', 'couro', 'pele', 'cabelo', 'metal', 'pintado', 'madeira', 'pedra', 'borracha', 'vidro', 'la', 'concreto', 'espuma', 'fosco'];
const MAX = 16;
// Quanto cada tipo tem de cada coisa quando a receita não diz: rugosidade, metal, relevo da trama (mm).
const PADRAO = {
  liso: [0.45, 0, 0], malha: [0.86, 0, 0.12], jeans: [0.88, 0, 0.16], couro: [0.5, 0, 0.10], pele: [0.52, 0, 0.05], cabelo: [0.55, 0, 0.25], metal: [0.22, 1, 0.004], pintado: [0.42, 0, 0.015],
  madeira: [0.5, 0, 0.05], pedra: [0.18, 0, 0], borracha: [0.92, 0, 0.05], vidro: [0.06, 0, 0], la: [0.9, 0, 0.09], concreto: [0.95, 0, 0.35], espuma: [0.95, 0, 0.3], fosco: [0.7, 0, 0.01],
};

const VERT_PARS = /* glsl */`
  attribute vec4 aMat;
  #ifdef REPOUSO
    attribute vec3 aRep, aRepN; // lugar e normal na pose original (gente já posada numa malha só)
  #endif
  flat varying int vTipo; varying vec3 vPm, vNm, vFeito;`;
const VERT = /* glsl */`
  vTipo = int(aMat.x * 255.0 + 0.5); vFeito = vec3(aMat.y, aMat.zw * 2.0 - 1.0);
  #ifdef REPOUSO
    vPm = aRep; vNm = aRepN;
  #else
    vPm = position; vNm = normal;
  #endif`;

// Ruído pronto numa textura 3D (32³): uma leitura no lugar de oito contas, e o programa fica pronto
// numa fração do tempo.
let ruido = null;
function ruido3() {
  if (ruido) return ruido; const d = new Uint8Array(32768); let s = 20261; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s >> 9; }
  ruido = new THREE.Data3DTexture(d, 32, 32, 32); ruido.format = THREE.RedFormat; ruido.minFilter = ruido.magFilter = THREE.LinearFilter; ruido.wrapS = ruido.wrapT = ruido.wrapR = THREE.RepeatWrapping; ruido.unpackAlignment = 1; ruido.needsUpdate = true; return ruido;
}

// O programa só leva os tipos de material que o modelo tem. tem: números dos tipos.
const se = (tem, n, txt) => ([n].flat().some((x) => tem.has(x)) ? txt : '');
const fragPars = (tem) => /* glsl */`
  flat varying int vTipo; varying vec3 vPm, vNm, vFeito; // vFeito: luz ambiente, relevo fino, relevo largo
  uniform vec4 uMA[${MAX}], uMB[${MAX}], uMC[${MAX}], uMD[${MAX}], uPint; uniform vec3 uCabeca; uniform float uPintZ; uniform sampler2D tPint;
  uniform highp sampler3D tRd;
  float rd(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return textureLod(tRd, (i + f + 0.5) * 0.03125, 0.0).r; }
  float fb(vec3 p) { return rd(p) * 0.55 + rd(p * 2.03 + 7.1) * 0.29 + rd(p * 4.11 + 3.7) * 0.16; }
  // Tramas no plano (m): malha em V, sarja em diagonal.
  ${se(tem, [1, 2, 12], `float tramaV(vec2 q) { q *= 620.0; float x = fract(q.x), v = abs(x - 0.5); return sin((q.y * 1.25 + v * 1.7) * 6.2832) * 0.5 + 0.5 - smoothstep(0.36, 0.5, v) * 0.8; }
  float sarja(vec2 q, float k) { return sin((q.x + q.y) * k) * 0.5 + 0.5; }
  float plano(int t, vec2 q) { return t == 1 ? tramaV(q) : t == 2 ? sarja(q, 3100.0) * 0.7 + rd(vec3(q * 900.0, 1.0)) * 0.5 : sarja(q, 4600.0) * 0.5 + rd(vec3(q * 1500.0, 2.0)) * 0.6; }`)}
  float gPx = 0.001; // tamanho de um ponto da tela, em metros da malha
  // Altura da trama (0 a 1) no ponto p da malha.
  float altura(int t, vec3 p, vec3 w) {
    float h = 0.5;
    ${se(tem, [1, 2, 12], `if (t == 1 || t == 2 || t == 12) h = plano(t, p.zy) * w.x + plano(t, p.xz) * w.y + plano(t, p.xy) * w.z; else`)}
    ${se(tem, 3, `if (t == 3) { float a = rd(p * 420.0), b = rd(p * 900.0); h = abs(a - 0.5) * 1.4 + b * 0.35; } else`)}
    ${se(tem, 4, `if (t == 4) h = rd(p * 1100.0) * 0.6 + rd(p * 380.0) * 0.4; else`)}
    ${se(tem, 5, `if (t == 5) { // fio: dos lados desce, no alto corre para trás
      vec3 q = p - uCabeca; float fi = atan(q.x, q.z) * 0.095 + rd(q * 46.0) * 0.007, tx = q.x + rd(q * 46.0) * 0.007;
      float a = rd(vec3(fi * 520.0, q.y * 24.0, 1.0)) * 0.6 + rd(vec3(fi * 1400.0, q.y * 40.0, 5.0)) * 0.4, b = rd(vec3(tx * 520.0, q.z * 24.0, 2.0)) * 0.6 + rd(vec3(tx * 1400.0, q.z * 40.0, 7.0)) * 0.4;
      h = mix(a, b, smoothstep(0.45, 0.8, vNm.y));
    } else`)}
    ${se(tem, 6, `if (t == 6) h = rd(vec3(p.x * 60.0, p.y * 2400.0, p.z * 60.0)); else`)}
    ${se(tem, 8, `if (t == 8) { // veio: escurece aos poucos e volta de uma vez (em pelo menos dois pontos de tela)
      vec3 q = p * vec3(38.0, 2.6, 38.0); q.xz += fb(p * 5.0) * 2.4; float v = length(q.xz) * 0.9 + fb(q) * 0.7, f = fract(v), a = clamp(gPx * 80.0, 0.16, 0.9);
      h = mix(min(f / (1.0 - a), (1.0 - f) / a), 0.5, smoothstep(0.35, 0.9, a)); h = h * 0.82 + 0.18 * rd(p * vec3(900.0, 14.0, 900.0)) * (1.0 - smoothstep(0.0004, 0.0016, gPx));
    } else`)}
    ${se(tem, 13, `if (t == 13) h = fb(p * 210.0) * 0.6 + rd(p * 37.0) * 0.4; else`)}
    h = rd(p * (t == 7 ? 700.0 : t == 14 ? 1300.0 : 1400.0));
    return h;
  }`;

// Cor, rugosidade e metal do ponto; a normal ganha a trama só onde ela cabe na tela.
const fragCor = (tem) => /* glsl */`
  vec4 mA = uMA[vTipo], mB = uMB[vTipo], mC = uMC[vTipo], mD = uMD[vTipo];
  int tp = int(mC.x + 0.5);
  float luzAmb = clamp(vFeito.x, 0.0, 1.0), rFino = vFeito.y, rLargo = vFeito.z, rug = mA.w, met = mB.w;
  vec3 cor = mA.rgb, pq = vPm * mC.y;
  float grande = fb(vPm * 7.0), px = length(fwidth(vPm)) * mC.y, visto = 1.0 - smoothstep(0.0002, 0.0011, px); gPx = px;
  #ifdef DETALHE
    vec3 wT = pow(abs(normalize(vNm)), vec3(6.0)); wT /= wT.x + wT.y + wT.z;
    float hT = altura(tp, pq, wT);
  #else
    float hT = 0.5;
  #endif
  ${se(tem, 9, `if (tp == 9) { float v = abs(fb(pq * 5.0 + fb(pq * 9.0) * 1.6) - 0.5) * 2.0; cor = mix(mB.rgb, cor, smoothstep(0.02, 0.26, v)); cor *= 0.9 + 0.2 * fb(pq * 26.0); } else`)}
  ${se(tem, 8, `if (tp == 8) { cor = mix(cor, mB.rgb, hT * 0.75); rug += 0.12 * hT; } else`)}
  ${se(tem, 5, `if (tp == 5) { float vf = 1.0 - smoothstep(0.0007, 0.0030, px), f = mix(0.5, smoothstep(0.22, 0.78, hT), vf); cor = mix(cor * 0.5, mix(cor, mB.rgb, 0.65), f); rug = mix(rug, rug * 0.72, f); } else`)}
  ${se(tem, 4, `if (tp == 4) { cor *= 0.95 + 0.1 * grande; cor = mix(cor, cor * vec3(1.10, 0.86, 0.82), smoothstep(0.45, 0.75, fb(vPm * 23.0)) * 0.35); } else`)}
  ${se(tem, 2, `if (tp == 2) { cor = mix(cor, mB.rgb, clamp(0.30 * hT * visto + 0.9 * max(rLargo, 0.0) + 0.35 * max(rFino, 0.0) + (grande - 0.5) * 0.5, 0.0, 1.0)); } else`)}
  ${se(tem, 13, `if (tp == 13) { cor *= 0.78 + 0.44 * fb(vPm * 3.1); cor = mix(cor, mB.rgb, smoothstep(0.52, 0.72, fb(vPm * 1.7)) * 0.6); } else`)}
  ${se(tem, 6, `if (tp == 6) { rug = clamp(rug + (grande - 0.5) * 0.22 + (hT - 0.5) * 0.10, 0.03, 1.0); } else`)}
  cor *= 0.94 + 0.12 * grande;
  // Quina gasta: aparece o que está por baixo. Fresta: junta sujeira e perde brilho.
  float gasto = mC.w * smoothstep(0.30, 0.75, rFino + 0.35 * rLargo + (fb(vPm * 60.0) - 0.5) * 0.7);
  if (tp == 7) { cor = mix(cor, vec3(0.42, 0.42, 0.44), gasto); met = mix(met, 0.9, gasto); rug = mix(rug, 0.38, gasto); } else if (mC.w > 0.0) { cor = mix(cor, mix(cor, vec3(1.0), 0.35), gasto); rug = mix(rug, rug * 0.8, gasto); }
  float suj = mD.x * clamp(smoothstep(0.05, 0.6, -rFino - 0.5 * rLargo) + 0.8 * smoothstep(0.55, 0.1, luzAmb), 0.0, 1.0) * (0.55 + 0.9 * grande);
  cor = mix(cor, cor * vec3(0.42, 0.38, 0.33), clamp(suj, 0.0, 1.0)); rug = mix(rug, 0.9, clamp(suj, 0.0, 1.0) * 0.6);
  // Pintura projetada de frente (pintura.js): rosto, campinho, placa.
  if (mD.z > 0.0) { vec2 up = (vPm.xy - uPint.xy) * uPint.zw + 0.5; vec4 rs = texture2D(tPint, up) * smoothstep(0.12, 0.42, normalize(vNm).z) * step(uPintZ, vPm.z) * step(abs(up.x - 0.5), 0.5) * step(abs(up.y - 0.5), 0.5); cor = cor * (1.0 - rs.a) + rs.rgb; met *= 1.0 - 0.7 * rs.a; if (tp == 4) rug = mix(rug, 0.3, rs.a * smoothstep(0.35, 0.6, rs.r)); }
  diffuseColor.rgb = cor;`;
const FRAG_NORMAL = /* glsl */`
  #ifdef DETALHE
  if (visto > 0.0 && mC.z > 0.0) {
    vec3 tA = normalize(cross(vNm, abs(vNm.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), tB = cross(normalize(vNm), tA); const float e = 0.00035;
    float da = altura(tp, pq + tA * e * mC.y, wT) - hT, db = altura(tp, pq + tB * e * mC.y, wT) - hT;
    // Do plano da malha para o da tela, pelas derivadas da posição.
    vec3 g = (tA * da + tB * db) / e * mC.z * 0.001 * visto, dx = dFdx(vPm), dy = dFdy(vPm), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    float ax = dot(g, dx), ay = dot(g, dy); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1);
    normal = normalize(abs(dt) * normal - sign(dt) * (ax * r1 + ay * r2));
  }
  #endif`;

// mats: [{ nome, tipo, cor, cor2, rug, metal, esc, trama, gasto, sujo, pintado }], na ordem dos números da malha.
// pintura: o que vai pintado de frente (pintura.js); vale nos materiais com pintado: 1.
export function materialModelo(mats, { detalhe = true, sombra = 0.4, pintura = null, repouso = false, ...opt } = {}) {
  const v4 = () => Array.from({ length: MAX }, () => new THREE.Vector4());
  const U = { uMA: { value: v4() }, uMB: { value: v4() }, uMC: { value: v4() }, uMD: { value: v4() }, uSombraAmb: { value: sombra }, tRd: { value: ruido3() }, tPint: { value: pintura ? pinta(pintura) : semPintura() }, uPint: { value: pintura ? new THREE.Vector4(...pintura.centro, 1 / pintura.tam[0], 1 / pintura.tam[1]) : new THREE.Vector4() }, uPintZ: { value: pintura?.z ?? -1e3 }, uCabeca: { value: new THREE.Vector3(...(pintura?.cabeca || [0, 0, 0])) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, ...opt }); m.userData.U = U;
  if (detalhe) m.defines.DETALHE = ''; if (repouso) m.defines.REPOUSO = '';
  const nomes = {}, c = new THREE.Color();
  const poe = (i, q) => {
    const P = PADRAO[q.tipo] || PADRAO.liso;
    c.set(q.cor ?? 0xffffff); U.uMA.value[i].set(c.r, c.g, c.b, q.rug ?? P[0]);
    c.set(q.cor2 ?? q.cor ?? 0xffffff); U.uMB.value[i].set(c.r, c.g, c.b, q.metal ?? P[1]);
    U.uMC.value[i].set(Math.max(0, TIPOS.indexOf(q.tipo)), q.esc ?? 1, q.trama ?? P[2], q.gasto ?? 0); U.uMD.value[i].set(q.sujo ?? 0.35, 0, q.pintado ?? 0, 0);
  };
  const lista = mats.map((q) => ({ ...q })); lista.forEach((q, i) => { nomes[q.nome] = i; poe(i, q); });
  // Troca o que for dito de cada material: pinta({ camisa: { cor: 0xff0000 } }).
  m.userData.pinta = (troca) => { for (const [n, q] of Object.entries(troca)) { const i = nomes[n]; if (i === undefined) continue; Object.assign(lista[i], q); poe(i, lista[i]); } return m; };
  // Troca a pintura (nome do campeão na placa, por exemplo).
  m.userData.repinta = (p) => { U.tPint.value.dispose(); U.tPint.value = pinta({ ...pintura, ...p }); }; m.userData.tinta = U.tPint; // (a textura em uso: Pessoa troca por outra pronta ao piscar)
  const tem = new Set(mats.map((q) => Math.max(0, TIPOS.indexOf(q.tipo)))), chave = [...tem].sort((a, b) => a - b).join();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSombraAmb;' + fragPars(tem))
      .replace('#include <color_fragment>', fragCor(tem))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rug;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAG_NORMAL)
      // Luz ambiente medida no modelo; na pele, a sombra puxa para o vermelho. A fresta também
      // tira um pouco da luz direta: a sombra do sol não tem ponto para tanto detalhe.
      .replace('#include <aomap_fragment>', /* glsl */`
        vec3 aoCor = tp == 4 ? pow(vec3(luzAmb), vec3(0.72, 1.0, 1.08)) : vec3(luzAmb);
        reflectedLight.indirectDiffuse *= aoCor; reflectedLight.indirectSpecular *= clamp(pow(luzAmb, 1.4) * 1.15, 0.0, 1.0);
        float dir = mix(1.0, smoothstep(0.0, 0.7, luzAmb), uSombraAmb); reflectedLight.directDiffuse *= dir; reflectedLight.directSpecular *= dir;`);
  };
  m.customProgramCacheKey = () => 'modelo-8|' + chave + (detalhe ? 'd' : '') + (repouso ? 'r' : '');
  return m;
}

// Para quem aparece com até uns 60 pontos de altura: as cores de outro material (e as trocas dele),
// resolvidas por vértice, sem trama nem ruído. Ali o triângulo é menor que um ponto da tela, e a
// conta completa seria repetida quatro vezes para cada um.
export function materialLonge(base) {
  const { uMA, uMB, uMC } = base.userData.U, m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uMA, uMB, uMC });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aMat; uniform vec4 uMA[${MAX}], uMB[${MAX}], uMC[${MAX}]; flat varying vec3 vCorM; varying float vLuzAmb;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int iM = int(aMat.x * 255.0 + 0.5), tM = int(uMC[iM].x + 0.5); vLuzAmb = aMat.y;
        vCorM = (tM == ${TIPOS.indexOf('cabelo')} ? 0.425 * uMA[iM].rgb + 0.325 * uMB[iM].rgb : tM == ${TIPOS.indexOf('jeans')} ? mix(uMA[iM].rgb, uMB[iM].rgb, 0.12) : uMA[iM].rgb) * (1.0 - 0.18 * smoothstep(0.55, 0.1, aMat.y));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying vec3 vCorM; varying float vLuzAmb;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vCorM;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vLuzAmb; reflectedLight.directDiffuse *= 0.6 + 0.4 * smoothstep(0.0, 0.7, vLuzAmb);');
  };
  m.customProgramCacheKey = () => 'modelo-longe-1';
  return m;
}
