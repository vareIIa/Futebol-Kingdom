// Esqueleto e poses das pessoas dos modelos (torcida, reservas, técnico, repórter).
//
// A pose diz onde estão as mãos e para onde apontam as pernas; o cotovelo e o joelho saem da conta.
// Medidas em metros, no corpo de 1,78 m, com x para a esquerda da pessoa, y para cima e z para a frente.
// Mãos: a partir do meio dos ombros, no eixo do peito. Assim a mesma pose serve a qualquer modelo.
import * as THREE from 'three';

const lados = (n, pai, junta) => [['E', 1], ['D', -1]].map(([l, s]) => ({ nome: n + l, pai: /^(peito|quadril)$/.test(pai) ? pai : pai + l, junta, lado: s }));
const E = [lados('clav', 'peito', 'clav'), lados('braco', 'clav', 'braco'), lados('anteb', 'braco', 'anteb'), lados('mao', 'anteb', 'mao'), lados('coxa', 'quadril', 'coxa'), lados('perna', 'coxa', 'perna'), lados('pe', 'perna', 'pe')];
// Pais sempre antes dos filhos.
export const OSSOS = [{ nome: 'quadril', pai: null, junta: 'quadril' }, { nome: 'coluna', pai: 'quadril', junta: 'coluna' }, { nome: 'peito', pai: 'coluna', junta: 'peito' }, { nome: 'pescoco', pai: 'peito', junta: 'pescoco' }, { nome: 'cabeca', pai: 'pescoco', junta: 'cabeca' }, ...E.flat()];

// Malha com ossos próprios. O esqueleto guarda as medidas de repouso para posa().
export function boneco(geo, mat, ossos) {
  const m = new THREE.SkinnedMesh(geo, mat), B = {}, lista = ossos.map((o) => { const b = new THREE.Bone(); b.name = o.nome; B[o.nome] = b; const p = o.pai ? ossos.find((q) => q.nome === o.pai).p : [0, 0, 0]; b.position.set(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]); if (o.pai) B[o.pai].add(b); return b; });
  m.add(B.quadril); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(lista)); m.frustumCulled = false;
  const R = Object.fromEntries(ossos.map((o) => [o.nome, new THREE.Vector3(...o.p)])), len = (a, b) => R[a].distanceTo(R[b]), braco = len('bracoE', 'antebE') + len('antebE', 'maoE'), perna = len('coxaE', 'pernaE') + len('pernaE', 'peE');
  m.userData.esq = { B, R, eb: braco / 0.505, ep: perna / 0.81, alto: R.cabeca.y / 1.57 }; return m;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), W = {}, X = {};
for (const o of OSSOS) { W[o.nome] = new THREE.Quaternion(); X[o.nome] = new THREE.Vector3(); }

// pose: { y (altura do quadril; null = em pé), z, quadril, coluna, peito, pescoco, cabeca: [frente, lado, giro],
//         ombro: [sobe, frente], maoE, maoD: [x, y, z], cotE, cotD: para onde o cotovelo aponta, dedoE, dedoD: direção da mão,
//         coxaE, coxaD, pernaE, pernaD: direções, ponta: giro do pé }. Só E dito = os dois lados iguais.
export function posa(m, p) {
  const { B, R, eb, alto } = m.userData.esq, par = (k, l, pad) => { const v = p[k + l] ?? (l === 'D' && p[k + 'E'] ? [-p[k + 'E'][0], p[k + 'E'][1], p[k + 'E'][2]] : null); return v ?? pad; };
  const gira = (n, pai, r) => { _q.setFromEuler(_e.set(r?.[0] || 0, r?.[2] || 0, r?.[1] || 0, 'YXZ')); W[n].copy(pai ? W[pai] : _q); if (pai) W[n].multiply(_q); B[n].quaternion.copy(_q); };
  const lugar = (n, pai) => X[n].subVectors(R[n], R[pai]).applyQuaternion(W[pai]).add(X[pai]);
  X.quadril.set(0, p.y == null ? R.quadril.y : p.y * alto, R.quadril.z + (p.z || 0)); B.quadril.position.copy(X.quadril); gira('quadril', null, p.quadril);
  for (const [n, pai] of [['coluna', 'quadril'], ['peito', 'coluna'], ['pescoco', 'peito'], ['cabeca', 'pescoco']]) { lugar(n, pai); gira(n, pai, p[n]); }
  // Vira o osso para a direção dada (no mundo do corpo), com o menor giro possível a partir do pai.
  const aponta = (n, pai, filho, dir) => { _a.subVectors(filho, R[n]).normalize().applyQuaternion(W[pai]); _b.copy(dir).normalize(); W[n].setFromUnitVectors(_a, _b).multiply(W[pai]); B[n].quaternion.copy(W[pai]).invert().multiply(W[n]); };
  for (const l of ['E', 'D']) {
    const s = l === 'E' ? 1 : -1, om0 = p['ombro' + l] || p.ombro || [0, 0], my = par('mao', l, [0, -0.53, 0])[1], om = [om0[0] - 0.13 * Math.max(0, Math.min(1, (0.1 - my) / 0.4)), om0[1]], // braço para baixo, ombro desce junto
      c = 'clav' + l, br = 'braco' + l, an = 'anteb' + l, mo = 'mao' + l; lugar(c, 'peito'); gira(c, 'peito', [0, s * om[0], -s * om[1]]);
    lugar(br, c); const mao = par('mao', l, [s * 0.24, -0.53, 0.02]), cot = par('cot', l, [s * 0.35, -0.2, -1]);
    // Dois ossos: a mão vai ao ponto pedido e o cotovelo dobra para o lado dito.
    _c.addVectors(X.bracoE, X.bracoD); const meio = _p.addVectors(R.bracoE, R.bracoD).multiplyScalar(0.5).sub(R.peito).applyQuaternion(W.peito).add(X.peito), T = _d.set(mao[0], mao[1], mao[2]).multiplyScalar(eb).applyQuaternion(W.peito).add(meio);
    const L1 = R[br].distanceTo(R[an]), L2 = R[an].distanceTo(R[mo]), v = _a.subVectors(T, X[br]), D = Math.min(v.length(), (L1 + L2) * 0.995), u = v.clone().normalize(), k = Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)));
    const pol = new THREE.Vector3(...cot).applyQuaternion(W.peito); pol.addScaledVector(u, -pol.dot(u)).normalize(); const cotovelo = u.clone().multiplyScalar(L1 * k).addScaledVector(pol, L1 * Math.sqrt(1 - k * k)), alvo = u.clone().multiplyScalar(D);
    aponta(br, c, R[an], cotovelo); lugar(an, br); aponta(an, br, R[mo], alvo.sub(cotovelo)); lugar(mo, an);
    const dd = par('dedo', l, null), dw = dd ? dd[3] ?? 1 : 0; gira(mo, an, null); // sem direção pedida, a mão segue o antebraço (dedo[3]: o quanto ela obedece)
    if (dw > 0) { _q2.copy(W[mo]); _p.copy(R[mo]).multiplyScalar(2).sub(R[an]); aponta(mo, an, _p, new THREE.Vector3(dd[0], dd[1], dd[2]).applyQuaternion(W.peito)); if (dw < 1) { W[mo].slerp(_q2, 1 - dw); B[mo].quaternion.copy(W[an]).invert().multiply(W[mo]); } }
    const cx = 'coxa' + l, pe = 'perna' + l, pp = 'pe' + l; lugar(cx, 'quadril'); aponta(cx, 'quadril', R[pe], new THREE.Vector3(...par('coxa', l, [s * 0.1, -1, 0.01]))); lugar(pe, cx); aponta(pe, cx, R[pp], new THREE.Vector3(...par('perna', l, [s * 0.05, -1, -0.03]))); lugar(pp, pe);
    W[pp].setFromEuler(_e.set(0, s * (p.ponta ?? 0.12), 0)); B[pp].quaternion.copy(W[pe]).invert().multiply(W[pp]);
  }
  m.updateMatrixWorld(true); return m;
}
// ---------- mistura ----------
// Pose com tudo dito dos dois lados: duas assim se misturam número a número (mistura).
const PADRAO = { ombroE: [0, 0], maoE: [0.24, -0.53, 0.02], cotE: [0.35, -0.2, -1], dedoE: [0.03, -1, 0.16, 0], coxaE: [0.1, -1, 0.01], pernaE: [0.05, -1, -0.03] }, GIROS = ['quadril', 'coluna', 'peito', 'pescoco', 'cabeca'];
export function completa(p) {
  const o = { y: p.y ?? null, z: p.z || 0, ponta: p.ponta ?? 0.12 }; for (const k of GIROS) o[k] = p[k] ? [...p[k]] : [0, 0, 0];
  for (const k of Object.keys(PADRAO)) { const n = k.slice(0, -1), e = p[k] ?? (n === 'ombro' ? p.ombro : null), d = p[n + 'D'] ?? (n === 'ombro' ? p.ombro : null), b = PADRAO[k], vira = (v) => (n === 'ombro' ? [...v] : [-v[0], ...v.slice(1)]), dita = (v) => (n === 'dedo' && v.length < 4 ? [...v, 1] : [...v]); o[k] = dita(e ?? b); o[n + 'D'] = d ? dita(d) : dita(vira(e ?? b)); }
  return o;
}
export function mistura(a, b, k, o = {}) { for (const n in b) { const x = a[n], y = b[n]; if (Array.isArray(y)) { const q = o[n] || (o[n] = []); for (let i = 0; i < y.length; i++) q[i] = x[i] + (y[i] - x[i]) * k; } else o[n] = x == null || y == null ? y : x + (y - x) * k; } return o; }

// ---------- gente parada numa malha só ----------
// lista: [{ m: modelo com esqueleto, nivel, pose, troca: { material do modelo: número na tabela nova }, lugar: Matrix4 }].
// Devolve uma geometria com todo mundo já posado; use materialModelo(tabela, { repouso: true }).
export function assa(lista) {
  const P = [], N = [], D = [], R = [], Q = [], I = [], v = new THREE.Vector3(), n = new THREE.Vector3(), M = new THREE.Matrix4();
  for (const { m, nivel, pose, troca, lugar } of lista) {
    const g = m.niveis[nivel], b = boneco(g, null, m.ossos); posa(b, pose); const o = P.length / 3, { position: p, normal: q, aMat: d, skinIndex: j, skinWeight: w } = g.attributes, tab = m.mats.map((x) => troca[x.nome] ?? 0), ossos = b.skeleton.bones.map((k, i) => new THREE.Matrix4().multiplyMatrices(k.matrixWorld, b.skeleton.boneInverses[i]).premultiply(lugar));
    for (let i = 0; i < p.count; i++) {
      M.elements.fill(0); for (let k = 0; k < 4; k++) { const f = w.getComponent(i, k); if (!f) continue; const e = ossos[j.getComponent(i, k)].elements; for (let c = 0; c < 16; c++) M.elements[c] += e[c] * f; }
      v.fromBufferAttribute(p, i); R.push(v.x, v.y, v.z); v.applyMatrix4(M); P.push(v.x, v.y, v.z); n.fromBufferAttribute(q, i); Q.push(n.x, n.y, n.z); n.transformDirection(M); N.push(n.x, n.y, n.z); D.push(tab[d.array[i * 4]], d.array[i * 4 + 1], d.array[i * 4 + 2], d.array[i * 4 + 3]);
    }
    for (const x of g.index.array) I.push(x + o); b.skeleton.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aRep', new THREE.Float32BufferAttribute(R, 3)); g.setAttribute('aRepN', new THREE.BufferAttribute(Int8Array.from(Q, (x) => Math.round(x * 127)), 3, true)); g.setAttribute('aMat', new THREE.BufferAttribute(Uint8Array.from(D), 4, true)); g.setIndex(I); return g;
}

// Altura do pé mais baixo na pose atual (para pôr a pessoa no chão).
export const peNoChao = (m) => Math.min(X.peE.y - m.userData.esq.R.peE.y, X.peD.y - m.userData.esq.R.peD.y);

// ---------- poses ----------
const SENTA = { y: 0.54, coxaE: [0.2, -0.06, 1], pernaE: [0.03, -1, -0.02], quadril: [-0.12, 0, 0] };
export const POSES = {
  // sentado no lugar
  sentado: { ...SENTA, coluna: [0.12, 0, 0], peito: [0.08, 0, 0], maoE: [0.17, -0.34, 0.25], cotE: [0.75, -0.4, -0.5], dedoE: [-0.12, -0.32, 1], cabeca: [0.04, 0, 0.1] },
  atento: { ...SENTA, quadril: [0.12, 0, 0], coluna: [0.28, 0, 0], peito: [0.24, 0, 0], maoE: [0.05, -0.27, 0.36], cotE: [0.9, -0.5, 0], pescoco: [-0.2, 0, 0], cabeca: [-0.28, 0, -0.06] },
  cruzado: { ...SENTA, coluna: [0.06, 0, 0], maoE: [-0.13, -0.2, 0.2], maoD: [0.13, -0.23, 0.23], cotE: [0.7, -0.7, 0.1], cotD: [-0.7, -0.7, 0.1], cabeca: [0.02, 0.05, -0.12] },
  palma1: { ...SENTA, coluna: [0.12, 0, 0], peito: [0.06, 0, 0], maoE: [0.035, -0.17, 0.31], cotE: [0.8, -0.7, -0.2], dedoE: [0.05, 0.75, 0.7] },
  palma2: { ...SENTA, coluna: [0.1, 0, 0], peito: [0.05, 0, 0], maoE: [0.15, -0.16, 0.29], cotE: [0.8, -0.7, -0.2], dedoE: [0.25, 0.75, 0.6] },
  // de pé
  parado: { quadril: [0, 0.03, 0], coxaE: [0.12, -1, 0.02], coxaD: [-0.16, -1, 0], maoE: [0.25, -0.52, 0.05], cabeca: [0.02, 0, 0.08] },
  aplaude1: { coluna: [0.05, 0, 0], maoE: [0.035, -0.05, 0.33], cotE: [0.8, -0.8, 0], dedoE: [0.05, 0.85, 0.5], cabeca: [-0.05, 0, 0] },
  aplaude2: { coluna: [0.03, 0, 0], maoE: [0.17, -0.03, 0.3], cotE: [0.8, -0.8, 0], dedoE: [0.3, 0.85, 0.4], cabeca: [-0.05, 0, 0] },
  festa1: { coluna: [-0.08, 0, 0], peito: [-0.08, 0, 0], ombro: [0.38, 0], maoE: [0.33, 0.47, 0.06], cotE: [1, 0, 0.3], cabeca: [-0.22, 0, 0], coxaE: [0.2, -1, 0.02] },
  festa2: { coluna: [-0.04, 0.05, 0], peito: [-0.05, 0.05, 0], ombro: [0.42, 0], maoE: [0.18, 0.52, 0.12], maoD: [-0.28, 0.46, 0.1], cotE: [1, 0, 0.3], cabeca: [-0.2, 0.06, 0.1], coxaE: [0.14, -1, 0.1], pernaE: [0.03, -1, -0.12] },
  punho: { coluna: [0.02, -0.05, 0.1], peito: [0, -0.05, 0.12], ombroE: [0.35, 0], ombroD: [0, 0], maoE: [0.2, 0.5, 0.1], cotE: [1, 0, 0.4], maoD: [-0.2, -0.18, 0.24], cotD: [-0.8, -0.6, -0.4], cabeca: [-0.12, 0, -0.1], coxaE: [0.17, -1, 0.06] },
  cachecol: { coluna: [-0.04, 0, 0], ombro: [0.4, 0], maoE: [0.4, 0.38, 0.12], cotE: [1, -0.3, 0], cabeca: [-0.1, 0, 0] },
  lamenta: { coluna: [0.08, 0, 0], peito: [0.05, 0, 0], ombro: [0.3, 0.1], maoE: [0.095, 0.23, 0.05], cotE: [1, 0.1, 0.35], dedoE: [-0.7, 0.4, -0.3], cabeca: [0.12, 0, 0] },
  // beira do campo
  bracosCruzados: { coluna: [-0.02, 0, 0], coxaE: [0.14, -1, 0.02], maoE: [-0.05, -0.27, 0.15], cotE: [0.8, -1, 0], dedoE: [-1, 0.25, -0.45], maoD: [0.07, -0.22, 0.22], cotD: [-0.8, -1, 0.1], dedoD: [0.9, 0.55, -0.5], cabeca: [0.03, 0, 0.06] },
  maosJuntas: { coxaE: [0.13, -1, 0.02], maoE: [0.085, -0.36, 0.22], cotE: [1, -0.4, -0.5], dedoE: [-0.9, -0.1, 0.35], maoD: [-0.07, -0.35, 0.25], cotD: [-1, -0.4, -0.5], dedoD: [0.9, -0.15, 0.3], cabeca: [0.02, 0, 0.04] },
  maosBaixas: { coxaE: [0.13, -1, 0.02], maoE: [0.075, -0.47, 0.17], cotE: [1, -0.2, -0.6], dedoE: [-0.75, -0.75, 0.1], maoD: [-0.06, -0.46, 0.2], cotD: [-1, -0.2, -0.6], dedoD: [0.75, -0.75, 0.05], cabeca: [0.02, 0, 0.04] },
  cintura: { coxaE: [0.15, -1, 0.03], coxaD: [-0.1, -1, -0.02], maoE: [0.215, -0.39, 0.1], cotE: [1, 0, -0.45], dedoE: [-0.45, -0.75, 0.35], cabeca: [0.05, 0, -0.08] },
  instrui: { coluna: [0.08, 0, 0.12], peito: [0.05, 0, 0.12], ombroE: [0.1, 0.25], ombroD: [0, 0], maoE: [0.2, 0.02, 0.5], cotE: [0.6, -0.8, 0], dedoE: [0.05, 0, 1], maoD: [-0.23, -0.38, 0.13], cotD: [-1, 0, -0.45], cabeca: [-0.02, 0, 0.05], coxaE: [0.1, -1, 0.14] },
  // conversa: mãos que explicam
  explica: { coluna: [0.03, 0, 0], peito: [0.03, 0, -0.05], maoE: [0.2, -0.3, 0.33], cotE: [0.8, -0.8, -0.3], dedoE: [0.25, 0.25, 1], maoD: [-0.24, -0.5, 0.08], coxaE: [0.13, -1, 0.05], cabeca: [0, 0.03, 0] },
  explica2: { coluna: [0.05, 0, 0], peito: [0.04, 0, 0], maoE: [0.17, -0.27, 0.34], cotE: [0.9, -0.8, -0.3], dedoE: [0.35, 0.3, 1], cabeca: [0.02, -0.03, 0] },
  explica3: { coluna: [0.03, 0, 0], peito: [0.02, 0, 0.06], maoD: [-0.2, -0.24, 0.32], cotD: [-0.8, -0.8, -0.3], dedoD: [-0.1, 0.55, 1], maoE: [0.215, -0.39, 0.1], cotE: [1, 0, -0.45], dedoE: [-0.45, -0.75, 0.35], cabeca: [0.02, 0.03, 0] },
  cinegrafista: { coluna: [0.12, 0, 0.05], peito: [0.1, 0, 0], maoD: [-0.03, -0.42, 0.36], cotD: [-0.8, -0.6, -0.3], dedoD: [0.1, -0.5, 0.8], maoE: [0.13, -0.1, 0.46], cotE: [0.8, -0.8, 0], dedoE: [-0.3, 0.2, 0.9], cabeca: [0.12, 0, -0.05], coxaE: [0.16, -1, 0.1], coxaD: [-0.14, -1, -0.08] },
  chama: { coluna: [0.12, 0, 0], peito: [0.08, 0, 0], maoE: [0.24, -0.1, 0.4], cotE: [0.8, -0.8, 0], dedoE: [0.05, 0.8, 0.4], cabeca: [-0.06, 0, 0], coxaE: [0.16, -1, 0.1], pernaE: [0.03, -1, -0.12] },
};
