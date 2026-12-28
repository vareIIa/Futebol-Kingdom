// Depois da bola: o corpo continua no lance. A simulação (src/sim/after.js) diz que bola
// foi, com que força, para onde, e como ele se mexe; aqui sai o resto: o olhar vai com
// ela, os ombros se abrem para onde ela foi e os braços contam o que ele espera dela.
//
// Entra por baixo do chute (view.js chama antes dele): a continuação da perna se desfaz
// direto nesta pose, e daqui na corrida, sem voltar ao boneco parado no meio.
// a: braço contrário ao pé que bateu (o que vai à frente) · b: o do mesmo lado.
import { SIM_DT } from '../../../config.js';
import { angleDiff, clamp, lerpAngle } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { aim } from './reach.js';
import { pointTo, raised } from './hands.js';
import { tropeco } from './react.js';

const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);
export const arm = (t, i, w, sh, el, tw = 0.3) => {
  const S = i ? 'R' : 'L';
  t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};
// Abertura de cada braço para o lado (abd e abA são a média e a diferença).
export const abre = (t, i, w, ab) => {
  let L = t.abd + t.abA, R = t.abd - t.abA;
  if (i) R = lerp(R, ab, w); else L = lerp(L, ab, w);
  t.abd = (L + R) / 2; t.abA = (L - R) / 2;
};

// Cada um recebe: o gesto G { T (s desde o contato), D, P (força), K, V, a, b, s (+1 pé
// direito), bx, bz (rumo da bola, no mundo), y (elevação dela, rad), R (rumo do espaço que ele
// quer, na tabela) e m (a mão que aponta) }, w peso e wb o dos braços (correndo forte eles
// continuam na passada).
const SOLTO = (v, t, w, wb, G) => { // abertos no embalo do chute, voltam para junto do corpo
  const c = 1 - smooth(0.12, 0.7, G.T);
  arm(t, G.a, wb, lerp(0.04, 0.45, c), lerp(0.45, 0.8, c), 0.3); arm(t, G.b, wb, lerp(-0.02, -0.38, c), lerp(0.4, 0.75, c), 0.25);
  abre(t, G.a, wb, lerp(0.09, 0.32 + 0.2 * G.P, c)); abre(t, G.b, wb, lerp(0.09, 0.26 + 0.18 * G.P, c));
};
const ACOMPANHA = (v, t, w, wb, G) => { // a mão da frente vai com a bola, palma para cima
  const q = wb * smooth(0.1, 0.32, G.T) * (1 - smooth(0.62, 0.95, G.T));
  SOLTO(v, t, w, wb, G);
  arm(t, G.a, q, 0.8, 0.7); pointTo(v, G.a, q * 0.9, G.bx, -0.5 + 0.1 * G.T, G.bz, 1, 0, 0.48);
};
const VAI = (v, t, w, wb, G) => { // "vai!": aponta o espaço, com um tranco
  const q = w * smooth(0.12, 0.3, G.T) * (1 - smooth(0.7, 1.0, G.T)), j = 0.12 * bell((G.T - 0.24) / 0.2);
  SOLTO(v, t, w, wb, G);
  arm(t, G.a, q, 1.2, 0.5); pointTo(v, G.a, q, G.bx, -0.12 + j, G.bz, -1, 0, 0.5); t.twist += G.s * 0.12 * q; t.lean -= 0.05 * q;
};
const DEVOLVE = (v, t, w, wb, G) => { // mão baixa à frente, chamando a bola de volta
  const q = wb * smooth(0.28, 0.5, G.T) * (1 - smooth(1.0, 1.3, G.T)), o = SG(G.b), j = Math.max(0, Math.sin((G.T - 0.45) * 11));
  SOLTO(v, t, w, wb, G);
  arm(t, G.b, q, 0.7, 0.8); aim(v, G.b, q, v.spine, [0.42 - 0.07 * j, 0.1 + 0.05 * j, o * 0.27], [1, 0.1 + 0.9 * j, 0], [0, 1, 0], [-0.5, -0.8, o * 0.5], 0.05 + 0.5 * j, 0.1 + 0.6 * j);
};
const CRUZA = (v, t, w, wb, G) => { // o braço do chute vem à frente do peito e volta: passe de quem gira o corpo todo
  const c = bell(G.T / 0.6);
  SOLTO(v, t, w, wb, G);
  arm(t, G.b, wb * c, 0.55, 1.2, 0.8); arm(t, G.a, wb * c, -0.3, 0.45, 0); t.twist += G.s * 0.2 * c * w;
};
const ESPERA = (v, t, w, wb, G) => { // as mãos vão subindo abertas enquanto ela viaja: vai entrar?
  const q = smooth(0.35, 0.75, G.T), r = smooth(0.55, 1.35, G.T), j = 0.07 * Math.sin(G.T * 8);
  SOLTO(v, t, w, wb, G);
  arm(t, G.a, wb * q, lerp(0.02, 0.3, r) + j, lerp(1.3, 2.0, r), -0.2); arm(t, G.b, wb * q, lerp(-0.12, 0.16, r) - j, lerp(1.1, 1.75, r), -0.2);
  abre(t, G.a, wb * q, 0.32); abre(t, G.b, wb * q, 0.26);
  t.lean -= 0.09 * q * w; t.drop += (0.03 + 0.2 * j) * q * w; v.hands.fist[0] = lerp(v.hands.fist[0], -0.4, wb * q); v.hands.fist[1] = lerp(v.hands.fist[1], -0.4, wb * q);
};
const TORCE = (v, t, w, wb, G) => { // punhos na cintura, corpo encolhido
  const q = smooth(0.3, 0.7, G.T);
  SOLTO(v, t, w, wb, G);
  for (let i = 0; i < 2; i++) { arm(t, i, wb * q, 0.2, 1.65, 0.3); abre(t, i, wb * q, 0.26); v.hands.fist[i] = lerp(v.hands.fist[i], 0.9, wb * q); }
  t.lean -= 0.13 * q * w; t.drop += 0.05 * q * w;
};
const CURVA = (v, t, w, wb, G) => { // o corpo vai com a curva da bola
  const q = smooth(0.15, 0.55, G.T) * (1 - smooth(0.9, 1.35, G.T));
  SOLTO(v, t, w, wb, G);
  t.roll -= G.s * 0.13 * q * w; t.sway -= G.s * 0.14 * q * w;
  arm(t, G.a, wb * q, 0.4, 0.7); abre(t, G.a, wb * q, 0.55); abre(t, G.b, wb * q, 0.22);
};
const ALTO = (v, t, w, wb, G) => { // cavada: em pé, solto, vendo cair
  SOLTO(v, t, w, wb * 0.7, G); t.lean += 0.08 * w; t.drop -= 0.01 * w;
};
const VOO = (v, t, w, wb, G) => { // lançou: queixo sobe com a bola, o peso fica atrás
  SOLTO(v, t, w, wb, G); t.lean += 0.07 * w * (1 - smooth(1.2, 1.9, G.T));
};
const LA = (v, t, w, wb, G) => { // aponta onde ela vai cair
  const q = w * smooth(0.35, 0.6, G.T) * (1 - smooth(1.05, 1.35, G.T));
  VOO(v, t, w, wb, G); arm(t, G.a, q, 1.2, 0.5); pointTo(v, G.a, q, G.bx, 0.04, G.bz, -1, 0, 0.51);
};
const PONTA = (v, t, w, wb, G) => { // cruzou: na ponta dos pés, pescoço esticado, querendo ver a área
  const q = smooth(0.3, 0.6, G.T) * (1 - smooth(2.6, 4.3, v.sp));
  VOO(v, t, w, wb, G); t.drop -= 0.02 * q * w; t.anL -= 0.25 * q * w; t.anR -= 0.25 * q * w; t.nod += 0.08 * q * w;
};
const CHAMA = (v, t, w, wb, G) => { // braço no alto: "é tua!"
  const q = w * smooth(0.25, 0.5, G.T) * (1 - smooth(0.95, 1.25, G.T));
  VOO(v, t, w, wb, G); arm(t, G.a, q, 2.4, 0.4); raised(v, G.a, q, 0.95, 0.2, 0.36);
};

// Tabela: tocou e mostra onde quer de volta, já saindo. O braço é o do lado do espaço, sobe com o
// ombro atrás dele, e os olhos vão ao lugar um instante antes de voltar para a bola.
const mostra = (v, t, w, G, a, b, y, sh, el, palm) => {
  // (Cotovelo dobrado, e menos quanto mais rápido ele sai: correndo ninguém leva o braço esticado.)
  const q = w * smooth(a, a + 0.17, G.T) * (1 - smooth(b, b + 0.26, G.T)) * (1 - 0.6 * smooth(4.5, 6.5, v.sp)), R = G.R + SG(G.m) * 0.3 * (1 - smooth(0, 0.9, Math.abs(G.r))); // (à frente do peito o braço sumia: abre um pouco)
  arm(t, G.m, q, sh, el, 0.15); pointTo(v, G.m, q, Math.cos(R), y, Math.sin(R), palm, 0, 0.49);
  t.twist -= 0.16 * clamp(G.r, -1.2, 1.2) * q; t.roll += SG(G.m) * 0.04 * q;
  if (G.T > a && G.T < b - 0.15 && w > 0.3) v.lookYaw = G.R;
  return q;
};
const toque = (T, a, n) => { const x = (T - a) / 0.2; return x > 0 && x < n ? Math.sin(Math.PI * (x % 1)) : 0; };
const AQUI = (v, t, w, wb, G) => { // dedo no gramado à frente, dois trancos: "aqui!"
  SOLTO(v, t, w, wb, G);
  const j = toque(G.T, 0.32, 2); t.nod -= 0.05 * mostra(v, t, w, G, 0.14, 0.76, -0.62 - 0.16 * j, 0.9, 0.6); t.lean -= 0.03 * j * w;
};
const LA_NA_FRENTE = (v, t, w, wb, G) => { // braço quase na altura do ombro, um tranco só
  SOLTO(v, t, w, wb, G);
  t.lean -= 0.04 * mostra(v, t, w, G, 0.12, 0.62, -0.16 + 0.1 * bell((G.T - 0.26) / 0.22), 1.2, 0.5);
};
const CAMINHO = (v, t, w, wb, G) => { // palma para cima, da bola até o espaço: mostra o caminho
  SOLTO(v, t, w, wb, G);
  const R = G.R, b = Math.atan2(G.bz, G.bx), k = smooth(0.2, 0.52, G.T), d = angleDiff(b, R);
  if (Math.abs(d) < 1.7) G.R = b + d * k;
  mostra(v, t, w, G, 0.1, 0.8, -0.34, 1.0, 0.4, 1); G.R = R;
};
const ME_DA = (v, t, w, wb, G) => { // mão aberta no alto, correndo: "me dá!"
  SOLTO(v, t, w, wb, G);
  const q = w * smooth(0.26, 0.46, G.T) * (1 - smooth(0.8, 1.05, G.T)) * (1 - 0.7 * smooth(4.5, 6.5, v.sp)), s = Math.sin(G.T * 9);
  arm(t, G.m, q, 2.2, 0.7); raised(v, G.m, q, 0.9 + 0.03 * s, 0.22, 0.32 + 0.04 * s); t.nod += 0.05 * q;
};
const TOCA_E_VOLTA = (v, t, w, wb, G) => { // a mão roda na frente do peito, cotovelo dobrado: "toca e volta"
  SOLTO(v, t, w, wb, G);
  const q = w * smooth(0.14, 0.32, G.T) * (1 - smooth(0.74, 1.0, G.T)), o = SG(G.m), f = G.T * 15;
  arm(t, G.m, q, 0.9, 1.3);
  aim(v, G.m, q, v.spine, [0.44 + 0.07 * Math.cos(f), 0.3 + 0.07 * Math.sin(f), o * 0.2], [1, 0.35, -o * 0.2], [0, 0, -o], [-0.4, -0.9, o * 0.6], 0.35, 0.5);
};

const GESTOS = {
  tabela: [AQUI, LA_NA_FRENTE, CAMINHO, AQUI, ME_DA, LA_NA_FRENTE, SOLTO, CAMINHO, TOCA_E_VOLTA, AQUI, CAMINHO, ME_DA],
  pass: [SOLTO, ACOMPANHA, DEVOLVE, CRUZA, SOLTO, ACOMPANHA, CRUZA],
  through: [VAI, ACOMPANHA, VAI, SOLTO],
  lob: [VOO, LA, VOO, ACOMPANHA],
  cross: [PONTA, CHAMA, PONTA, ESPERA],
  shot: [ESPERA, TORCE, SOLTO],
  finesse: [CURVA, CURVA, ESPERA],
  chip: [ALTO],
};

export function afterPose(v, t, dt, ball) {
  const p = v.p, G = v.dep || (v.dep = { w: 0, T: 9, D: 1, P: 0, K: '', V: 0, a: 0, b: 1, s: 1, bx: 1, bz: 0, y: 0, R: 0, r: 0, m: 0 });
  const on = p.depT >= 0 && p.action === 'none', yaw = lerpAngle(p.pFacing, p.facing, v.alpha ?? 1);
  if (on) {
    const T = Math.max(0, p.depT - (1 - (v.alpha ?? 1)) * SIM_DT);
    G.D = p.depD; G.P = p.depP; G.K = p.depK; G.V = p.depV; G.J = p.depJ; G.b = p.depF === 1 ? 1 : 0; G.a = 1 - G.b; G.s = SG(G.b);
    if (G.K === 'tabela') { // (a mão se escolhe na saída, e o lugar pode mudar no meio: o braço vai até ele)
      const r = angleDiff(p.depH, p.depR);
      if (T < G.T) { G.m = Math.abs(r) < 0.35 ? G.a : r > 0 ? 1 : 0; G.R = p.depR; }
      G.R += angleDiff(G.R, p.depR) * (1 - Math.exp(-9 * dt));
      G.r = clamp(angleDiff(yaw, G.R), -1.7, 1.7); G.R = yaw + G.r;
    }
    G.T = T;
  } else G.T += dt;
  // (Outra reação já fala pelo corpo: esta sai.)
  const alvo = on ? smooth(0, 0.16, G.T) * (1 - smooth(G.D - 0.5, G.D, G.T)) * (1 - (v.rct ? v.rct.w : 0)) : 0;
  G.w += (alvo - G.w) * (1 - Math.exp(-(alvo > G.w ? 26 : 9) * dt));
  if (G.w < 0.004) { G.w = on ? G.w : 0; if (!on) return; }
  const w = G.w, dx = ball.x - p.x, dz = ball.z - p.z, d = Math.hypot(dx, dz);
  if (d > 0.4) { G.bx = dx / d; G.bz = dz / d; G.y = Math.atan2(ball.y - 1.65, Math.max(2, d)); }
  const rel = clamp(angleDiff(yaw, Math.atan2(G.bz, G.bx)), -1.3, 1.3);
  // Olhos e queixo na bola; os ombros vão um pouco atrás deles.
  if (w > 0.3) v.lookYaw = Math.atan2(G.bz, G.bx);
  t.nod = lerp(t.nod, clamp(G.y, -0.35, 0.6) - t.lean * 0.7, 0.8 * w);
  t.twist -= 0.3 * rel * w;
  if (G.J === 'tropeca') { tropeco(v, t, clamp(G.T / 0.85, 0, 1), -G.s); return; }
  const wb = w * (1 - 0.6 * smooth(3.5, 7.1, v.sp)), Q = p.role === 'GK' ? [SOLTO] : GESTOS[G.K] || GESTOS.pass;
  Q[G.V % Q.length](v, t, w, wb, G);
}
