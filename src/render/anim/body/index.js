// Corpo do jogador: uma malha contínua com pele presa às juntas do esqueleto de
// rig.js (SkinnedMesh), uniforme pintado em canvas e tecido solto.
//
//   aparencia.js   — da ficha do jogador para números (cara, porte, uniforme)
//   shape.js       — malha: peças do corpo (uma por arquivo) e a cabeça de cada um
//   sombreador.js  — o que a placa faz com cada vértice e cada ponto
//   face.js, expressao.js — pele, olho, boca e fio; para onde olha, piscada, humor
//   atlas.js       — textura (pele, uniforme) e relevo do tecido
//   pano.js        — tecido com peso: camisa, mangas e calção calculados na placa (a grade
//                    de cada peça vem de camisa.js e calcao.js por grades.js)
//   calcado.js     — chuteira de verdade, separada da malha do corpo
//   luva.js        — luva do goleiro visto de perto, também separada
//   sombrape.js    — mancha que assenta cada pé no gramado
//   roupa/         — roupa de rua, só na vitrine: corte, malha e pintura de cada peça
//
// O esqueleto da animação não muda: os ossos da pele são as próprias juntas de
// rig.js mais alguns auxiliares (fração do ângulo nas dobras, cabeça com pivô no
// pescoço, braço com pivô no eixo da malha, mandíbula, tecido), atualizados aqui
// depois da pose (updateBody).
import * as THREE from 'three';
import { BONES, ARM_Z, BIND_A, CABECA, OMBRO_Y, WRIST_D, KNUCKLE_D, FTIP_D, bodySteps, buildHeadPart, headTemplate, joinParts, shapeHead, shapeSteps, templateSteps } from './shape.js';
import { SIZE, adiantaPintura, paintPlayer, sharedNormal } from './atlas.js';
import { bakeMask, makeMask } from './face.js';
import { centroOlho } from './cabeca.js';
import { clamp } from './geo.js';
import { makeLook, rng, teamOf } from './aparencia.js';
import { cacheKey, onCompile, sombra } from './sombreador.js';
import { face } from './expressao.js';
import { footShadowWrite } from './sombrape.js';
import * as calcado from './calcado.js';
import * as luva from './luva.js';
import { dobra, pisa } from './calcado/pisada.js';
import { DOBRA } from './calcado/forma.js';
import * as pano from './pano.js';
import { gradesPassos } from './grades.js';
import { pintaRua } from './roupa/pintura.js';
import { pregas } from './dobras.js';

// Texturas e materiais por jogador (id): reaproveitados entre partidas, para não
// acumular texturas na placa a cada partida nova.
const pool = new Map();
// hero: ampliação da textura de quem só existe na vitrine (0 = partida).
function slotFor(key, hero) {
  let s = pool.get(key);
  if (s) return s;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE * (hero || 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = hero ? 8 : 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, normalMap: sharedNormal(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, metalness: 0,
  });
  mat.userData.U = {
    uThA: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uThB: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uFace: { value: new THREE.Vector4() },   // olhar x (para a direita do jogador), olhar y, piscada, boca aberta
    uFace2: { value: new THREE.Vector4() },  // sobrancelha sobe, franze, sorriso
    uHeadR: { value: new THREE.Matrix3() }, uMask: { value: null },
    uSkin: { value: new THREE.Color() }, uHair: { value: new THREE.Color() }, uBeard: { value: new THREE.Color() }, uBrow: { value: new THREE.Color() }, uIris: { value: new THREE.Color() },
    uTraits: { value: new THREE.Vector4() }, // corado, sardas, sombra de barba feita
    uOlho: { value: new THREE.Vector4() },   // centro do olho direito (repouso) e giro da pálpebra
    uBody: { value: new THREE.Vector4() },   // suor, sujeira, lado esquerdo e direito que foram ao chão
    uPanoD: { value: null }, uPanoE: { value: null }, uPanoB: { value: new THREE.Vector3() }, uPanoT: { value: new THREE.Vector2() }, uPregas: { value: pregas() }, // tecido (pano.js, dobras.js)
  };
  mat.onBeforeCompile = onCompile;
  mat.customProgramCacheKey = cacheKey;
  s = { cv, g: cv.getContext('2d'), tex, mat, scale: hero || 1, paintKey: '', maskKey: [] };
  pool.set(key, s);
  return s;
}

// Malhas: o corpo repete entre jogadores de mesmo porte e uniforme; a cabeça é de
// cada um. A de perto fica pronta antes de alguém chegar perto (dePerto); cabem os dois
// times, e as da partida anterior são devolvidas.
const partCache = new Map(), nearGeo = [], NEAR_KEEP = 24;
const semMao = (L, lod) => !lod && !!L.gk && luva.pronta(); // (a luva de perto é outra malha)
function* partSteps(look, lod, fine) {
  const o = { lod, fine, hs: look.hs, W: look.W, b: look.b, gk: look.gk, long: look.long, low: look.low, wrist: !!look.wrist, tape: look.tape, gloves: !!look.gloves, suit: look.suit, semMao: semMao(look, lod), rua: look.rua }, key = JSON.stringify(o);
  let p = partCache.get(key);
  if (!p) { p = yield* bodySteps(o); p.fine = fine; partCache.set(key, p); if (partCache.size > 72) partCache.delete(partCache.keys().next().value); }
  return p;
}
function bodyPart(look, lod, fine) { const S = partSteps(look, lod, fine); for (;;) { const r = S.next(); if (r.done) return r.value; } }
const bodyKey = (L, lod) => [semMao(L, lod), L.hs, L.W, L.b, L.gk, L.long, L.low, !!L.wrist, L.tape, !!L.gloves, L.suit].join('|') + (L.rua ? JSON.stringify(L.rua) : '');
const headKey = (L) => [L.seed, L.hairStyle, L.beardStyle, !!L.band].join('|') + (L.rua ? `|${L.chapeu}|${L.oculos}` : '');
const faceKey = (L) => JSON.stringify([L.faceW, L.ears]);
// Moldes de cabeça da vitrine: mudar só o rosto reescreve posição e normal no lugar.
const heads = new Map();
function headMold(L, q) {
  const key = headKey(L) + q; let T = heads.get(key);
  if (!T) { T = headTemplate(L, q); heads.set(key, T); if (heads.size > 4) heads.delete(heads.keys().next().value); }
  return T;
}
// st.geo[lod] = { g, body, head, face, at, T }
function geometry(st, lod, pronta) {
  const L = st.look, q = lod ? 0 : st.hero > 1 ? 1 : 0.5, body = bodyKey(L, lod), head = headKey(L), face = faceKey(L), old = st.geo[lod];
  if (old && old.body === body && old.head === head) {
    if (old.face === face) return old.g;
    if (old.T) {
      const A = old.g.attributes.position, B = old.g.attributes.normal;
      shapeHead(old.T, L, A.array, B.array, old.at); old.face = face;
      for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(old.at * 3, old.T.n * 3); a.needsUpdate = true; }
      return old.g;
    }
  }
  if (old) old.g.dispose();
  const b = bodyPart(L, lod, st.hero > 1); let T = null, H;
  if (st.hero) { T = headMold(L, q); H = { ...T, P: new Float32Array(T.n * 3), N: new Float32Array(T.n * 3) }; shapeHead(T, L, H.P, H.N); } else H = pronta || buildHeadPart(L, q);
  st.geo[lod] = { g: joinParts([b, H], !lod), luva: semMao(L, lod), body, head, face, at: b.P.length / 3, T };
  if (!lod && !st.hero) {
    nearGeo.push(st);
    for (let i = 0; nearGeo.length > NEAR_KEEP && i < nearGeo.length; i++) { const o = nearGeo[i]; if (o === st || o.lod === 0) continue; if (o.geo[0]) { o.geo[0].g.dispose(); o.geo[0] = null; } o.perto = false; nearGeo.splice(i--, 1); }
  }
  return st.geo[lod].g;
}

// Malha de perto e pelos do rosto, na partida: uns 30 ms por jogador, montados aos pedaços
// na folga dos quadros. Quem já está perto da câmera passa na frente, com uma fatia maior;
// enquanto a dele não fica pronta, vale a malha simples.
const fila = [], FATIA = 2, PRESSA = 9, DIANTE = 14; let bomba = 0, nivel = 'high';
function* dePerto(st) {
  const L = st.look;
  if (pano.NIVEL[nivel]) yield* gradesPassos(L); // (a roupa dele, antes de a câmera chegar)
  yield* partSteps(L, 0, false); yield;
  yield* pelos(st);
  const T = yield* templateSteps(L, 0.5); yield;
  const H = { ...T, P: new Float32Array(T.n * 3), N: new Float32Array(T.n * 3) }; yield* shapeSteps(T, L, H.P, H.N); yield;
  geometry(st, 0, H);
}
// Quem está no banco: o que a entrada dele pediria num quadro só (uns 40 ms) fica pronto depois
// dos que estão em campo. reservas: [{ who (ficha, docs/contrato.md), kit }].
function* noBanco(L) {
  yield* partSteps(L, 1, false); yield; yield* adiantaPintura(L); yield;
  if (pano.NIVEL[nivel]) yield* gradesPassos(L);
  yield* calcado.prepara(L.bootDesign | 0, 0);
}
export function benchBodies(reservas) {
  for (let i = fila.length - 1; i >= 0; i--) if (fila[i].banco) fila.splice(i, 1);
  for (const { who, kit } of reservas) fila.push({ st: {}, S: noBanco(makeLook(who, kit && kit.name, who.pos === 'GOL')), d: Infinity, banco: true });
}
// Já, sem fatiar: quem aparece de perto no primeiro quadro (a entrada em campo).
export function nearNow(views) {
  for (const { bodyState: st } of views) { const i = fila.findIndex((f) => f.st === st); if (i < 0) continue; while (!fila[i].S.next().done); st.perto = true; fila.splice(i, 1); }
}
function prepara(st) {
  st.perto = false; const i = fila.findIndex((f) => f.st === st), f = { st, S: dePerto(st), d: Infinity };
  if (i < 0) fila.push(f); else fila[i] = f;
}
function anda(t) {
  if (!fila.length || t - bomba < 4) return; // (uma vez por quadro)
  let fim = 0;
  do {
    let f = fila[0]; for (const o of fila) if (o.d < f.d) f = o;
    fim = fim || t + (f.d < DIANTE ? PRESSA : FATIA);
    if (f.S.next().done) { f.st.perto = true; fila.splice(fila.indexOf(f), 1); }
  } while (fila.length && now() < fim);
  bomba = now();
}

// ActorFX (render/env/actorfx.js) reconhece um boneco por ter 5 ou mais malhas
// com sombra; o corpo novo é uma malha só. Marcadores invisíveis mantêm o
// reconhecimento (sombra de contato e contorno) sem custo de desenho.
const EMPTY = new THREE.BufferGeometry();
const MARK_MAT = new THREE.MeshBasicMaterial({ visible: false });

// Distância de troca para a malha simples, por qualidade (m da câmera). Na
// câmera normal do jogo (36 a 84 m) todos ficam na simples, sem troca no meio do
// lance; repetição e closes (até ~30 m) usam a cheia.
// Exportado para medir pelo console (ex.: LOD_DIST.high = 999 força a malha cheia).
export const LOD_DIST = { low: 16, medium: 24, high: 31 };

// Alturas do esqueleto de cima pelo tronco (ombros, cabeça) e inversas dos ossos, na
// pose em que a malha foi modelada: braços abertos, com a mesma fração de ângulo que
// updateBody dá a cada auxiliar. Pode ser chamado com o boneco em cena (mudar a
// altura não interrompe a pose).
function bindBones(v, st, skeleton) {
  const B = st.B, COSTAS = st.COSTAS, hs = st.look.hs, now = st.rest.map(([o]) => [o.position.clone(), o.quaternion.clone()]);
  for (const [o, p, q] of st.rest) { o.position.copy(p); o.quaternion.copy(q); }
  for (const n of ['cn', 'knh', 'elh']) B[n + 'L'].scale.set(1, 1, 1), B[n + 'R'].scale.set(1, 1, 1); // (esticam com a pose)
  B.head.scale.setScalar(1);
  const tall = [[v.torax, COSTAS], [v.spine, -COSTAS], [B.meio, COSTAS], [v.armL.shoulder, OMBRO_Y], [v.armR.shoulder, OMBRO_Y], [v.head, 0.72], [B.neck, 0.605], [B.head, 0.605], [B.shL, OMBRO_Y], [B.shR, OMBRO_Y], [B.clavL, OMBRO_Y], [B.clavR, OMBRO_Y], [B.dltL, OMBRO_Y], [B.dltR, OMBRO_Y], [B.bck, 0.4]];
  const up = () => { for (const [o, y] of tall) o.position.y = y * hs; B.jaw.position.y = 0.055 * hs - 0.025; };
  up();
  for (const [s, sg] of [['L', 1], ['R', -1]]) for (const [n, f] of [['sh', 1], ['dlt', 0.75], ['clav', 0.5]]) B[n + s].rotation.set(sg * BIND_A * f, 0, 0);
  v.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(v.root.matrixWorld).invert();
  skeleton.bones.forEach((b, i) => skeleton.boneInverses[i].multiplyMatrices(inv, b.matrixWorld).invert());
  st.rest.forEach(([o], i) => { o.position.copy(now[i][0]); o.quaternion.copy(now[i][1]); });
  up(); B.head.scale.setScalar(CABECA);
}

// Monta o corpo sobre o esqueleto já criado em v (rig.js: body, spine, head, braços, pernas).
// dims: { THIGH, SHIN, LOMB, COSTAS }. player: opcional (atributos, número, nome).
export function buildBody(v, kit, isGK, id, player, dims) {
  const look = makeLook(player || { id, slot: id % 11 }, kit && kit.name, isGK);
  const st = v.bodyState = {
    look, kit, gol: !!isGK, gk: look.gk, dirty: true, COSTAS: dims.COSTAS, // gol: a posição; gk: está vestido de goleiro
    lod: 1, geo: [null, null], hero: (player && player.hero) || 0, pano: null, helpers: [], copies: [], player: player || null, THIGH: dims.THIGH,
    // rosto: olhar, piscada, expressão (valores suavizados) e sorteio próprio
    gaze: [0, 0], sac: [0, 0], sacT: 1, blinkT: 1 + (look.seed % 300) / 100, blink: 0, face: [0, 0, 0, 0], rnd: rng(look.seed ^ 0x5bd1e995),
    dirt: 0, lama: [0, 0], sweat: 0, t: 0,
  };

  const hs = look.hs;

  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
  const B = {};
  B.body = v.body; B.lomb = v.lomb; B.spine = v.spine;
  B.waist = bone(v.body, 0, dims.LOMB, 0); B.meio = bone(v.lomb, 0, dims.COSTAS * hs, 0);
  B.neck = bone(v.spine, -0.01, 0.605 * hs, 0);
  B.head = bone(v.spine, -0.01, 0.605 * hs, 0);
  // Mandíbula: pivô perto da orelha (a boca abre sem mexer o resto da cabeça).
  B.jaw = bone(B.head, 0.012, 0.055 * hs - 0.025, 0);
  for (const [s, arm, leg] of [['L', v.armL, v.legL], ['R', v.armR, v.legR]]) {
    const sg = s === 'L' ? -1 : 1;
    // Braço da pele: cópia do ombro e do cotovelo com o pivô no eixo da malha (ARM_Z).
    const sh = B['sh' + s] = bone(v.spine, 0, OMBRO_Y * hs, sg * ARM_Z);
    B['el' + s] = bone(sh, 0, -0.28, 0);
    B['clav' + s] = bone(v.spine, 0, OMBRO_Y * hs, sg * ARM_Z);
    B['dlt' + s] = bone(v.spine, 0, OMBRO_Y * hs, sg * ARM_Z);
    B['elh' + s] = bone(sh, 0, -0.28, 0);
    B['hip' + s] = leg.hip; B['kn' + s] = leg.knee; B['an' + s] = leg.ankle;
    B['hiph' + s] = bone(v.body, 0, 0, sg * 0.1);
    B['knh' + s] = bone(leg.hip, 0, -dims.THIGH, 0);
    B['anh' + s] = bone(leg.knee, 0, DOBRA.y - dims.SHIN, 0);
    B['cn' + s] = bone(leg.knee, 0, 0, 0); // canela da malha: mira a boca do cano (calcado/pisada.js)
    B['slv' + s] = bone(sh, 0, 0, 0);
    B['sho' + s] = bone(leg.hip, 0, 0, 0);
    st.copies.push([sh, arm.shoulder], [B['el' + s], arm.elbow]);
    // Pulso e dedos (escritos direto pela animação, gestures/reach.js): arm.hand = [mão, base, ponta].
    B['ha' + s] = bone(B['el' + s], 0, 0.28 - WRIST_D, 0);
    B['fg' + s] = bone(B['ha' + s], 0, WRIST_D - KNUCKLE_D, -0.003 * sg);
    B['ft' + s] = bone(B['fg' + s], 0, KNUCKLE_D - FTIP_D, -0.007 * sg);
    arm.hand = [B['ha' + s], B['fg' + s], B['ft' + s]];
    arm.skin = [sh, B['el' + s]]; // braço da malha (o eixo dela fica em ARM_Z, para dentro da junta)
  }
  B.hem = bone(v.body, 0, 0.33, 0);
  B.bck = bone(v.spine, -0.05, 0.4 * hs, 0);
  const bones = BONES.map((n) => B[n]);

  // Fração do ângulo: [auxiliar, junta, fração].
  st.helpers = [[B.waist, v.lomb, 0.5], [B.meio, v.torax, 0.5], [B.neck, v.head, 0.5],
    [B.clavL, v.armL.shoulder, 0.5], [B.clavR, v.armR.shoulder, 0.5], [B.dltL, v.armL.shoulder, 0.75], [B.dltR, v.armR.shoulder, 0.75],
    [B.elhL, v.armL.elbow, 0.5], [B.elhR, v.armR.elbow, 0.5], [B.hiphL, v.legL.hip, 0.5], [B.hiphR, v.legR.hip, 0.5],
    [B.knhL, v.legL.knee, 0.5], [B.knhR, v.legR.knee, 0.5]];
  st.headB = B.head; st.jaw = B.jaw;
  st.lift = [[v.armL.shoulder, B.clavL, B.dltL, -1], [v.armR.shoulder, B.clavR, B.dltR, 1]];

  // Tudo que a animação gira ou desloca, parado: é nessa pose que os ossos são presos.
  st.B = B; st.rest = [];
  v.root.traverse((o) => { if (o !== v.root) st.rest.push([o, o.position.clone(), o.quaternion.clone()]); });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  bindBones(v, st, skeleton);

  const slot = slotFor(player && Number.isFinite(player.id) ? player.id : id, st.hero);
  st.slot = slot;
  // Valores do rosto e do corpo deste jogador (o material é reaproveitado entre partidas).
  const U = slot.mat.userData.U;
  st.U = U;
  faceColors(st);
  U.uFace.value.set(0, 0, 0, 0); U.uFace2.value.set(0, 0, 0, 0); U.uBody.value.set(0, 0, 0, 0); U.uPanoB.value.set(0, 0, 0);
  // Na partida nasce na malha simples; a de perto vem quando a câmera chega.
  const mesh = new THREE.SkinnedMesh(geometry(st, st.hero ? 0 : 1), slot.mat);
  mesh.castShadow = true;
  mesh.customDepthMaterial = slot.sombra || (slot.sombra = sombra(U)); // a sombra também veste o pano
  mesh.userData.kit = 'corpo';
  mesh.bind(skeleton, new THREE.Matrix4());
  v.bodyMesh = mesh;
  setLod(v, st, st.hero ? 0 : 1);
  // Esfera de recorte folgada: a pose pode levar o corpo longe da raiz (mergulho, carrinho).
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.0);
  mesh.onBeforeRender = (r, s, cam) => {
    (s.userData.cam || (s.userData.cam = new THREE.Vector3())).setFromMatrixPosition(cam.matrixWorld);
    if (st.dirty) paint(st);
  };
  v.root.add(mesh);
  v.bodyMesh = mesh;
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(EMPTY, MARK_MAT); m.castShadow = true; m.visible = false; v.root.add(m); }
  calcado.calca(v, st); luva.calca(v, st);
  if (!st.hero) { prepara(st); if (!quente && id % 11 === 9) { quente = true; st.frio = 4; } }
}
// O sombreador de perto fica pronto na entrada, não no close do primeiro gol: um boneco passa um
// dos primeiros quadros com ele, sem pintar nada (o terceiro: antes falta o contorno de actorfx.js).
let quente = false;
function esquenta(v, st) {
  if (--st.frio > 1) return; const m = st.slot.mat, vai = st.frio === 1;
  if (vai) delete m.defines.BODY_LEVE; else if (st.lod === 1) m.defines.BODY_LEVE = '';
  m.needsUpdate = true; m.colorWrite = m.depthWrite = !vai; v.bodyMesh.frustumCulled = !vai;
}
// O arquivo da luva chegou depois do goleiro.
luva.chega((v) => { const st = v.bodyState; if (!st.gk) return; if (!st.hero) { prepara(st); setLod(v, st, 1); } else v.bodyMesh.geometry = geometry(st, st.lod); luva.calca(v, st); });

function faceColors(st) {
  const L = st.look, U = st.U, lin = (u, c) => U[u].value.setHex(c);
  lin('uIris', L.eyes); lin('uSkin', L.skin); lin('uHair', L.hair); lin('uBeard', L.beardColor); lin('uBrow', L.brow); U.uBrow.value.multiplyScalar(0.8);
  U.uTraits.value.set(L.flush, L.freckles, L.beardStyle === 'nada' ? 0.35 : 0.8, 0); centroOlho(L, U.uOlho.value);
  U.uMask.value = st.slot.mask || null;
}
// Máscara de pelos do rosto: só quem é visto de perto tem.
const maskKey = (L) => [L.hairStyle, L.beardStyle, L.browStyle + L.browW];
function mask(st) {
  const L = st.look, S = st.slot, key = maskKey(L);
  if (!S.mask) { S.mask = makeMask(); S.maskKey = []; }
  if (key.some((k, i) => k !== S.maskKey[i])) { bakeMask(S.mask, L, key.map((k, i) => k !== S.maskKey[i])); S.maskKey = key; }
  st.U.uMask.value = S.mask;
}
// O mesmo, um pelo por vez (cabelo, barba, sobrancelha).
function* pelos(st, L = st.look) {
  const S = st.slot, key = maskKey(L); if (!S.mask) { S.mask = makeMask(); S.maskKey = []; }
  for (let i = 0; i < 3; i++) if (S.maskKey[i] !== key[i]) { const um = key.map((k, j) => j === i); for (let a = 0; a < 1; a += 0.0625) { bakeMask(S.mask, L, um, a, a + 0.0625); yield; } S.maskKey[i] = key[i]; }
}

function paint(st) {
  const L = st.look, k = st.kit || {};
  // Nome nas costas e braçadeira de capitão, se o time tiver os dados.
  const team = teamOf(k), slotN = st.player && Number.isFinite(st.player.slot) ? st.player.slot : -1;
  L.name = st.player && typeof st.player.name === 'string' ? st.player.name : team && team.names && slotN >= 0 ? team.names[slotN] || null : null;
  L.captain = !!(team && slotN >= 0 && team.captain === slotN && !st.gk);
  const key = JSON.stringify(L.rua ? [L.roupa, L.name, L.num] : [k.shirt, k.shorts, k.socks, k.gk, k.gkShorts, k.p2, k.trim, k.num, k.pattern, k.crest, st.gk, st.hero ? [L.band, L.wrist, L.tape, L.gloves, L.long, L.low, L.suit] : L.src, L.num, L.name, L.captain]);
  st.dirty = false;
  if (st.slot.paintKey === key) return;
  L.gk = st.gk;
  if (L.rua) st.slot.rua = pintaRua(st.slot.g, L, st.slot.scale, st.slot.rua); else paintPlayer(st.slot.g, k, L, st.slot.scale);
  relevo(st.slot, L.rua ? st.slot.rua : null);
  st.slot.paintKey = key;
  st.slot.tex.needsUpdate = true;
}

// Roupa de rua traz relevo próprio (com aspereza e metal) e a variante do sombreador que o lê.
function relevo(slot, tex) {
  const m = slot.mat; if (('BODY_RUA' in m.defines) === !!tex) return;
  if (tex) m.defines.BODY_RUA = ''; else delete m.defines.BODY_RUA;
  m.normalMap = tex || sharedNormal(); m.needsUpdate = true;
}

// Troca o uniforme em tempo real (repinta a textura do jogador no próximo quadro).
export function setBodyKit(v, kit, isGK) {
  const st = v.bodyState;
  if (!st || !kit) return;
  const gk = !!isGK && !st.look.rua, gkChanged = st.gk !== gk;
  st.kit = kit; st.gol = !!isGK; st.gk = gk; st.dirty = true;
  if (gkChanged) {
    // Goleiro tem manga longa e luvas: outra geometria.
    st.look.gk = st.gk;
    if (!st.hero) { prepara(st); setLod(v, st, 1); } else v.bodyMesh.geometry = geometry(st, st.lod);
    pano.troca(st);
  }
  luva.calca(v, st);
}

// Prepara aos pedaços o que setBodyLook vai usar, para a troca caber na folga de
// vários quadros. masks: também os pelos, só para boneco que não está na tela.
export function* warmBody(v, player, masks) {
  const st = v.bodyState, L = makeLook(player, st.kit && st.kit.name, st.gol);
  yield* partSteps(L, 0, st.hero > 1);
  headMold(L, st.hero > 1 ? 1 : 0.5); yield;
  yield* calcado.prepara(L.bootDesign | 0, st.hero);
  if (masks) yield* pelos(st, L);
}

// Troca a aparência (e a altura) sem refazer o boneco: a pose continua de onde estava.
export function setBodyLook(v, player) {
  const st = v.bodyState, hs = st.look.hs;
  st.player = player;
  st.look = makeLook(player, st.kit && st.kit.name, st.gol); st.gk = st.look.gk;
  if (st.look.hs !== hs) bindBones(v, st, v.bodyMesh.skeleton);
  // Troca de jogador na partida: volta à malha simples, e a de perto entra na fila.
  if (!st.hero) { prepara(st); setLod(v, st, 1); } else v.bodyMesh.geometry = geometry(st, st.lod);
  faceColors(st);
  if (st.lod === 0) mask(st);
  st.dirty = true;
  pano.troca(st);
  calcado.calca(v, st); luva.calca(v, st);
}

// Boneco que saiu de campo (troca de jogador, partida nova): devolve à placa o que é só dele. A
// textura e o material são da vaga (slotFor), que já é do próximo: por isso, antes de fazer o outro.
export function retireBody(v) {
  const st = v.bodyState; if (!st) return;
  for (const l of [nearGeo, fila]) { const i = l.findIndex((o) => o === st || o.st === st); if (i >= 0) l.splice(i, 1); }
  for (const G of st.geo) if (G) G.g.dispose();
  st.geo = [null, null]; v.bodyMesh.skeleton.dispose();
  pano.solta(st); calcado.descalca(v, st); luva.solta(v, st);
}

// Devolve à placa a malha, a textura e o material de um boneco que não volta mais.
export function disposeBody(v) {
  const st = v.bodyState;
  for (const [k, s] of pool) if (s === st.slot) { s.tex.dispose(); s.mat.dispose(); if (s.sombra) s.sombra.dispose(); if (s.rua) s.rua.dispose(); if (s.mask) s.mask.dispose(); pool.delete(k); }
  for (const G of st.geo) if (G) G.g.dispose();
  if (st.hero) { heads.clear(); for (const [k, p] of partCache) if (p.fine) partCache.delete(k); }
  v.bodyMesh.skeleton.dispose();
  pano.solta(st);
  calcado.descalca(v, st); luva.solta(v, st);
}

const QI = new THREE.Quaternion(), CB = Math.cos(BIND_A);
const now = () => performance.now();
// Giro da cabeça no mundo, para o olho e a pele do sombreador.
const U0 = (v, st) => { v.root.updateMatrixWorld(); st.U.uHeadR.value.setFromMatrix4(st.headB.matrixWorld); };

// Troca o nível de detalhe: malha e variante do sombreador (longe: sem rosto,
// menos uniformes por jogador para enviar a cada quadro).
function setLod(v, st, lod) {
  st.lod = lod;
  v.bodyMesh.geometry = geometry(st, lod);
  if (lod === 0) mask(st);
  luva.mostra(st);
  const m = st.slot.mat, leve = lod === 1;
  if (!m.defines) m.defines = {};
  if (('BODY_LEVE' in m.defines) !== leve) {
    if (leve) m.defines.BODY_LEVE = ''; else delete m.defines.BODY_LEVE; // mantém STANDARD
    m.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4();

// Cápsulas das coxas (quadril → joelho) e o "para cima" do corpo, no referencial
// da raiz (o mesmo dos vértices depois da pele): o sombreador empurra o tecido para fora delas.
function thighs(v, st) {
  const U = st.U, legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    _m.multiplyMatrices(v.body.matrix, legs[i].hip.matrix);
    U.uThA.value[i].setFromMatrixPosition(_m);
    U.uThB.value[i].set(0, -st.THIGH, 0).applyMatrix4(_m);
  }
  const e = v.body.matrix.elements;
  U.uUp.value.set(e[4], e[5], e[6]).normalize();
}

// Depois da pose (poseRig + groundBoots): ossos auxiliares, tecido, rosto e nível de detalhe.
// ball (opcional): para onde os olhos olham.
export function updateBody(v, dt, ball) {
  const st = v.bodyState;
  if (!st) return;
  st.headB.quaternion.copy(v.head.quaternion);
  pisa(v, st); // a ponta da chuteira deita no chão (mexe na perna: vem antes dos auxiliares)
  for (const [b, j] of st.copies) b.quaternion.copy(j.quaternion);
  for (const [h, j, f] of st.helpers) h.quaternion.slerpQuaternions(QI, j.quaternion, f);
  dobra(v, st);
  // Braço acima da horizontal: clavícula e deltoide sobem e entram, como o ombro de
  // verdade; sem isso a axila vira um degrau. Braço caído (dn): o deltoide assenta,
  // senão o alto do ombro fica com um calombo.
  for (const [arm, clav, dlt, sg] of st.lift) {
    const q = arm.quaternion, c = 1 - 2 * (q.x * q.x + q.z * q.z), up = clamp(0.1 - c, 0, 1), dn = clamp((c - CB) / (1 - CB), 0, 1), y = OMBRO_Y * st.look.hs;
    clav.position.set(0.5 * arm.position.x, y + 0.03 * up - 0.010 * dn, sg * (ARM_Z - 0.036 * up)); dlt.position.set(0.8 * arm.position.x, y + 0.016 * up - 0.021 * dn, sg * (ARM_Z - 0.02 * up - 0.004 * dn));
  }
  if (st.dirty) paint(st);

  // Nível de detalhe pela distância à câmera do último quadro desenhado.
  const stage = v.root.parent && v.root.parent.userData && v.root.parent.userData.stage;
  const q = stage && typeof stage.quality === 'function' ? stage.quality() : 'high'; if (!st.hero) nivel = q;
  const D = LOD_DIST[q] || LOD_DIST.high;
  let dCam = 0;
  const cam = v.root.parent && v.root.parent.userData.cam; // onde a câmera desta cena estava
  if (st.hero) U0(v, st); else if (cam) {
    dCam = cam.distanceTo(v.root.position);
    const lod = st.lod ? (dCam < D - 2 ? 0 : 1) : (dCam > D + 2 ? 1 : 0);
    if (lod !== st.lod) {
      if (lod || st.perto) setLod(v, st, lod);
      else { const f = fila.find((o) => o.st === st); if (f) f.d = dCam; else prepara(st); }
    }
    if (st.lod === 0) U0(v, st);
  }

  if (st.frio) esquenta(v, st);
  if (!st.hero) anda(now());

  thighs(v, st);
  footShadowWrite(v);
  calcado.segue(v, st, dt);
  const p = v.p || {}, U = st.U;
  // Sujeira: quem desliza ou cai marca o lado que ficou embaixo; suor: cansaço e refletor à noite.
  if (dt > 0 && (p.action === 'slide' || p.downT > 0 || (st.gk && p.action === 'dive'))) {
    const e = v.spine.matrixWorld.elements, lado = e[9], k = dt * 0.45 * clamp((0.85 - e[13]) / 0.3, 0, 1); // (altura da coluna: no ar não suja)
    st.dirt = Math.min(1, st.dirt + k * 0.5); st.lama[0] = Math.min(1, st.lama[0] + k * Math.max(0, lado)); st.lama[1] = Math.min(1, st.lama[1] + k * Math.max(0, -lado));
  }
  const night = stage && typeof stage.timeOfDay === 'function' && stage.timeOfDay() === 'night';
  const sweat = clamp((night ? 0.45 : 0.15) + (p.stamina == null ? 0 : (1 - p.stamina) * 0.7), 0, 0.9);
  U.uBody.value.set(sweat, st.dirt, st.lama[0], st.lama[1]);
  // Rosto: só de perto (a variante de longe do sombreador nem desenha os olhos).
  if (dt > 0 && st.lod === 0) face(v, st, dt, ball);

  pano.segue(v, st, dt, q);
}
