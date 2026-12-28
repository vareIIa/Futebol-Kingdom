// As fotos de perfil do celular. Ninguém põe o rosto: cada um põe a coisa que é a cara dele.
//   retrato(T, id)   quadro cheio, em 400 × 400, com cor de fundo própria
import { fantasma } from './carros.js';
import { bola } from './lugares/pecas.js';

const TAU = Math.PI * 2, NOITE = 0x15181c, OSSO = 0xf6ead2;
const linha = (T, d, cor, esp = 6) => T.caminho(d, cor, { traco: esp });
// Fundo chapado com um canto em retícula: a mesma tinta, mais funda.
const fundo = (T, cor, canto = 0.5, tinta = T.mistura(cor, NOITE, 0.3)) => { T.ret(-10, -10, 420, 420, cor); T.reticula(0, 0, 400, 400, tinta, (u, v) => (u + v - 1.05) * canto, { passo: 13 }); };
const sombra = (T, x, y, rx, ry, cor) => T.oval(x, y, rx, ry, T.mistura(cor, NOITE, 0.42));
const gira = (T, x, y, a, f) => { const { g } = T; g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
const volume = (T, p, cor, x, y, w, h, q = 0.9) => T.reticula(x, y, w, h, T.mistura(cor, NOITE, 0.36), (u, v) => (u * 0.8 + v * 0.4 - 0.5) * q, { passo: 12, dentro: p });

const RETRATOS = {
  // Carretel, agulha e o girassol que ela nunca deixa faltar.
  mae(T) {
    fundo(T, 0x2f8f8a);
    linha(T, 'M286 400 Q296 300 272 214', 0x1f5a34, 13); T.caminho('M284 330 Q330 280 380 300 Q350 350 288 346 Z', 0x1f5a34);
    for (const [r, n, c, l] of [[104, 14, 0xe0941f, 0], [92, 14, 0xf7c52e, 0.22]]) for (let i = 0; i < n; i++) gira(T, 262, 150, (i / n) * TAU + l, () => T.caminho(`M0 -34 Q30 ${-r * 0.7} 0 ${-r} Q-30 ${-r * 0.7} 0 -34 Z`, c));
    T.circ(262, 150, 46, 0x5b3420); T.reticula(216, 104, 92, 92, 0xe0941f, (u, v) => 0.7 - Math.hypot(u - 0.5, v - 0.5), { passo: 11 });
    const l = 0xe2472f; T.caminho('M44 232 H200 L186 260 H58 Z M58 344 H186 L200 372 H44 Z', OSSO); const p = T.caminho('M66 258 H178 Q188 302 178 346 H66 Q56 302 66 258 Z', l); for (let i = 0; i < 6; i++) linha(T, `M62 ${272 + i * 13} L182 ${266 + i * 13}`, T.mistura(l, NOITE, 0.28), 4); volume(T, p, l, 56, 258, 130, 90);
    linha(T, 'M176 276 C232 250 250 330 214 360 C190 384 236 396 268 350', l, 6); gira(T, 300, 306, 0.66, () => { T.caminho('M-7 -96 Q0 -112 7 -96 L3 92 L0 104 L-3 92 Z', OSSO); T.oval(0, -84, 3, 11, NOITE); });
  },
  // Gato de óculos escuros: o respeito em pessoa.
  duda(T) {
    fundo(T, 0xf2b52c); const pelo = 0x33363f;
    T.caminho('M40 410 Q50 300 120 284 H280 Q350 300 360 410 Z', pelo); const p = T.caminho('M92 214 L82 62 Q84 50 96 58 L158 112 Q200 100 242 112 L304 58 Q316 50 318 62 L308 214 Q300 312 200 316 Q100 312 92 214 Z', pelo);
    T.forma([[102, 92], [140, 126], [106, 150]], 0xe58f8a); T.forma([[298, 92], [260, 126], [294, 150]], 0xe58f8a); volume(T, p, 0x5a5e69, 80, 50, 240, 270, 0.8);
    for (const s of [-1, 1]) { const x = (v) => 200 + v * s; T.caminho(`M${x(8)} 176 H${x(116)} Q${x(122)} 236 ${x(66)} 240 Q${x(14)} 238 ${x(8)} 176 Z`, NOITE); T.forma([[x(58) - 14, 180], [x(58) + 12, 180], [x(58) - 14, 234], [x(58) - 38, 234]], 0x6f8fd8); for (const [a, b] of [[270, 258], [284, 288]]) linha(T, `M${x(48)} ${a} L${x(142)} ${b}`, OSSO, 5); }
    linha(T, 'M84 178 H316', NOITE, 15); T.caminho('M184 252 H216 L200 270 Z', 0xe58f8a); linha(T, 'M200 268 V280 Q184 296 170 284 M200 280 Q216 296 230 284', OSSO, 5);
  },
  // Bola que já murchou, com a chave do campinho em cima.
  nonato(T) {
    const f = 0x3c7f4e; fundo(T, f); sombra(T, 208, 322, 156, 30, f);
    // Murcha: a mesma bola, achatada e com o alto afundado.
    const p = new Path2D('M52 250 C48 196 92 166 134 164 C168 164 184 190 214 190 C246 190 262 162 296 170 C338 182 356 220 350 258 C344 306 286 330 200 330 C108 330 56 306 52 250 Z'); T.caminho(p, OSSO);
    T.dentro(p, () => { T.forma([[176, 244], [230, 240], [250, 280], [208, 306], [164, 284]], NOITE); T.forma([[58, 200], [104, 172], [118, 208], [88, 236], [50, 236]], NOITE); T.forma([[300, 170], [352, 200], [352, 236], [316, 226], [290, 196]], NOITE); T.forma([[104, 320], [128, 300], [160, 312], [160, 340], [104, 340]], NOITE); T.forma([[272, 306], [308, 294], [330, 312], [290, 340], [264, 334]], NOITE); linha(T, 'M118 208 L176 244 M88 236 L128 300 M164 284 L128 300 M230 240 L290 196 M250 280 L308 294 M316 226 L308 294 M208 306 V334', NOITE, 5); T.reticula(50, 160, 304, 172, 0x8d8a7c, (u, v) => (v - 0.45) * 1.1, { passo: 12 }); });
    linha(T, 'M150 172 Q184 210 214 206 Q248 208 280 176', T.mistura(OSSO, NOITE, 0.4), 7);
    gira(T, 214, 158, -1.02, () => { const c = 0xe0a92e, { g } = T; g.lineWidth = 21; g.strokeStyle = T.tom(c); g.beginPath(); g.arc(-74, 0, 30, 0, TAU); g.stroke(); T.ret(-44, -11, 156, 22, c); T.forma([[60, 6], [106, 6], [106, 48], [92, 48], [92, 34], [78, 34], [78, 48], [60, 48]], c); T.ret(-36, -7, 140, 6, 0xf7dc84); });
  },
  // Microfone de rádio AM, desses que pesam.
  marlene(T) {
    fundo(T, 0xc93f36); const m = 0xd6dade; for (const r of [150, 184]) for (const s of [-1, 1]) linha(T, s < 0 ? `M${200 - r * 0.86} ${170 - r * 0.5} A${r} ${r} 0 0 0 ${200 - r * 0.86} ${170 + r * 0.5}` : `M${200 + r * 0.86} ${170 - r * 0.5} A${r} ${r} 0 0 1 ${200 + r * 0.86} ${170 + r * 0.5}`, 0xf7a08a, 11);
    T.ret(190, 290, 20, 74, NOITE); T.caminho('M112 372 Q120 340 200 340 Q280 340 288 372 V384 H112 Z', NOITE); linha(T, 'M112 176 V196 Q112 300 200 300 Q288 300 288 196 V176', NOITE, 17);
    const p = T.caminho('M130 130 Q130 48 200 48 Q270 48 270 130 V202 Q270 276 200 276 Q130 276 130 202 Z', m); T.dentro(p, () => { for (let i = 0; i < 6; i++) T.ret(120, 72 + i * 17, 160, 7, 0x5b626b); for (const x of [160, 197, 234]) T.ret(x, 48, 7, 116, m); T.ret(120, 216, 160, 80, 0x8b929b); volume(T, p, m, 130, 48, 140, 230); });
    T.ret(118, 168, 164, 44, NOITE); T.meio('AM 740', 134, 176, 132, 28, 0xf4c51f);
  },
  // Boné desbotado de tanto domingo, em cima do caderno de três linhas.
  olheiro(T) {
    const f = 0xc9a45c, b = 0x77704a, esc = T.mistura(b, NOITE, 0.4); fundo(T, f); sombra(T, 210, 338, 164, 26, f);
    gira(T, 230, 268, 0.07, () => { T.ret(-124, -20, 262, 116, T.mistura(f, NOITE, 0.4)); T.ret(-132, -30, 262, 116, OSSO); for (let i = 0; i < 9; i++) linha(T, `M${-116 + i * 29} -38 v18`, NOITE, 6); for (let i = 0; i < 3; i++) { linha(T, `M-84 ${22 + i * 24} H${[92, 40, 66][i]}`, 0x2456b8, 6); linha(T, `M-116 ${20 + i * 24} l8 8 l14 -18`, 0xb3261e, 6); } });
    const p = T.caminho('M92 214 C88 112 142 62 208 62 C276 62 326 112 324 208 Q208 178 92 214 Z', b); volume(T, p, b, 92, 62, 234, 152); linha(T, 'M208 62 Q166 118 160 196 M208 62 Q252 118 258 194', esc, 5); T.circ(208, 60, 12, esc);
    T.oval(208, 138, 39, 35, 0xcfc4a0); bola(T, 208, 138, 27, OSSO);
    const aba = T.caminho('M74 214 Q208 166 342 208 Q378 230 374 266 Q300 222 204 230 Q112 234 42 270 Q38 234 74 214 Z', esc); T.reticula(40, 170, 338, 100, NOITE, (u, v) => (v - 0.3) * 0.7, { passo: 11, dentro: aba }); linha(T, 'M78 222 Q208 178 338 216', T.mistura(b, OSSO, 0.35), 4);
    gira(T, 356, 314, 0.9, () => { T.ret(-9, -74, 18, 112, 0xe0a92e); T.forma([[-9, 38], [9, 38], [0, 62]], OSSO); T.ret(-9, -74, 18, 18, 0xe2472f); });
  },
  // Número de peneira preso com alfinete, e o pastel que salvou o dia.
  binho(T) {
    fundo(T, 0x3b6fc4);
    gira(T, 168, 166, -0.09, () => { T.forma([[-112, -106], [118, -106], [118, 104], [-112, 104]], T.mistura(0x3b6fc4, NOITE, 0.4)); T.forma([[-120, -116], [110, -116], [110, 60], [82, 94], [-120, 94]], OSSO); T.forma([[110, 60], [82, 94], [78, 58]], T.mistura(OSSO, NOITE, 0.25)); T.meio('47', -96, -74, 186, 144, NOITE); linha(T, 'M-46 -98 H34', 0xd6dade, 9); T.circ(-50, -98, 11, 0xd6dade); T.ret(22, -108, 26, 20, 0xe2472f); });
    const c = 0xe0942f; T.caminho('M168 358 Q176 236 286 226 Q388 232 390 336 Q392 356 372 360 L190 380 Q168 380 168 358 Z', T.mistura(0x3b6fc4, NOITE, 0.4)); const p = T.caminho('M156 344 Q166 222 276 212 Q378 218 380 322 Q382 342 362 346 L180 366 Q156 366 156 344 Z', c);
    volume(T, p, c, 156, 212, 226, 156); linha(T, 'M178 340 Q190 246 276 236 Q356 240 358 322', T.mistura(c, NOITE, 0.35), 5); for (let i = 0; i < 9; i++) linha(T, `M${190 + i * 20} ${362 - i * 2.2} l-4 -15`, T.mistura(c, NOITE, 0.35), 5); for (const [x, y] of [[240, 276], [292, 268], [322, 298], [262, 312]]) T.oval(x, y, 10, 7, 0xf7c878);
  },
  // Cartão de visita: o telefone já mudou três vezes.
  agente(T) {
    fundo(T, 0x5b3a78);
    gira(T, 206, 206, -0.13, () => { T.ret(-156, -88, 330, 200, T.mistura(0x5b3a78, NOITE, 0.45)); T.ret(-168, -104, 330, 200, OSSO); T.ret(-168, -104, 20, 200, 0xe0a92e); T.escrito('AGENTE DE CRAQUE', -130, -84, 262, 34, NOITE); T.ret(-130, -40, 150, 7, 0x9c94a8); T.escrito('9 9912-4470', -130, -14, 210, 38, 0x6b6478); linha(T, 'M-138 8 Q-60 -6 90 2 M-134 20 Q0 4 86 14', 0xd8392c, 9); gira(T, -14, 62, -0.05, () => T.escrito('9 9133-0808', -112, -16, 230, 40, 0x2456b8)); });
    gira(T, 352, 322, 2.4, () => { T.ret(-12, -96, 24, 150, 0x2456b8); T.forma([[-12, 54], [12, 54], [0, 84]], OSSO); T.ret(-12, -96, 24, 24, 0xe0a92e); });
  },
  // A braçadeira no braço de alguém.
  capitao(T) {
    fundo(T, 0xe8893a); const pele = NOITE, m = 0x1f7a4f, me = T.mistura(m, NOITE, 0.4), b = 0x7a4a34;
    volume(T, T.caminho('M132 300 C136 350 146 380 150 420 H262 C272 380 286 350 290 300 Z', b), b, 130, 300, 162, 110); linha(T, 'M150 366 Q206 388 280 360', T.mistura(b, NOITE, 0.5), 8);
    const manga = T.caminho('M58 -10 C76 100 84 220 106 340 Q206 372 304 334 C318 220 326 100 346 -10 Z', m); volume(T, manga, m, 58, -10, 290, 370); linha(T, 'M104 322 Q206 354 306 316', OSSO, 13);
    const p = T.caminho('M84 128 Q196 164 318 120 Q324 196 314 268 Q200 306 94 274 Q80 200 84 128 Z', 0xf4d21f); T.dentro(p, () => { T.caminho('M80 124 Q196 160 324 116 V142 Q196 186 80 150 Z M80 252 Q200 286 324 244 V276 Q200 312 80 282 Z', pele); T.escrito('C', 164, 172, 72, 80, pele); volume(T, p, 0xf4d21f, 80, 120, 244, 180); });
    linha(T, 'M96 70 Q196 96 262 62 M150 30 Q220 44 300 12', me, 7);
  },
  // Estrela dourada, polida demais.
  joia(T) {
    fundo(T, 0x1f2f66, 0.6); const o = 0xf0b52c, cla = 0xffe9a0, esc = 0xa8701a, v = (r, i) => { const a = (i / 10) * TAU - Math.PI / 2; return [200 + Math.cos(a) * r, 212 + Math.sin(a) * r]; };
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; T.forma([[200 + Math.cos(a) * 176, 212 + Math.sin(a) * 176], [200 + Math.cos(a - 0.05) * 330, 212 + Math.sin(a - 0.05) * 330], [200 + Math.cos(a + 0.05) * 330, 212 + Math.sin(a + 0.05) * 330]], 0x3f56a8); }
    // Cada ponta tem um lado na luz e um na sombra, como metal dobrado.
    for (let i = 0; i < 10; i++) { const fora = i % 2 === 0, a = v(fora ? 164 : 68, i), b = v(fora ? 68 : 164, i + 1); T.forma([[200, 212], a, b], [cla, esc, o, esc, o, esc, o, cla, o, o][i]); }
    for (const [x, y, r] of [[112, 96, 40], [306, 128, 26], [298, 330, 18]]) T.caminho(`M${x} ${y - r} Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y} Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r} Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y} Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r} Z`, 0xffffff);
  },
  // Apito e prancheta: a jogada tem seta demais.
  tecnico(T) {
    fundo(T, 0x7fae4a); T.g.save(); T.g.translate(178, 216); T.g.rotate(-0.1);
    T.ret(-118, -148, 258, 330, T.mistura(0x7fae4a, NOITE, 0.45)); T.ret(-132, -164, 258, 330, 0x8a5327); T.ret(-114, -132, 222, 280, OSSO); T.ret(-50, -182, 94, 40, 0x5b626b); T.ret(-24, -196, 42, 22, 0x5b626b);
    linha(T, 'M-96 10 H90 M-3 -112 V130', 0xb9b2a0, 5); T.g.lineWidth = 5; T.g.strokeStyle = T.tom(0xb9b2a0); T.g.beginPath(); T.g.arc(-3, 10, 38, 0, TAU); T.g.stroke();
    for (const [x, y] of [[-74, -80], [-60, 70], [40, -40]]) { linha(T, `M${x - 13} ${y - 13} l26 26 M${x + 13} ${y - 13} l-26 26`, 0xd8392c, 8); } for (const [x, y] of [[-10, -76], [64, 50]]) { T.g.lineWidth = 8; T.g.strokeStyle = T.tom(0x2456b8); T.g.beginPath(); T.g.arc(x, y, 14, 0, TAU); T.g.stroke(); }
    linha(T, 'M-60 48 C-70 -20 -10 20 14 -20 S60 -110 88 -98 M88 -98 l-24 -8 M88 -98 l-12 22', 0xd8392c, 7); T.g.restore();
    const a = 0xf4c51f; linha(T, 'M286 246 C300 160 380 170 420 110', NOITE, 11); const p = T.caminho('M196 262 H330 Q388 266 386 320 Q380 374 326 374 Q276 372 270 318 L196 306 Z', a); volume(T, p, a, 196, 262, 192, 114); T.circ(328, 320, 25, NOITE); T.caminho('M248 262 h28 v24 h-20 Z', NOITE); T.ret(186, 258, 20, 52, T.mistura(a, NOITE, 0.35)); T.circ(286, 250, 13, 0xd6dade);
  },
  // Banco Cofrinho.
  banco(T) {
    const f = 0x1f6b5c, r = 0xf09aa0, e = T.mistura(r, NOITE, 0.32); fundo(T, f); sombra(T, 206, 344, 140, 20, f);
    T.forma([[118, 290], [160, 290], [156, 346], [124, 346]], e); T.forma([[250, 290], [292, 290], [288, 346], [256, 346]], e); linha(T, 'M70 214 q-26 -4 -22 -28 q8 -16 20 0 q2 16 -18 18', r, 10);
    T.caminho('M242 132 L302 98 L300 160 Z', e); const p = T.caminho('M66 224 Q66 128 190 124 Q280 124 312 176 L350 182 Q360 184 360 196 V244 Q360 256 348 258 L318 264 Q286 316 190 316 Q66 314 66 224 Z', r); volume(T, p, r, 66, 124, 296, 194);
    T.caminho('M250 138 L300 104 Q316 150 286 172 Z', T.mistura(r, 0xffffff, 0.3)); T.circ(296, 200, 10, NOITE); T.oval(346, 206, 5, 8, e); T.oval(346, 232, 5, 8, e); T.caminho('M150 142 Q190 132 232 142', NOITE, { traco: 13 }); linha(T, 'M96 190 Q110 160 142 152', T.mistura(r, 0xffffff, 0.6), 9);
    T.circ(190, 76, 40, 0xe0a92e); T.circ(190, 76, 28, 0xf7dc84); T.escrito('$', 178, 56, 24, 40, 0xa8701a); T.meio('COFRINHO', 104, 214, 164, 40, OSSO);
  },
  // Assombro Motores: o fantasma da firma com a chave inglesa.
  oficina(T) {
    fundo(T, 0x2b2f3a, 0.9, 0x4a5166); const m = 0xd6dade, me = 0x8b929b;
    gira(T, 200, 214, 0.78, () => { for (const [d, c] of [[7, 0x15181c], [0, m]]) T.caminho(`M${-26 + d} ${-110 + d} H${26 + d} V${112 + d} H${-26 + d} Z M${-64 + d} ${-190 + d} L${-30 + d} ${-172 + d} V${-138 + d} H${30 + d} V${-172 + d} L${64 + d} ${-190 + d} Q${88 + d} ${-120 + d} ${28 + d} ${-92 + d} H${-28 + d} Q${-88 + d} ${-120 + d} ${-64 + d} ${-190 + d} Z M${-64 + d} ${192 + d} L${-30 + d} ${174 + d} V${140 + d} H${30 + d} V${174 + d} L${64 + d} ${192 + d} Q${88 + d} ${122 + d} ${28 + d} ${94 + d} H${-28 + d} Q${-88 + d} ${122 + d} ${-64 + d} ${192 + d} Z`, c); T.ret(8, -92, 12, 186, me); });
    T.circ(200, 206, 116, 0xf2662b); T.reticula(84, 90, 232, 232, 0xa83d12, (u, v) => (u + v - 1) * 0.7, { passo: 12, dentro: new Path2D('M84 206 a116 116 0 1 0 232 0 a116 116 0 1 0 -232 0 Z') }); fantasma(T, 200, 208, 162, OSSO, NOITE); T.oval(200, 220, 9, 13, NOITE);
  },
  // A chave da casa nova, com o chaveiro de casinha.
  imobiliaria(T) {
    const f = 0xefc35a, c = 0x34506e, l = T.mistura(c, 0xffffff, 0.35); fundo(T, f);
    const chave = (cor, d) => gira(T, 168 + d, 188 + d, 0.5, () => { const { g } = T; g.lineWidth = 32; g.strokeStyle = T.tom(cor); g.beginPath(); g.arc(0, -74, 50, 0, TAU); g.stroke(); T.ret(-16, -24, 32, 216, cor); T.forma([[14, 112], [66, 112], [66, 134], [48, 134], [48, 150], [66, 150], [66, 186], [14, 186]], cor); if (!d) { linha(T, 'M-46 -90 Q-36 -118 -8 -122 M-7 -16 V178', l, 7); } });
    chave(T.mistura(f, NOITE, 0.4), 12); chave(c, 0);
    linha(T, 'M210 104 Q262 96 290 150', 0xd6dade, 9); T.forma([[300, 156], [370, 218], [230, 218]], 0xd8392c); T.ret(248, 214, 104, 82, OSSO); T.ret(286, 244, 30, 52, c); T.circ(300, 190, 8, OSSO);
  },
  loja(T) {
    const f = 0xe26d5c, m = 0x2a2d33; fundo(T, f); linha(T, 'M-10 64 H410', OSSO, 15);
    linha(T, 'M200 184 V148 C200 130 236 128 236 98 C236 64 184 58 176 92', 0xd6dade, 14);
    T.caminho('M200 172 C214 172 226 182 238 190 L356 268 Q372 282 362 300 Q356 306 344 306 H56 Q44 306 38 300 Q28 282 44 268 L162 190 C174 182 186 172 200 172 Z M200 212 L98 276 H302 Z', m); T.reticula(36, 172, 330, 136, 0x6b7180, (u, v) => 0.5 - u - v * 0.2, { passo: 12, dentro: new Path2D('M200 172 C214 172 226 182 238 190 L356 268 Q372 282 362 300 H38 Q28 282 44 268 L162 190 C174 182 186 172 200 172 Z') }); T.forma([[200, 214], [100, 274], [300, 274]], f);
    linha(T, 'M286 306 Q292 324 288 336', OSSO, 4); gira(T, 290, 356, 0.12, () => { T.forma([[-34, -22], [0, -40], [34, -22], [34, 40], [-34, 40]], OSSO); T.circ(0, -22, 5, f); T.escrito('-10%', -26, -4, 52, 26, 0xd8392c); });
  },
  // Coração feito com as mãos, na frente do refletor.
  fa(T) {
    fundo(T, 0xd8457e); T.circ(200, 168, 146, 0xf7a9c4); T.reticula(20, -12, 360, 360, 0xf7a9c4, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return d < 0.8 ? 0 : 0.7 * (1 - (d - 0.8) * 4); }, { passo: 12 });
    const pele = 0x4a2a20, luz = 0x7a4a34; T.g.save();
    for (const s of [1, -1]) {
      T.g.save(); if (s < 0) { T.g.translate(400, 0); T.g.scale(-1, 1); }
      // Punho, polegar para baixo e os quatro dedos dobrando por cima até encontrar a outra mão.
      T.caminho('M-20 410 L30 300 Q34 240 58 196 L118 262 Q124 318 96 410 Z', 0x2456b8); T.caminho('M26 300 Q24 220 60 164 Q92 108 146 98 Q190 96 200 124 V158 Q184 132 158 142 Q112 160 114 204 Q124 244 172 272 Q196 284 200 306 V326 Q176 326 150 316 Q132 338 98 342 Q50 340 26 300 Z', pele);
      linha(T, 'M66 170 Q96 124 146 116 M60 196 Q88 146 134 132 M58 224 Q74 176 116 156', luz, 6); T.caminho('M24 296 L104 338 L92 366 L8 322 Z', OSSO); T.g.restore();
    }
    T.g.restore(); linha(T, 'M200 104 V156 M200 304 V326', luz, 5);
  },
  clube(T) {
    fundo(T, 0x17805a); const d = 'M200 44 Q258 82 334 78 Q344 232 280 300 Q246 336 200 360 Q154 336 120 300 Q56 232 66 78 Q142 82 200 44 Z';
    T.g.save(); T.g.translate(10, 12); T.caminho(d, T.mistura(0x17805a, NOITE, 0.45)); T.g.restore(); T.caminho(d, OSSO); T.g.save(); T.g.translate(200, 200); T.g.scale(0.86, 0.86); T.g.translate(-200, -200);
    const p = T.caminho(d, 0xf2662b); T.dentro(p, () => { T.ret(200, 40, 150, 330, 0x1f2f66); T.ret(40, 176, 320, 58, OSSO); volume(T, p, 0xf2662b, 60, 40, 280, 320, 0.6); }); T.g.restore(); bola(T, 200, 204, 50); T.caminho('M200 82 l7 16 17 2 -13 11 4 17 -15 -9 -15 9 4 -17 -13 -11 17 -2 Z', 0xf4d21f);
  },
  // Carimbo: deferido, com firma reconhecida.
  prefeitura(T) {
    const f = 0xe9dcc6, m = 0x8a4a2a; fundo(T, f); gira(T, 196, 316, -0.1, () => { T.g.lineWidth = 9; T.g.strokeStyle = T.tom(0x2456b8); T.g.strokeRect(-150, -42, 304, 88); T.escrito('DEFERIDO', -134, -26, 272, 56, 0x2456b8); });
    gira(T, 226, 150, 0.2, () => { T.oval(8, 118, 104, 16, T.mistura(f, NOITE, 0.4)); T.caminho('M-98 70 H98 Q106 70 106 80 V112 H-106 V80 Q-106 70 -98 70 Z', NOITE); T.ret(-106, 104, 212, 12, 0x2456b8); T.caminho('M-30 72 Q-14 30 -26 -10 Q-52 -30 -50 -72 Q-44 -122 0 -122 Q44 -122 50 -72 Q52 -30 26 -10 Q14 30 30 72 Z', m); volume(T, new Path2D('M-30 72 Q-14 30 -26 -10 Q-52 -30 -50 -72 Q-44 -122 0 -122 Q44 -122 50 -72 Q52 -30 26 -10 Q14 30 30 72 Z'), m, -52, -122, 104, 196, 1.2); linha(T, 'M-30 -66 Q-28 -96 -6 -104', T.mistura(m, 0xffffff, 0.5), 9); });
  },
};

export function retrato(T, id) { RETRATOS[id](T); }
