// Objetos que aparecem em mais de um lugar. Cada um é (T, onde, tamanho, cor) → nada.

// Tinta de parede de dentro de casa: clara de dia, apagada de noite. q: quanto de papel.
export const parede = (T, q = 0.45) => T.mistura('longe', 'papel', T.escuro ? q * 0.3 : q);

// ---------- bicho e planta ----------
export function galo(T, x, y, h) {
  T.risco([[x, y + h * 1.6], [x, y]], 'tinta', 3); T.risco([[x - 24, y + 4], [x + 24, y + 4]], 'tinta', 3);
  T.caminho(`M${x - h * 0.1} ${y} q${-h * 0.42} ${-h * 0.05} ${-h * 0.46} ${-h * 0.5} q${h * 0.2} ${h * 0.16} ${h * 0.38} ${h * 0.02} q${h * 0.1} ${-h * 0.4} ${h * 0.36} ${-h * 0.5} l${h * 0.18} ${h * 0.12} l${-h * 0.12} ${h * 0.06} q${h * 0.04} ${h * 0.7} ${-h * 0.3} ${h * 0.8} Z`, 'tinta');
  T.caminho(`M${x + h * 0.14} ${y - h * 0.97} q${h * 0.04} ${-h * 0.16} ${h * 0.12} ${-h * 0.02} q${h * 0.08} ${-h * 0.12} ${h * 0.12} ${h * 0.06} Z`, 'viva');
}
// Gato sentado de costas, dono do lugar. (x, y): onde senta.
export function gato(T, x, y, h, cor = 'tinta') {
  const q = (a) => a * h;
  T.caminho(`M${x - q(0.26)} ${y} q${-q(0.06)} ${-q(0.42)} ${q(0.14)} ${-q(0.6)} l${-q(0.05)} ${-q(0.34)} l${q(0.13)} ${q(0.12)} h${q(0.1)} l${q(0.13)} ${-q(0.12)} l${-q(0.03)} ${q(0.34)} q${q(0.2)} ${q(0.2)} ${q(0.12)} ${q(0.6)} Z`, cor);
  T.caminho(`M${x + q(0.2)} ${y - q(0.05)} q${q(0.34)} ${q(0.02)} ${q(0.3)} ${q(0.34)} q${-q(0.02)} ${q(0.16)} ${-q(0.14)} ${q(0.12)}`, cor, { traco: q(0.1) });
}
// Vira-lata dormindo enrolado.
export function cachorro(T, x, y, w, cor = 'tinta', mancha = 'papel') {
  const q = (a) => a * w;
  T.caminho(`M${x} ${y} q${-q(0.04)} ${-q(0.34)} ${q(0.34)} ${-q(0.36)} q${q(0.24)} ${-q(0.02)} ${q(0.36)} ${q(0.12)} q${q(0.04)} ${-q(0.12)} ${q(0.12)} ${-q(0.1)} l${q(0.02)} ${q(0.08)} q${q(0.16)} ${q(0.04)} ${q(0.2)} ${q(0.16)} q${-q(0.02)} ${q(0.1)} ${-q(0.2)} ${q(0.1)} Z`, cor);
  T.caminho(`M${x + q(0.02)} ${y - q(0.04)} q${-q(0.16)} ${-q(0.02)} ${-q(0.14)} ${-q(0.2)}`, cor, { traco: q(0.06) });
  T.caminho(`M${x + q(0.24)} ${y - q(0.35)} q${q(0.2)} ${-q(0.04)} ${q(0.26)} ${q(0.08)} q${-q(0.12)} ${q(0.12)} ${-q(0.26)} ${-q(0.08)} Z`, mancha);
}
// Planta em vaso; folhas em leque.
export function vaso(T, x, y, h, folha = T.mato, barro = T.flor) {
  const q = (a) => a * h;
  for (const [an, l] of [[-2.7, 0.52], [-0.44, 0.52], [-2.3, 0.62], [-0.84, 0.62], [-1.9, 0.7], [-1.24, 0.7], [-1.57, 0.74]]) {
    const ex = x + Math.cos(an) * q(l), ey = y - q(0.3) + Math.sin(an) * q(l), nx = -Math.sin(an) * q(0.1), ny = Math.cos(an) * q(0.1), mx = (x + ex) / 2, my = (y - q(0.3) + ey) / 2;
    T.caminho(`M${x} ${y - q(0.28)} Q${mx + nx} ${my + ny} ${ex} ${ey} Q${mx - nx} ${my - ny} ${x} ${y - q(0.28)} Z`, folha);
  }
  T.forma([[x - q(0.2), y - q(0.32)], [x + q(0.2), y - q(0.32)], [x + q(0.14), y], [x - q(0.14), y]], barro); T.ret(x - q(0.23), y - q(0.36), q(0.46), q(0.08), barro);
  T.sombreado(x, y - q(0.36), q(0.22), q(0.36), 0.4, 'dir', { passo: 6 });
}

// ---------- casa ----------
export function trofeu(T, x, y, h, cor) { T.ret(x - h * 0.24, y - h * 0.16, h * 0.48, h * 0.16, 'tinta'); T.ret(x - h * 0.05, y - h * 0.45, h * 0.1, h * 0.32, cor); T.caminho(`M${x - h * 0.28} ${y - h} h${h * 0.56} q0 ${h * 0.56} ${-h * 0.28} ${h * 0.6} q${-h * 0.28} ${-h * 0.04} ${-h * 0.28} ${-h * 0.6} Z`, cor); }
// Mesa com a máquina de costura e a camisa do bairro saindo da agulha. (x, y): canto do tampo.
export function costura(T, x, y, w) {
  const u = w / 300, q = (a) => a * u;
  T.ret(x, y, w, q(14), 'papel'); for (const dx of [18, 268]) T.forma([[x + q(dx), y + q(14)], [x + q(dx + 14), y + q(14)], [x + q(dx + (dx < 100 ? -8 : 26)), y + q(230)], [x + q(dx + (dx < 100 ? -20 : 14)), y + q(230)]], 'tinta');
  maquina(T, x, y, w);
  T.caminho(`M${x + q(10)} ${y - q(6)} q${q(40)} ${-q(16)} ${q(82)} 0 l${q(8)} ${q(8)} q${-q(30)} ${q(40)} ${-q(34)} ${q(110)} q${-q(30)} ${q(14)} ${-q(62)} ${-q(4)} q${q(16)} ${-q(70)} ${q(6)} ${-q(114)} Z`, 'viva');
  T.caminho(`M${x + q(26)} ${y + q(40)} q${q(26)} ${q(10)} ${q(48)} ${q(2)} l${-q(4)} ${q(26)} q${-q(22)} ${q(8)} ${-q(42)} 0 Z`, 'papel');
}
// Só a máquina, pousada em y. linha: a cor do carretel.
export function maquina(T, x, y, w, linha = 'viva2') {
  const u = w / 300, q = (a) => a * u;
  T.caminho(`M${x + q(70)} ${y} v${-q(20)} h${q(150)} v${q(20)} Z M${x + q(190)} ${y - q(18)} v${-q(86)} h${-q(98)} q${-q(18)} 0 ${-q(18)} ${q(18)} v${q(26)} h${q(22)} v${-q(12)} h${q(62)} v${q(54)} Z`, 'tinta');
  T.circ(x + q(206), y - q(74), q(17), 'viva'); T.circ(x + q(206), y - q(74), q(6), 'tinta'); T.ret(x + q(150), y - q(122), q(12), q(18), linha); T.risco([[x + q(83), y - q(62)], [x + q(83), y - q(6)]], 'papel', 2.5);
  T.fio(x + q(156), y - q(112), x + q(84), y - q(84), -q(12), linha, 1.8);
}
// Camisa pendurada; (x, y) é o meio da gola.
export function camisa(T, x, y, h, cor, { numero = '', detalhe = 'papel', cabide = true, sombra = 0.4 } = {}) {
  const q = (a) => a * h, p = new Path2D(`M${x - q(0.13)} ${y} Q${x} ${y + q(0.1)} ${x + q(0.13)} ${y} L${x + q(0.34)} ${y + q(0.07)} L${x + q(0.52)} ${y + q(0.36)} L${x + q(0.37)} ${y + q(0.44)} L${x + q(0.3)} ${y + q(0.34)} Q${x + q(0.29)} ${y + q(0.7)} ${x + q(0.32)} ${y + h} H${x - q(0.32)} Q${x - q(0.29)} ${y + q(0.7)} ${x - q(0.3)} ${y + q(0.34)} L${x - q(0.37)} ${y + q(0.44)} L${x - q(0.52)} ${y + q(0.36)} L${x - q(0.34)} ${y + q(0.07)} Z`);
  if (cabide) { T.caminho(`M${x} ${y + q(0.02)} v${-q(0.09)} q${q(0.07)} ${-q(0.02)} ${q(0.05)} ${-q(0.08)} q${-q(0.05)} ${-q(0.05)} ${-q(0.09)} ${q(0.01)}`, 'tinta', { traco: Math.max(2, q(0.025)) }); T.risco([[x - q(0.2), y + q(0.05)], [x, y - q(0.04)], [x + q(0.2), y + q(0.05)]], 'tinta', Math.max(2, q(0.025))); }
  T.caminho(p, cor);
  if (sombra) T.sombreado(x - q(0.1), y, q(0.62), h, sombra, 'dir', { passo: Math.max(5, q(0.045)), dentro: p });
  T.caminho(`M${x - q(0.13)} ${y} Q${x} ${y + q(0.1)} ${x + q(0.13)} ${y}`, detalhe, { traco: q(0.035) });
  if (numero !== '') T.meio(String(numero), x - q(0.17), y + q(0.26), q(0.34), q(0.38), detalhe);
}
// Cadeira de plástico de bar, de lado. lado: 1 olha para a direita.
export function cadeira(T, x, y, h, cor = 'papel', lado = 1) {
  const p = (a, b) => [x + a * h * lado, y - b * h];
  for (const [a, b] of [[-0.26, -0.34], [0.24, 0.3]]) T.risco([p(a, 0.45), p(b, 0)], cor, h * 0.05);
  T.forma([p(-0.3, 0.5), p(0.28, 0.46), p(0.28, 0.4), p(-0.3, 0.41)], cor);
  T.forma([p(-0.31, 0.44), p(-0.42, 1), p(-0.34, 1), p(-0.22, 0.46)], cor);
  T.risco([p(-0.33, 0.72), p(0.2, 0.68), p(0.26, 0.44)], cor, h * 0.05);
}
// Lâmpada pendurada no teto; de noite acende e joga o facho. y: a boca da lâmpada.
export function pendente(T, x, y, w, { cor = 'viva', teto = -10, abre = w * 1.9, desce = 420, acesa = T.escuro } = {}) {
  T.risco([[x, teto], [x, y - w * 0.5]], 'tinta', 3); if (acesa) T.facho(x, y, abre, desce, 'luz', 0.42);
  T.forma([[x - w * 0.14, y - w * 0.55], [x + w * 0.14, y - w * 0.55], [x + w * 0.5, y], [x - w * 0.5, y]], cor); T.ret(x - w * 0.32, y, w * 0.64, w * 0.1, acesa ? 'luz' : 'papel');
}
// Quadro na parede. torto: ângulo em radianos; pinta(w, h) desenha o miolo a partir de (0, 0).
export function quadro(T, x, y, w, h, { moldura = 'tinta', fundo = 'papel', torto = 0, esp = 12, pinta = null } = {}) {
  T.g.save(); T.g.translate(x + w / 2, y); T.g.rotate(torto); T.g.translate(-w / 2, 0);
  T.ret(0, 0, w, h, moldura); T.ret(esp, esp, w - esp * 2, h - esp * 2, fundo); if (pinta) { T.g.translate(esp, esp); T.g.beginPath(); T.g.rect(0, 0, w - esp * 2, h - esp * 2); T.g.clip(); pinta(w - esp * 2, h - esp * 2); }
  T.g.restore();
}
// Bola de gomos.
export function bola(T, x, y, r, cor = 'papel') {
  T.circ(x, y, r, cor); T.g.save(); T.g.beginPath(); T.g.arc(x, y, r, 0, 7); T.g.clip();
  const pent = (cx, cy, s, an) => T.forma(Array.from({ length: 5 }, (_, i) => [cx + Math.cos(an + i * 1.2566) * s, cy + Math.sin(an + i * 1.2566) * s]), 'tinta');
  pent(x, y, r * 0.34, -1.57); for (let i = 0; i < 5; i++) { const an = -1.57 + i * 1.2566; pent(x + Math.cos(an) * r, y + Math.sin(an) * r, r * 0.3, an + 3.14); T.risco([[x + Math.cos(an) * r * 0.34, y + Math.sin(an) * r * 0.34], [x + Math.cos(an) * r * 0.75, y + Math.sin(an) * r * 0.75]], 'tinta', r * 0.06); }
  T.g.restore();
}
// Texto pequeno em papel preso com fita.
export function bilhete(T, texto, x, y, w, h, { torto = -0.05, papel = 'papel', letra = 'tinta', fita = 'viva' } = {}) {
  T.g.save(); T.g.translate(x + w / 2, y + h / 2); T.g.rotate(torto);
  T.ret(-w / 2, -h / 2, w, h, papel); T.meio(texto, -w * 0.41, -h * 0.36, w * 0.82, h * 0.76, letra); T.ret(-w * 0.13, -h / 2 - 8, w * 0.26, 15, fita, 0.85);
  T.g.restore();
}

// ---------- rua ----------
// Relógio de ponteiro marcando h:m.
export function relogio(T, x, y, r, h, m, { aro = 'papel', fundo = 'tinta' } = {}) {
  T.circ(x, y, r, aro); T.circ(x, y, r * 0.82, fundo); const p = (a, l) => [[x, y], [x + Math.sin(a) * r * l, y - Math.cos(a) * r * l]];
  T.risco(p((m / 60) * 6.283, 0.66), aro, r * 0.09); T.risco(p(((h + m / 60) / 12) * 6.283, 0.42), aro, r * 0.13); T.circ(x, y, r * 0.09, 'viva');
}
// Ônibus de lado, frente para a direita. (x, y): canto de baixo, à esquerda (o chão).
export function onibus(T, x, y, w, { cor = 'viva', faixa = 'papel', letreiro = '' } = {}) {
  const u = w / 100, q = (a, b) => [x + a * u, y - b * u], [lx, ly] = q(0, 0);
  const lata = T.molde('M0 -5 V-33 Q0 -37 4 -37 H94 Q98 -37 98.6 -33 L100 -16 V-5 Z', lx, ly, u, cor); T.ret(...q(0, 14), 100 * u, 3 * u, faixa); T.sombreado(x, y - 14 * u, w, 9 * u, 0.45, 'baixo', { passo: Math.max(5, u * 1.8), dentro: lata });
  for (let i = 0; i < 6; i++) T.molde('M0 0 v-10 q0 -1.6 1.6 -1.6 h9.4 q1.6 0 1.6 1.6 v10 Z', x + (3 + i * 13.6) * u, y - 18 * u, u, T.escuro ? 'luz' : 'tinta');
  T.molde('M0 0 v-13.6 h9 l1.6 13.6 Z', x + 87 * u, y - 16 * u, u, T.escuro ? 'luz' : 'tinta');
  if (letreiro) { T.ret(...q(56, 35.4), 28 * u, 4.6 * u, 'tinta'); T.meio(letreiro, x + 57.5 * u, y - 34.6 * u, 25 * u, 3 * u, 'luz'); }
  for (const a of [18, 80]) { T.circ(...q(a, 5), 6 * u, 'tinta'); T.circ(...q(a, 5), 2.6 * u, 'papel'); } T.ret(...q(97, 10.5), 3 * u, 3 * u, 'luz');
}
// Carro de lado, só a silhueta. tipo: 'seda' | 'jipe' | 'cupe' | 'triciclo' | 'aberto'. (x, y): chão, à esquerda.
const CARRO = {
  seda: ['M2 -7 Q0 -22 10 -23 L24 -25 Q34 -39 44 -39 H62 Q72 -39 79 -25 L93 -22 Q100 -20 98 -7 Z', 'M29 -25 Q36 -35.5 44 -35.5 H51 V-25 Z M54 -25 V-35.5 H62 Q68 -35.5 74 -25 Z', 22, 78],
  jipe: ['M3 -10 V-24 Q3 -27 7 -27 H26 L31 -46 H86 Q89 -46 89 -43 V-26 L97 -25 V-10 Z', 'M31 -28 L35 -42 H54 V-28 Z M58 -28 V-42 H84 V-28 Z', 22, 78],
  cupe: ['M2 -7 Q0 -19 12 -20 L36 -22 Q44 -34 56 -34 Q74 -34 88 -21 L96 -20 Q99 -18 98 -7 Z', 'M42 -22 Q48 -30.5 56 -30.5 H60 V-22 Z M63 -22 V-30.5 Q72 -30 80 -22 Z', 21, 79],
  triciclo: ['M12 -7 Q8 -26 24 -29 Q32 -46 52 -46 Q76 -46 80 -26 Q88 -22 86 -7 Z', 'M32 -28 Q38 -41 50 -41 V-28 Z M54 -28 V-41 Q70 -41 73 -28 Z', 26, 74],
  aberto: ['M2 -7 Q0 -20 12 -21 L40 -23 L48 -34 L51 -34 L46 -23 H72 Q74 -29 80 -28 L82 -22 L95 -20 Q99 -18 98 -7 Z', '', 21, 79],
};
export function carro(T, x, y, w, tipo, cor = 'tinta', vidro = 'medio') {
  const s = w / 100, [d, v, a, b] = CARRO[tipo]; T.molde(d, x, y, s, cor); if (v) T.molde(v, x, y, s, vidro);
  for (const q of [a, b]) { T.circ(x + q * s, y - 8 * s, 8.6 * s, 'tinta'); T.circ(x + q * s, y - 8 * s, 3.8 * s, 'papel'); } T.ret(x + 1.5 * s, y - 18 * s, 4 * s, 4 * s, 'luz');
}
// Casarão de porta e sacada, telha aparente. (x, y): canto de baixo, à esquerda.
export function casarao(T, x, y, w, h, cor) {
  const cal = T.mistura('papel', 'longe', T.escuro ? 0.5 : 0.1); T.ret(x, y - h, w, h + 8, cal); T.sombreado(x + w * 0.4, y - h, w * 0.6, h, 0.28); T.forma([[x - w * 0.08, y - h + 6], [x + w * 0.1, y - h - w * 0.2], [x + w * 0.9, y - h - w * 0.2], [x + w * 1.08, y - h + 6]], T.mistura(T.c.viva, 'tinta', 0.25));
  for (const a of [0.14, 0.58]) { T.ret(x + w * a, y - h * 0.86, w * 0.28, h * 0.32, cor); T.ret(x + w * a + 4, y - h * 0.84, w * 0.28 - 8, h * 0.28, T.escuro ? 'luz' : 'tinta'); T.ret(x + w * a - 4, y - h * 0.54, w * 0.28 + 8, 6, 'tinta'); } T.ret(x + w * 0.14, y - h * 0.44, w * 0.28, h * 0.44, cor); T.ret(x + w * 0.58, y - h * 0.42, w * 0.28, h * 0.24, cor); T.ret(x, y - 12, w, 16, cor);
}
// Viola em pé, encostada. (x, y): o pé.
export function viola(T, x, y, h) {
  T.g.save(); T.g.translate(x, y); T.g.rotate(-0.16); const s = h / 100, corpo = T.molde('M0 0 C-22 0 -22 -24 -12 -30 C-16 -44 -8 -48 0 -48 C8 -48 16 -44 12 -30 C22 -24 22 0 0 0 Z', 0, 0, s, T.mistura('viva', 'longe', 0.3)); T.sombreado(0, -50 * s, 20 * s, 50 * s, 0.5, 'dir', { passo: 7, dentro: corpo });
  T.circ(0, -30 * s, 5.5 * s, 'tinta'); T.ret(-7 * s, -12 * s, 14 * s, 3 * s, 'tinta'); T.ret(-2.6 * s, -92 * s, 5.2 * s, 58 * s, 'tinta'); T.ret(-4.5 * s, -102 * s, 9 * s, 13 * s, 'tinta'); for (const a of [-1.2, 0, 1.2]) T.risco([[a * s, -92 * s], [a * s, -11 * s]], 'papel', 1.4); T.g.restore();
}
