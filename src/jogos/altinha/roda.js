// A altinha em conta: quem toca, com que parte do corpo, em que batida e por onde a bola vai. Não
// sabe de tela nem de som.
//
// O tempo é o da música: todo toque cai numa batida (nos níveis altos, às vezes no meio dela). Entre
// dois toques a bola faz uma parábola de verdade até o lugar do próximo. Quem aperta atrasado amortece
// a bola no corpo por um instante: o que muda é o arco seguinte, nunca a bola de lugar.
//
//   const R = new Roda({ hs: [1, 1, 1], seed, gente: [0] })    lugares: 0 à esquerda · 1 no fundo · 2 na frente
//                    gente: os lugares das pessoas; nos outros a máquina toca, sempre na batida
//   R.comeca()       a roda vinha tocando sozinha; da próxima bola em diante é com quem joga
//   R.passo(dt) · R.aperta('pe' | 'coxa' | 'peito' | 'testa', q, t)      t: a hora do aperto (sem ela, agora)
//   R.pessoas · R.pessoa(q)      { mira, vies, certos, dados, toques, visto }   mira: 1 o de lá, -1 o de cá, 0 tanto faz
//   R.fila           os próximos toques, em ordem (campos em `toque`) · R.ult[q]: o último de cada um
//   R.onde(t, o)     a bola no tempo t · R.batida(t), R.tempo(b)   o relógio da música
//   R.sinais         o que aconteceu, para quem desenha e toca (quem lê esvazia)
//   R.fase           'roda' → 'caiu' → 'roda' ... → 'fim' · R.series: [{ n, motivo, parte }], uma por bola
//                    motivo: 'dormiu' (não apertou), 'tarde', 'cedo' ou 'trocou' (de botão) · q: de quem era
//
// A dois (docs/multiplayer.md), o comando chega uns passos depois do aperto. Por isso o toque vale
// pela hora em que a pessoa apertou na tela dela, e a bola só cai quando já se sabe (`visto`: até que
// hora da tela dela os comandos já chegaram) que ela não apertou. Nada aqui depende de quando a
// notícia chega: a roda oficial e a que cada tela adianta (R.copia()) dão na mesma.
import { Math } from '../../core/mat.js';
import { BALL } from '../../config.js';

const G = BALL.gravity, RAIO = BALL.radius, lim = (v, a, b) => (v < a ? a : v > b ? b : v), volta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const BOLAS = 3;

// Centro da bola no toque, a partir do corpo: à frente, para fora e a altura. cede: quanto a bola
// desce amortecida e quanto ainda anda para o lado (fração).
export const PARTES = {
  pe: { f: 0.35, s: 0.115, y: 0.42, cede: [0.2, 0.5] }, coxa: { f: 0.27, s: 0.115, y: 1.065, cede: [0.22, 0.5] },
  peito: { f: 0.27, s: 0, y: 1.36, cede: [0.24, 0.1] }, testa: { f: 0.125, s: 0, y: 1.845, cede: [0.16, 0.15] },
};
// Onde cada um fica e para onde olha (0 = +x, para o lado direito da tela). A mureta é em z = MURO.
export const CASA = [[-1.6, 0.25, 0], [1.2, -1.2, 2.45], [1.32, 1.2, -2.62]], MURO = -3;
export const OUTROS = [[1, 2], [0, 2], [1, 0]]; // para quem cada lugar manda: o de lá e o de cá de quem olha a tela

// de: a sequência que abre o nível · frase: quantos toques seguidos quem joga dá · troca: chance de a
// bola passar pelos dois antes de voltar · mais: de um deles dominar antes · meia: de cair no meio da batida.
export const NIVEIS = [
  { de: 0, bpm: 92, partes: { pe: 1, coxa: 0.8 }, frase: [1, 1], troca: 0, mais: 0, meia: 0 },
  { de: 10, bpm: 98, partes: { pe: 1, coxa: 0.8, peito: 0.75 }, frase: [1, 2], troca: 0.2, mais: 0.15, meia: 0 },
  { de: 24, bpm: 106, partes: { pe: 1, coxa: 0.8, peito: 0.8, testa: 0.8 }, frase: [1, 3], troca: 0.3, mais: 0.25, meia: 0 },
  { de: 45, bpm: 114, partes: { pe: 1, coxa: 0.9, peito: 0.8, testa: 0.9 }, frase: [2, 3], troca: 0.35, mais: 0.3, meia: 0 },
  { de: 80, bpm: 122, partes: { pe: 1, coxa: 0.9, peito: 0.8, testa: 0.9 }, frase: [2, 4], troca: 0.4, mais: 0.3, meia: 0.2 },
  { de: 130, bpm: 130, partes: { pe: 1, coxa: 1, peito: 0.8, testa: 1 }, frase: [3, 5], troca: 0.4, mais: 0.3, meia: 0.35 },
];
const VITRINE = { bpm: 98, partes: { pe: 1, coxa: 0.8, peito: 0.7, testa: 0.7 }, frase: [1, 3], troca: 0.5, mais: 0.3, meia: 0 };
const pulso = (n) => Math.min(160, NIVEIS[5].bpm + 4 * Math.floor(Math.max(0, n - NIVEIS[5].de) / 40)); // bpm do último nível, que segue subindo

// Tempo do aperto, em segundos a partir da hora certa (ANTES do toque): de CEDO a TARDE vale, a até
// CERTO dela vale dois. A janela fecha um pouco a cada nível, e segue fechando no último.
const ANTES = 0.02, CEDO = -0.18, TARDE = 0.13, CERTO = 0.065, RESTA = 0.03; // RESTA: do aperto ao toque, no mínimo
const TRAVA = 0.22; // s sem ouvir botão depois de um aperto à toa: esmurrar o controle não serve
const FOGE = 0.9;   // m/s²: a bola rolando no cimento
const CHAO = 1.5;   // s entre a última bola chegar à rua e a rodada acabar

// O sorteio de rng() (render/env/common.js), com a conta guardada na roda: uma cópia dela segue sorteando igual.
const sorteio = (R) => () => { R.s = (R.s + 0x6d2b79f5) >>> 0; let t = R.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Roda {
  constructor({ hs = [1, 1, 1], seed = 1, gente = [0] } = {}) {
    Object.assign(this, { hs, s: seed >>> 0, t: 0, auto: true, fase: 'roda', fila: [], ult: [null, null, null], sinais: [], series: [], n: 0, base: 0, era: 0, vale: false, chama: null, livre: null, treino: [], foi: 0, quer: false, deu: -1 }); this.r = sorteio(this);
    // vies: o costume dela com a hora · trava: até quando não ouve botão · para: a quem mandou por último.
    this.pessoas = gente.map((q, i) => ({ q, mira: 0, vies: 0, certos: 0, dados: 0, toques: 0, trava: 0, para: gente.length > 1 ? 3 - q - gente[1 - i] : 1, visto: null })); this.maquinas = [0, 1, 2].filter((q) => !gente.includes(q));
    this.comp = [{ b: 0, t: 0, s: 60 / VITRINE.bpm }];
    // Começa com a bola no ar, vinda de um deles.
    const a = this.toque(this.maquinas[0], 'pe', 1, 0); this.ult[a.q] = a; this.frase(a); this.voa(0, a, this.fila[0]);
  }

  pessoa(q) { return this.pessoas.find((p) => p.q === q); }
  // Outra roda igual a esta, que segue sem mexer nela.
  copia() {
    const o = Object.assign(Object.create(Roda.prototype), this), m = new Map(), c = (x) => { if (x && !m.has(x)) m.set(x, { ...x }); return x && m.get(x); };
    return Object.assign(o, { r: sorteio(o), fila: this.fila.map(c), ult: this.ult.map(c), pessoas: this.pessoas.map(c), series: this.series.map(c), livre: c(this.livre), comp: this.comp.slice(), treino: this.treino.slice(), sinais: [] });
  }

  // A pessoa foi embora: o lugar dela passa a tocar sozinho, e a frase que ela devia já emenda na de quem ficou.
  larga(q) {
    this.pessoas = this.pessoas.filter((p) => p.q !== q); this.maquinas = [0, 1, 2].filter((o) => !this.pessoa(o));
    for (const c of this.fila) if (c.q === q && c.p === null) c.auto = true;
    const c = this.fila[this.fila.length - 1]; if (c && c.q === q && !this.auto) { c.fim = false; this.frase(c); }
  }
  // O que tem de ser igual nas duas máquinas.
  numeros() { const v = this.voo, c = this.fila[0] || this.ult[0] || v; return [this.t, this.s, this.n, this.base, this.series.length, this.fila.length, this.foi, this.livre ? this.livre.fim || 1 : 0, v.t, v.x, v.y, v.z, v.vx, v.vy, v.vz, c.t, c.x, c.y, c.z, c.p || 0, c.tc || 0, ...this.pessoas.flatMap((p) => [p.vies, p.trava, p.certos, p.dados, p.para])]; }

  // ---------- relógio da música ----------

  tempo(b) { let c = this.comp[0]; for (const q of this.comp) if (q.b <= b + 1e-9) c = q; return c.t + (b - c.b) * c.s; }
  batida(t) { let c = this.comp[0]; for (const q of this.comp) if (q.t <= t + 1e-9) c = q; return c.b + (t - c.t) / c.s; }
  // O andamento só muda do último toque marcado em diante: o que já está no ar não muda de hora.
  anda(bpm, b) { const s = 60 / bpm, u = this.comp[this.comp.length - 1]; if (Math.abs(u.s - s) < 1e-6) return; this.comp.push({ b, t: this.tempo(b), s }); if (this.comp.length > 6) this.comp.shift(); }

  get nivel() { let k = this.base; NIVEIS.forEach((q, i) => { if (this.n >= q.de && i > k) k = i; }); return k; }
  get regra() { return this.auto ? VITRINE : NIVEIS[this.nivel]; }
  get bpm() { return this.auto ? VITRINE.bpm : this.nivel < 5 ? NIVEIS[this.nivel].bpm : pulso(this.n); }
  get melhor() { return Math.max(this.vale ? this.n : 0, ...this.series.map((q) => q.n)); }

  // ---------- marcar os toques ----------

  // q toca com a parte na batida b; i: 0 esquerda, 1 direita. x, y, z: a bola; px, pz, yaw: o corpo.
  // de: de onde ela vem (o corpo vira um pouco para lá). p: quando quem joga apertou; tc: quando o toque saiu.
  toque(q, parte, i, b, { de = null, perto = null, y = null } = {}) {
    const P = PARTES[parte], r = this.r, [cx, cz, c0] = CASA[q], gente = this.pessoa(q), solto = perto ? 0.05 : gente ? 0.13 : 0.22, a = r() * 6.283, d = Math.sqrt(r()) * solto, px = (perto ? perto.px : cx) + Math.cos(a) * d, pz = (perto ? perto.pz : cz) + Math.sin(a) * d;
    const yaw = perto ? perto.yaw : c0 + (de ? 0.55 * lim(volta(Math.atan2(de.z - pz, de.x - px) - c0), -1, 1) : 0), f = P.f + (r() - 0.5) * 0.03, s = P.s ? (i ? 1 : -1) * (P.s + (r() - 0.5) * 0.02) : (r() - 0.5) * 0.02, c = Math.cos(yaw), k = Math.sin(yaw), h = y ?? (P.y > 1.03 ? 1.03 + (P.y - 1.03) * this.hs[q] : P.y);
    return { q, parte, i, b, t: this.tempo(b), x: px + c * f - k * s, y: h, z: pz + k * f + c * s, px, pz, yaw, fim: false, auto: this.auto || !gente, p: null, tc: null, nota: 0, e: 0, mira: null };
  }
  // O próximo toque depois de `a`. A bola precisa sair subindo e chegar caindo: se não dá tempo numa
  // batida, espera a seguinte.
  poe(a, q, parte, { i = null, meia = false } = {}) {
    const passe = a.q !== q, quebra = a.b % 1 !== 0, L = passe ? (quebra ? [1.5, 2.5, 3.5] : [2, 3, 4]) : quebra || meia ? [1.5, 2.5] : [1, 2, 3], min = passe ? 0.82 : 0.4;
    const lado = i ?? (passe ? (this.r() < 0.62 ? 1 : 0) : a.parte === parte || this.r() < 0.6 ? 1 - a.i : a.i), c = this.toque(q, parte, lado, a.b + L[0], passe ? { de: a } : { perto: a });
    for (const d of L) { c.b = a.b + d; c.t = this.tempo(c.b); const T = c.t - this.tempo(a.b), v = (c.y - a.y) / T + (G * T) / 2; if (T >= min && v >= 0.5 && v - G * T <= -1.2) break; }
    this.fila.push(c); return c;
  }
  sorteia(P, antes) {
    // Peito duas vezes seguidas não sai; pé e coxa repetem, trocando de lado.
    const L = Object.entries(P).filter(([k]) => !(antes && antes.parte === k && (k === 'peito' || (k === 'testa' && this.r() < 0.6)))); let s = L.reduce((q, [, w]) => q + w, 0) * this.r();
    for (const [k, w] of L) if ((s -= w) <= 0) return k; return 'pe';
  }
  // Com quem fica a bola que vem da máquina: a dois, quase sempre com quem não a mandou.
  proxima() { const [a, b] = this.pessoas; return !b ? a.q : (this.deu === a.q) === (this.r() < 0.7) ? b.q : a.q; }
  // Quem joga: de um a cinco toques até devolver.
  frase(a, q = this.proxima()) {
    const N = this.regra, r = this.r, n = N.frase[0] + Math.floor(r() * (N.frase[1] - N.frase[0] + 1)); let c = a;
    for (let k = 0; k < n; k++) c = this.poe(c, q, this.treino.shift() ?? this.sorteia(N.partes, k ? c : null), { meia: k > 0 && k < n - 1 && r() < N.meia });
    c.fim = true; this.chama = !this.auto && this.nivel > 0 && r() < 0.36 ? { q: OUTROS[q][r() < 0.5 ? 0 : 1], de: q, t: a.t } : null;
  }
  // A bola saiu de quem joga para q: outra pessoa já joga; a máquina dá um ou dois toques, e volta.
  planeja(a, q) {
    if (this.pessoa(q) && !this.auto) { this.frase(a, q); return; }
    const outro = 3 - q - a.q;
    const N = this.regra, r = this.r; let c = this.poe(a, q, this.sorteia(N.partes)); if (r() < N.mais) c = this.poe(c, q, this.sorteia(N.partes, c));
    if (r() < N.troca && (this.auto || !this.pessoa(outro))) c = this.poe(c, outro, this.sorteia(N.partes)); this.frase(c);
  }

  // ---------- a bola ----------

  voa(t, P, n) { const T = n.t - t; this.livre = null; this.voo = { t, x: P.x, y: P.y, z: P.z, vx: (n.x - P.x) / T, vy: (n.y - P.y) / T + (G * T) / 2, vz: (n.z - P.z) / T }; }
  onde(t, o = {}) {
    if (this.livre) return this.solta(t, o); const v = this.voo, c = this.fila[0], T = Math.max(0, Math.min(t, c.t) - v.t); o.x = v.x + v.vx * T; o.y = v.y + v.vy * T - (G * T * T) / 2; o.z = v.z + v.vz * T;
    // Passou da hora: ela cede com o corpo, perdendo a velocidade, e espera.
    if (t > c.t) { const [fundo, anda] = PARTES[c.parte].cede, vy = v.vy - G * T, D = (2 * fundo) / Math.max(1, -vy), q = Math.min(D, t - c.t), k = q - (q * q) / (2 * D); o.x += v.vx * anda * k; o.y += vy * k; o.z += v.vz * anda * k; }
    return o;
  }
  // Bola que caiu: trechos em sequência, quicando, rolando, ou indo embora.
  solta(t, o) { const L = this.livre; let s = L.T[0]; for (const q of L.T) if (q.t <= t) s = q; const T = Math.min(Math.max(0, t - s.t), s.rola ? s.v / FOGE : 9), d = s.d + s.v * T - (s.rola ? (FOGE * T * T) / 2 : 0); o.x = L.x + L.ux * d; o.z = L.z + L.uz * d; o.y = s.rola ? RAIO : s.y + s.vy * T - (G * T * T) / 2; return o; }
  // Quica e rola de P até parar em (x, z): a velocidade de saída é a que dá essa distância.
  rolaAte(P, x, z, vy, t0) {
    const D = Math.hypot(x - P.x, z - P.z) || 1, conta = (v) => {
      const T = []; let y = P.y, sobe = vy, d = 0, t = t0;
      for (let k = 0; k < 5; k++) { const dt = (sobe + Math.sqrt(sobe * sobe + 2 * G * Math.max(0, y - RAIO))) / G; T.push({ t, y, vy: sobe, d, v }); d += v * dt; t += dt; y = RAIO; sobe = (G * dt - T[k].vy) * 0.52; v *= 0.82; if (sobe < 0.6) break; }
      T.push({ t, d, v, rola: true }); return { T, D: d + (v * v) / (2 * FOGE), fim: t + v / FOGE };
    };
    let a = 0.2, b = 9; for (let k = 0; k < 26; k++) { const m = (a + b) / 2; if (conta(m).D > D) b = m; else a = m; }
    this.livre = { x: P.x, z: P.z, ux: (x - P.x) / D, uz: (z - P.z) / D, i: 0, ...conta(a) };
  }

  // ---------- quem joga ----------

  comeca() {
    Object.assign(this, { auto: false, treino: ['pe', 'coxa'], vale: false, n: 0, base: 0, era: 0, series: [] }); const c = this.fila[0]; this.fila.length = 1; this.chama = null;
    // Fica a bola que está no ar. Se é de uma pessoa, ainda sai sozinha; se é da máquina, já volta para ela.
    this.anda(this.bpm, c.b); if (this.pessoa(c.q)) c.fim = true; else this.frase(c);
  }
  // Mais uma rodada. Com a bola na laje, ela segue de onde está e só a conta zera; se foi para a rua,
  // termina de cair e a rua devolve por cima da mureta.
  recomeca() {
    const rua = this.foi || this.fase === 'fim'; Object.assign(this, { n: 0, series: [], quer: this.t < this.foi - CHAO }); for (const p of this.pessoas) Object.assign(p, { certos: 0, dados: 0, toques: 0, trava: 0 }); if (this.quer) return;
    this.foi = 0; if (!rua) { this.comeca(); return; }
    Object.assign(this, { fase: 'roda', treino: ['pe'], vale: false, n: 0, base: 0, era: 0, series: [], livre: null }); this.anda(this.bpm, this.batida(this.t)); this.fila.length = 0; this.ult.fill(null);
    const c = this.toque(this.maquinas[0], 'peito', 0, Math.ceil(this.batida(this.t) + 4.5), { de: { x: 0.5, z: MURO } }); this.fila.push(c); this.voa(c.t - 2.35, { x: 0.3, y: -11, z: -7.5 }, c); this.frase(c); this.sinais.push({ tipo: 'devolve', t: c.t - 2.35 });
  }
  // A hora do aperto, para desenhar. Não segue o costume de quem joga: um correria atrás do outro.
  hora(c) { return c.t - ANTES; }
  janela(c) { const k = Math.max(0.5, 1 - 0.05 * this.nivel - Math.max(0, this.n - NIVEIS[5].de) / 900), h = this.hora(c) + this.pessoa(c.q).vies; return [h + CEDO * k, h - CERTO * k, h + CERTO * k, h + TARDE * k]; }
  vez(q = this.pessoas[0].q) { const c = this.fila.find((o) => o.q === q); return c && !c.auto && c.p === null ? c : null; }

  aperta(parte, q = this.pessoas[0].q, t = this.t) {
    const p = this.pessoa(q), ja = this.fila[0]; if (p.visto !== null && ja && ja === this.vez(q) && t > this.janela(ja)[3]) this.cai(ja, this.janela(ja)[3]); // (o aperto chegou junto com a notícia de que era tarde)
    const d = this.ult[q], s = this.series[this.series.length - 1]; if (this.fase === 'caiu' && s && s.q === q && d.p === null && parte === d.parte && t < d.t + 0.4) { d.p = t; this.mede(p, t - this.hora(d)); s.motivo = 'tarde'; return; } // chegou tarde: vale para a medida
    const c = this.fase === 'roda' && !this.auto ? this.vez(q) : null; if (!c) return;
    const [cedo, a, b] = this.janela(c), preso = t < p.trava;
    if (preso || t < cedo || parte !== c.parte) { p.trava = t + TRAVA; if (t > cedo - 0.5) c.erro = parte !== c.parte ? 'trocou' : 'cedo'; this.sinais.push({ tipo: 'nada', q, parte, i: c.i, t }); return; }
    const h = this.hora(c); c.p = t; c.tc = Math.max(c.t, t + RESTA); c.e = t - h - p.vies; c.nota = t >= a && t <= b ? 2 : 1; if (p.visto !== null) c.mira = p.mira;
    this.mede(p, t - h);
  }
  // Quem aperta sempre um pouco antes ou depois (ou joga numa TV que atrasa) passa a ser medido por aí.
  mede(p, e) { p.vies = lim(p.vies + (e - p.vies) * Math.max(0.1, 0.4 / (1 + p.dados * 0.2)), -0.03, 0.09); }

  // ---------- um passo ----------

  passo(dt) {
    this.t += dt;
    if (this.livre) { const L = this.livre; while (L.i + 1 < L.T.length && L.T[L.i + 1].t <= this.t) { L.i++; const s = L.T[L.i]; if (!s.rola || L.i === 1) this.sinais.push({ tipo: 'quica', f: lim((s.vy || 0.5) / 3, 0.12, 1), t: s.t }); } }
    if (this.quer && this.t >= this.foi - CHAO) this.recomeca();
    if (this.fase === 'caiu' && this.foi && this.t > this.foi) { this.fase = 'fim'; this.foi = 0; this.sinais.push({ tipo: 'fim' }); }
    while (this.fila.length) {
      const c = this.fila[0], tc = c.auto ? c.t : c.tc; if (tc !== null) { if (this.t < tc) break; this.toca(c, tc); continue; }
      const { visto } = this.pessoa(c.q), fim = this.janela(c)[3]; if ((visto ?? this.t) > fim) this.cai(c, visto === null ? this.t : fim); break;
    }
  }
  toca(c, tc) {
    const B = this.onde(tc); c.tc = tc; c.x = B.x; c.y = B.y; c.z = B.z; this.fila.shift(); this.ult[c.q] = c; if (this.fase === 'caiu') this.fase = 'roda';
    const p = this.pessoa(c.q); if (p && !c.auto) { this.vale = true; p.dados++; p.toques++; if (c.nota > 1) p.certos++; } const vale = this.vale ? c.nota || 1 : 0; this.n += vale;
    let q = -1; if (p && c.fim) { const [la, ca] = OUTROS[c.q], mira = c.mira ?? p.mira; q = p.para = this.auto ? (this.r() < 0.5 ? la : ca) : mira > 0 ? la : mira < 0 ? ca : p.para === la ? ca : la; this.deu = c.q; if (this.chama && this.chama.q === q && this.vale) { this.n += 3; this.sinais.push({ tipo: 'atendeu', q, de: c.q }); } this.chama = null; }
    this.sinais.push({ tipo: 'toque', q: c.q, parte: c.parte, i: c.i, nota: c.nota, n: this.n, vale, para: q, x: c.x, y: c.y, z: c.z, t: tc, b: c.b, auto: c.auto });
    const k = this.auto ? 0 : this.nivel; if (k > this.era) { this.era = k; this.sinais.push({ tipo: 'nivel', k }); } this.anda(this.bpm, this.fila.length ? this.fila[this.fila.length - 1].b : c.b);
    if (q >= 0) this.planeja(c, q); this.voa(tc, B, this.fila[0]);
  }
  // Não tocou a tempo: a bola morre no corpo, cai e rola até um deles, que a levanta de novo. A última
  // sai de canela, por cima da mureta. t: a hora em que se perdeu (a dois, a notícia vem depois dela).
  cai(c, t) {
    const B = this.onde(t), motivo = c.erro || 'dormiu', ultima = this.series.length + 1 >= BOLAS; this.series.push({ n: this.vale ? this.n : 0, motivo, parte: c.parte, q: c.q }); this.sinais.push({ tipo: 'caiu', q: c.q, n: this.vale ? this.n : 0, motivo, parte: c.parte, i: c.i, ultima, x: B.x, y: B.y, z: B.z });
    this.base = Math.max(0, this.nivel - 2); this.era = this.base; this.n = 0; this.vale = false; this.fase = 'caiu'; this.fila.length = 0; this.chama = null; this.ult[c.q] = c; this.deu = c.q; c.tc = t; c.x = B.x; c.y = B.y; c.z = B.z;
    if (ultima) { const vz = -(B.z - MURO + 0.5) / 1.02, vx = 0.9, v = Math.hypot(vx, vz), vy = 6.7; this.livre = { x: B.x, z: B.z, ux: vx / v, uz: vz / v, i: 0, T: [{ t, y: B.y, vy, d: 0, v }] }; const cai = (vy + Math.sqrt(vy * vy + 2 * G * (B.y + 11))) / G; this.sinais.push({ tipo: 'rua', t: t + cai }); this.foi = t + cai + CHAO; return; }
    const q = this.maquinas[this.series.length % this.maquinas.length], volta_ = this.proxima(), [hx, hz] = CASA[q], ang = Math.atan2(CASA[volta_][1] - hz, CASA[volta_][0] - hx), px = hx + Math.cos(ang) * 0.4, pz = hz + Math.sin(ang) * 0.4, fx = px + Math.cos(ang) * 0.34 - Math.sin(ang) * 0.1, fz = pz + Math.sin(ang) * 0.34 + Math.cos(ang) * 0.1;
    this.comp = this.comp.filter((s) => s.t <= t); this.rolaAte(B, fx, fz, 1.1, t); const b = Math.ceil(this.batida(this.livre.fim - 0.45)), a = this.toque(q, 'pe', 1, b, { y: RAIO }), F = this.solta(a.t, {}); Object.assign(a, { x: F.x, z: F.z, px: F.x - Math.cos(ang) * 0.34 + Math.sin(ang) * 0.1, pz: F.z - Math.sin(ang) * 0.34 - Math.cos(ang) * 0.1, yaw: ang, levanta: true });
    this.anda(this.bpm, b); a.t = this.tempo(b); this.fila.push(a); for (const p of this.pessoas) p.para = q; this.treino = this.base ? [] : ['pe']; this.frase(a, volta_);
  }
}
