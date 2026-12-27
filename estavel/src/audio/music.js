// Trilha dos menus: uma batucada pequena e seca, composta e sintetizada aqui. Nada é
// baixado e nada é copiado: os toques são os da percussão de samba (surdo, caixa,
// tamborim, ganzá, agogô, palma) e um baixo que anda por baixo.
//
//   Instrumentos  makeKit(): cada toque é calculado uma vez, por soma de modos de
//                 vibração e ruído filtrado, e guardado. Tocar é só disparar a amostra.
//                 kitPronto() empresta as mesmas amostras aos jogos da cidade.
//   Composição    Batucada: escolhe parte, levada e virada, frase por frase. Não há laço:
//                 as partes se alternam entre cheias e vazias e as levadas são sorteadas.
//   Execução      Music: agenda as frases um pouco adiante, na mesa de som do jogo
//                 (bus "music" de sound.js), e mistura conforme a cena.
//
// Cenas (setScene): 'cheio' menu principal · 'meio' escolha de time e criação ·
// 'leitura' só pulso e textura · 'abertura' lá atrás, abafada · 'fora' silêncio.
const RATE = 44100, TAU = Math.PI * 2;

// Sorteio com semente (mulberry32): o mesmo número dá a mesma música, para conferir.
const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- instrumentos ----------

const buf = (s) => new Float32Array(Math.round(s * RATE));

// Soma de modos: [frequência, amplitude, queda (s até 1/e)]. bend: o quanto a pele
// começa mais aguda por estar esticada pela batida, e em quanto tempo assenta.
function ring(out, modes, { bend = 0, settle = 0.03 } = {}) {
  for (const [f, a, d] of modes) {
    const k = Math.exp(-1 / (d * RATE)), kb = Math.exp(-1 / (settle * RATE)), w = (TAU * f) / RATE;
    for (let i = 0, e = a, b = bend, ph = 0; i < out.length && e > 1e-5; i++) { out[i] += Math.sin(ph) * e; ph += w * (1 + b); e *= k; b *= kb; }
  }
  return out;
}

// Ruído filtrado com ataque e queda. bands: [tipo, frequência, Q], em série. grain > 1:
// poucos grãos fortes e muitos fracos, como as contas do ganzá.
function hiss(out, rnd, bands, { attack = 0.0006, fall = 0.02, gain = 1, at = 0, grain = 1 } = {}) {
  const i0 = Math.round(at * RATE), n = Math.min(out.length - i0, Math.round((attack + fall * 8) * RATE)), x = new Float32Array(n), na = attack * RATE;
  for (let i = 0; i < n; i++) { const r = rnd() * 2 - 1; x[i] = grain === 1 ? r : Math.sign(r) * Math.abs(r) ** grain; }
  for (const [type, f, q] of bands) filter(x, type, f, q);
  let top = 1e-9;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(x[i]));
  for (let i = 0; i < n; i++) out[i0 + i] += (x[i] / top) * gain * (i < na ? i / na : Math.exp(-(i - na) / (fall * RATE)));
  return out;
}

// Filtro de segunda ordem (fórmulas usuais de RBJ), no próprio vetor.
function filter(x, type, f, q) {
  const w = (TAU * f) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const [b0, b1, b2] = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'high' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
}

// Pico em 1 e as duas pontas em zero: nenhuma amostra estala ao entrar ou ao acabar.
function finish(x, fade = 0.012) {
  let top = 1e-9;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const n = Math.round(fade * RATE);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] / top) * Math.min(1, i / 12, (x.length - 1 - i) / n);
  return x;
}

// Surdo: couro grande, quase só o fundamental, com a maçaneta de feltro na frente.
const surdo = (rnd, f, open, felt = 1) => {
  const x = ring(buf(open ? 0.95 : 0.3), [[f, 1, open ? 0.17 : 0.045], [f * 1.52, 0.34, open ? 0.075 : 0.03], [f * 2.04, 0.2, 0.045], [f * 2.68, 0.1, 0.028], [f * 3.9, 0.05, 0.016]], { bend: 0.1, settle: 0.034 });
  hiss(x, rnd, [['low', 620, 0.7]], { attack: 0.0015, fall: 0.013, gain: 0.42 * felt });
  return finish(hiss(x, rnd, [['band', 1500, 0.8]], { fall: 0.006, gain: 0.07 * felt }), open ? 0.05 : 0.02);
};

// Caixa: a pele fala pouco; quem aparece é a esteira. hit 0 = toque fantasma, 1 = acento.
const caixa = (rnd, hit) => {
  const t = 0.97 + rnd() * 0.06, x = ring(buf(0.1 + 0.14 * hit), [[186 * t, 0.2 + 0.14 * hit, 0.02 + 0.014 * hit], [331 * t, 0.16, 0.018], [517 * t, 0.1, 0.012]], { bend: 0.05, settle: 0.012 });
  hiss(x, rnd, [['high', 1700, 0.7], ['low', 8600, 0.6]], { attack: 0.0012, fall: 0.014 + 0.03 * hit, gain: 1 });
  if (hit > 0.7) ring(x, [[840 * t, 0.34, 0.011], [1730 * t, 0.2, 0.007]]); // aro junto da pele
  return finish(x);
};

// Tamborim: seis polegadas de pele muito esticada, baqueta de nylon.
const tamborim = (rnd, open) => {
  const f = 772 * (0.985 + rnd() * 0.03), k = open ? 1 : 0.42;
  const x = ring(buf(open ? 0.13 : 0.06), [[f, 0.5, 0.019 * k], [f * 1.59, 0.7, 0.015 * k], [f * 2.14, 0.7, 0.013 * k], [f * 2.65, 0.55, 0.011 * k], [f * 3.5, 0.45, 0.009 * k], [f * 4.6, 0.3, 0.006 * k]], { bend: 0.035, settle: 0.008 });
  return finish(hiss(x, rnd, [['band', open ? 3600 : 2100, 0.8]], { fall: open ? 0.0055 : 0.004, gain: open ? 1.1 : 0.6 }), 0.008);
};

// Ganzá: contas batendo na lata; a ida é mais longa que a volta.
const ganza = (rnd, go) => finish(hiss(buf(go ? 0.13 : 0.1), rnd, [['high', 4600, 0.7], ['low', 11500, 0.6]], { attack: go ? 0.014 : 0.008, fall: go ? 0.021 : 0.014, grain: 2.2 }), 0.01);

// Agogô: ferro, com parciais fora da série harmônica.
const agogo = (rnd, f) => {
  const x = ring(buf(0.55), [[f, 0.55, 0.085], [f * 1.47, 0.22, 0.05], [f * 2.09, 0.6, 0.07], [f * 2.56, 0.45, 0.055], [f * 3.39, 0.4, 0.04], [f * 4.31, 0.28, 0.026], [f * 5.7, 0.16, 0.016]], { bend: 0.004, settle: 0.01 });
  return finish(hiss(x, rnd, [['band', 5200, 1]], { fall: 0.0025, gain: 0.3 }), 0.03);
};

// Palma de roda: quatro pessoas, nunca juntas de verdade.
const palma = (rnd) => {
  const x = buf(0.17);
  for (let i = 0; i < 4; i++) hiss(x, rnd, [['band', 1050 + rnd() * 500, 1.1], ['high', 500, 0.7]], { at: i * 0.0035 + rnd() * 0.004, fall: 0.011 + rnd() * 0.006, gain: 0.5 + rnd() * 0.5 });
  return finish(hiss(x, rnd, [['band', 1900, 0.6]], { at: 0.012, fall: 0.03, gain: 0.16 }));
};

// Baixo: corda de náilon puxada com o dedo perto da boca.
const baixo = (rnd, f) => {
  const m = Array.from({ length: 9 }, (_, i) => i + 1).map((k) => [f * k * (1 + 0.0002 * k * k), Math.abs(Math.sin(k * Math.PI * 0.19)) / k ** 0.7, 0.5 / (1 + 0.45 * (k - 1))]);
  return finish(hiss(ring(buf(1.5), m), rnd, [['low', 1100, 0.7]], { attack: 0.002, fall: 0.007, gain: 0.16 }), 0.2);
};

// Cavaquinho: corda de aço curta, palhetada. Só a laje usa (jogos/altinha/som.js).
export const cavaquinho = (f, rnd = dice(11)) => {
  const m = Array.from({ length: 13 }, (_, i) => i + 1).map((k) => [f * k * (1 + 0.0004 * k * k), Math.abs(Math.sin(k * Math.PI * 0.14)) / k ** 0.45, 0.2 / (1 + 0.3 * (k - 1))]);
  return finish(hiss(ring(buf(0.8), m), rnd, [['band', 3800, 0.8]], { fall: 0.0035, gain: 0.35 }), 0.1);
};

export const BASS = [-5, -1, 3, 7]; // semitons a partir do lá 110 Hz: uma amostra a cada quatro

// Lista de [nome, função]: 33 amostras, feitas aos poucos para não engasgar a tela.
export function kitList(seed = 7) {
  const r = dice(seed), L = [], add = (name, n, fn) => { for (let i = 0; i < n; i++) L.push([name, fn]); };
  add('surdo1', 2, () => surdo(r, 61.5 * (0.997 + r() * 0.006), true)); add('surdo2', 2, () => surdo(r, 79 * (0.997 + r() * 0.006), true, 0.8));
  add('surdo2m', 2, () => surdo(r, 80, false)); add('surdo3', 2, () => surdo(r, 103, true, 1.2));
  add('caixa0', 4, () => caixa(r, 0.1 + r() * 0.15)); add('caixa1', 3, () => caixa(r, 0.95));
  add('tamborim0', 3, () => tamborim(r, false)); add('tamborim1', 3, () => tamborim(r, true));
  add('ganza0', 3, () => ganza(r, true)); add('ganza1', 3, () => ganza(r, false));
  add('agogo0', 1, () => agogo(r, 659.3)); add('agogo1', 1, () => agogo(r, 880));
  add('palma', 3, () => palma(r));
  BASS.forEach((s, i) => add(`baixo${i}`, 1, () => baixo(r, 110 * 2 ** (s / 12))));
  return L;
}
export function makeKit(seed) { const kit = {}; for (const [name, fn] of kitList(seed)) (kit[name] ||= []).push(fn()); return kit; }
// O kit que a trilha já calculou; quem chega antes dela calcula na hora.
let pronto = null;
export const kitPronto = () => (pronto ||= makeKit());
export const amostra = (ctx, x) => { const b = ctx.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); return b; };

// ---------- composição ----------

export const BEAT = 0.606;            // s: 99 por minuto, andamento de samba de roda
export const PHRASE = BEAT * 4;       // dois compassos de dois tempos, 16 passos
// O balanço: a terceira e a quarta semicolcheias de cada tempo chegam antes da hora.
export const SWING = [0, 0.254, 0.478, 0.727];
const at = (step) => (Math.floor(step / 4) + SWING[step % 4]) * BEAT;

const TAMBORIM = [[0, 2, 4, 5, 7, 9, 11, 13, 14], [1, 3, 5, 6, 8, 10, 12, 13, 15], [0, 3, 6, 10, 13], [2, 5, 7, 10, 12, 15], [0, 2, 5, 7, 10, 13]];
const CAIXA = [[0, 3, 6, 8, 11, 14], [0, 3, 5, 8, 10, 13], [2, 5, 7, 10, 13, 15], [0, 3, 6, 10, 12]];
const CORTE = [[3, 6, 10, 14], [6, 7, 11, 14], [2, 3, 10, 11], [7, 10, 15]];
const PALMA = [[0, 3, 6, 10, 12], [2, 6, 10, 14], [0, 3, 6, 8, 11, 14]];
// Agogô: passo e sino (0 grave, 1 agudo).
const AGOGO = [[[0, 1], [2, 1], [5, 0], [7, 0], [10, 1], [12, 0], [14, 0]], [[0, 0], [3, 1], [6, 1], [8, 0], [11, 1], [13, 1]], [[0, 1], [3, 0], [4, 0], [7, 1], [10, 1], [12, 0]], [[2, 1], [3, 1], [6, 0], [10, 1], [11, 1], [14, 0]]];
// Baixo: passo, grau ('r' tônica, 'q' quinta, 't' terça, 'p' passagem para o próximo
// acorde), força e duração em passos.
const LINHA = [
  [[0, 'r', 0.9, 3], [3, 'q', 0.5, 1], [4, 'q', 1, 3], [7, 'r', 0.55, 1], [8, 'r', 0.9, 3], [11, 'q', 0.5, 1], [12, 'q', 0.95, 2], [14, 'p', 0.6, 2]],
  [[0, 'r', 1, 5], [6, 't', 0.55, 2], [8, 'q', 0.9, 5], [14, 'p', 0.65, 2]],
  [[0, 'r', 0.9, 2], [3, 'r', 0.6, 2], [6, 'q', 0.8, 2], [10, 'r', 0.7, 2], [12, 'q', 0.9, 3], [15, 'p', 0.5, 1]],
  [[0, 'r', 0.95, 3], [4, 'q', 0.8, 2], [7, 't', 0.6, 1], [8, 'r', 0.85, 2], [10, 't', 0.6, 2], [12, 'q', 0.85, 2], [14, 'p', 0.65, 2]],
];
// Quatro acordes por parte, em lá menor: [tônica em semitons, terça, quinta].
const HARMONIA = [
  [[0, 3, 7], [5, 4, 7], [-2, 4, 7], [-5, 4, 7]], [[0, 3, 7], [-4, 4, 7], [-5, 4, 7], [0, 3, 7]],
  [[5, 3, 7], [-2, 4, 7], [3, 4, 7], [-5, 4, 7]], [[0, 3, 7], [2, 3, 6], [-5, 4, 7], [0, 3, 7]],
];
// Partes: quem toca (o ponto quer dizer baixinho). Na entrada chega um por frase; depois
// as partes alternam cheias, médias e respiros, sem repetir as três últimas.
const ENTRADA = ['ganza surdo2', 'ganza surdo1 surdo2 caixa.', 'ganza surdo1 surdo2 caixa. baixo', 'ganza surdo1 surdo2 caixa tamborim baixo'];
const PARTES = {
  cheia: ['ganza surdo1 surdo2 surdo3 caixa tamborim baixo', 'ganza surdo1 surdo2 surdo3 caixa tamborim baixo agogo', 'ganza surdo1 surdo2 caixa tamborim baixo palma', 'ganza surdo1 surdo2 surdo3 caixa baixo agogo'],
  media: ['ganza surdo1 surdo2 caixa. baixo agogo', 'ganza surdo1 surdo2 tamborim baixo', 'surdo1 surdo2 palma baixo tamborim.', 'ganza surdo1 surdo2 caixa tamborim'],
  respiro: ['ganza palma baixo', 'ganza. tamborim baixo', 'surdo1 surdo2 agogo ganza.', 'baixo caixa. ganza'],
};
const who = (text) => Object.fromEntries(text.split(' ').map((w) => [w.replace('.', ''), w.endsWith('.') ? 0.55 : 1]));
const ORDEM = ['cheia', 'cheia', 'respiro', 'media', 'cheia', 'respiro', 'cheia', 'media'];
const VIRADAS = ['paradinha', 'repique', 'subida', 'agogo', 'nada'];

export class Batucada {
  constructor(seed = Math.floor(Math.random() * 1e9)) { this.r = dice(seed); this.phrase = 0; this.order = Math.floor(this.r() * ORDEM.length); this.recent = []; }

  pick(list, avoid) { let i = Math.floor(this.r() * list.length); if (list.length > 1 && list[i] === avoid) i = (i + 1) % list.length; return list[i]; }

  // Uma parte nova a cada quatro frases: instrumentos, levada de cada um e harmonia.
  part() {
    const n = this.phrase / 4, old = this.cur || {};
    let text = ENTRADA[0];
    if (n) {
      text = this.pick(PARTES[ORDEM[(n + this.order) % ORDEM.length]].filter((t) => !this.recent.includes(t)));
      this.recent = [text, ...this.recent].slice(0, 3);
    }
    this.cur = {
      who: who(text),
      tamborim: this.pick(TAMBORIM, old.tamborim), caixa: this.pick(CAIXA, old.caixa), corte: this.pick(CORTE, old.corte), palma: this.pick(PALMA, old.palma),
      agogo: this.pick(AGOGO, old.agogo), linha: this.pick(LINHA, old.linha), chords: this.pick(HARMONIA, old.chords),
    };
  }

  // Próxima frase: [{ t, step, layer, name, v, rate, len }], t em segundos dentro dela.
  // dense: 2 cheio, 1 meio, 0 leitura.
  next(dense = 2) {
    if (this.phrase % 4 === 0) this.part();
    if (ENTRADA[this.phrase]) this.cur.who = who(ENTRADA[this.phrase]);
    const { r, cur } = this, bar = this.phrase % 4, ev = [];
    // Mão de gente: cada toque sai um nada fora do tempo e da força.
    const hit = (step, layer, name, v, more = {}) => {
      const loose = layer === 'surdo' || layer === 'baixo' ? 0.0022 : 0.0045;
      ev.push({ step, t: Math.max(0, at(step) + (r() + r() - 1) * loose), layer, name, v: v * (0.93 + r() * 0.14), rate: 1, len: 0, ...more });
    };
    this.phrase++;
    if (dense) this.groove(hit, bar, dense); else this.reading(hit, bar);
    return ev.sort((a, b) => a.t - b.t);
  }

  groove(hit, bar, dense) {
    const { r, cur } = this, on = (k) => cur.who[k] || 0;
    // A virada fecha a parte: o que a última frase faz no segundo compasso.
    const turn = bar === 3 ? (this.turn = this.pick(VIRADAS, this.turn)) : '', cut = turn === 'paradinha' ? 8 : 16;
    for (const [k, s, v] of [['surdo2', 0, 0.8], ['surdo1', 4, 0.95], ['surdo2', 8, 0.75], ['surdo1', 12, 1]]) {
      if (!on(k) || s >= cut || (turn === 'subida' && s === 12)) continue;
      hit(s, 'surdo', k === 'surdo2' && r() < 0.3 ? 'surdo2m' : k, v);
      if (k === 'surdo1' && r() < 0.18) hit(s + 3, 'surdo', 'surdo2m', 0.4); // resposta abafada
    }
    if (on('surdo3') && dense > 1) for (const s of cur.corte) if (s < cut && r() < 0.88) hit(s, 'corte', 'surdo3', s % 4 ? 0.74 : 0.62);
    if (on('caixa')) for (let s = 0; s < cut; s++) {
      const up = turn === 'repique' && s >= 8 ? (s - 8) / 7 : 0, accent = up ? s % 3 !== 1 : cur.caixa.includes(s);
      if (accent || r() < 0.9) hit(s, 'caixa', accent ? 'caixa1' : 'caixa0', on('caixa') * (accent ? 0.62 + 0.3 * up : 0.26 + 0.34 * up));
    }
    if (on('tamborim')) for (let s = 0; s < 16; s++) {
      const up = turn === 'subida' && s >= 8, solo = s >= cut;
      if (solo ? [9, 11, 13, 14].includes(s) : up || cur.tamborim.includes(s)) hit(s, 'tamborim', 'tamborim1', on('tamborim') * (up ? 0.4 + 0.08 * (s - 8) : s % 4 ? 0.78 : 0.9));
      else if (!solo && r() < 0.42) hit(s, 'tamborim', 'tamborim0', on('tamborim') * 0.3);
    }
    if (on('ganza')) for (let s = 0; s < cut; s++) hit(s, 'ganza', s % 2 ? 'ganza1' : 'ganza0', on('ganza') * [1, 0.42, 0.62, 0.55][s % 4]);
    if (dense > 1 && (on('agogo') || turn === 'agogo')) for (const [s, b] of cur.agogo) if (turn === 'agogo' ? s >= 8 : s < cut) hit(s, 'agogo', `agogo${b}`, s % 4 ? 0.72 : 0.86);
    if (on('palma')) for (const s of cur.palma) if (s < cut) hit(s, 'palma', 'palma', 0.78 + r() * 0.16);
    if (on('baixo')) this.bass(hit, bar, cut, turn === 'nada');
  }

  // semis: a partir do lá 110 Hz, trazido para a oitava do instrumento.
  note(hit, step, semis, v, steps) {
    let n = semis; while (n < -5) n += 12; while (n > 9) n -= 12;
    const i = BASS.reduce((b, s, k) => (Math.abs(s - n) < Math.abs(BASS[b] - n) ? k : b), 0);
    hit(step, 'baixo', `baixo${i}`, v, { rate: 2 ** ((n - BASS[i]) / 12), len: (steps * BEAT) / 4 - 0.03 });
  }

  bass(hit, bar, cut, run) {
    const { chords, linha } = this.cur, [root, third, fifth] = chords[bar], q = root + fifth;
    const deg = { r: root, t: root + third, q: q > 7 ? q - 12 : q, p: chords[(bar + 1) % 4][0] + (this.r() < 0.5 ? -1 : 2) };
    for (const [s, d, v, n] of run ? [[0, 'r', 0.95, 3], [4, 'q', 0.85, 3]] : linha) if (s < cut) this.note(hit, s, deg[d], v, n);
    // Baixaria: no fim da parte a linha desce por grau até a tônica.
    if (run) [[8, -2], [10, -4], [12, -5], [14, -1]].forEach(([s, n]) => this.note(hit, s, n, 0.7 + s * 0.012, 2));
  }

  // Tela de leitura: um pulso baixo, a lata de longe e uma nota comprida de vez em quando.
  reading(hit, bar) {
    const { r, cur } = this, [root, , fifth] = cur.chords[bar];
    hit(4, 'surdo', 'surdo1', 0.55); hit(12, 'surdo', 'surdo1', 0.62);
    if (bar % 2) hit(8, 'surdo', 'surdo2m', 0.42);
    for (let s = 0; s < 16; s += 2) hit(s, 'ganza', s % 4 ? 'ganza1' : 'ganza0', s % 4 ? 0.42 : 0.62);
    if (bar % 2 === 0) this.note(hit, 0, root, 0.62, 9); else if (r() < 0.6) this.note(hit, 10, root + fifth, 0.45, 5);
    if (bar === 3 && r() < 0.7) for (const s of this.pick([[9, 11, 14], [10, 13], [7, 10, 13, 14]])) hit(s, 'ponto', 'tamborim0', 0.5);
  }
}

// ---------- execução ----------

// Nível de cada instrumento (amostras com pico 1), lugar no estéreo e envio para a sala.
export const LAYERS = {
  surdo: { g: 0.36, pan: 0, room: 0.1 }, corte: { g: 0.32, pan: -0.12, room: 0.12 }, caixa: { g: 0.4, pan: -0.24, room: 0.2 }, tamborim: { g: 0.42, pan: 0.32, room: 0.22 },
  ponto: { g: 0.26, pan: 0.32, room: 0.35 }, ganza: { g: 0.17, pan: -0.42, room: 0.12 }, agogo: { g: 0.2, pan: 0.46, room: 0.3 }, palma: { g: 0.36, pan: 0.12, room: 0.34 }, baixo: { g: 0.2, pan: 0.04, room: 0.05 },
};
// out: nível geral · cut: corte do filtro (Hz) · dense: o que Batucada.next recebe.
const SCENES = {
  cheio: { out: 1, cut: 18000, dense: 2 }, meio: { out: 0.82, cut: 18000, dense: 1 }, leitura: { out: 1.3, cut: 9000, dense: 0 },
  abertura: { out: 0.5, cut: 800, dense: 1 }, fora: { out: 0, cut: 700, dense: 0 },
};
// Quem não toca na tela de leitura sai em meio segundo, sem esperar a frase acabar.
const QUIET = ['corte', 'caixa', 'tamborim', 'agogo', 'palma'];

export class Music {
  // sound: a mesa (sound.js). seed: só para conferência.
  constructor(sound, seed) {
    this.s = sound; this.seed = seed; this.scene = 'fora';
    this.todo = kitList(); this.made = {}; this.kit = null;
    this.queue = []; this.end = 0; this.fired = 0;
    this.quietAt = 1; // desde quando está calada (ms); 0 = tocando
    this.timer = setInterval(() => this.tick(), 60);
  }

  // A mesa está ligada e alguém ouviria? Aba escondida: outro jogo pode estar na tela.
  get audible() { const s = this.s; return s.ready && !s.muted && s.volume > 0 && s.buses.music > 0 && this.scene !== 'fora' && !document.hidden; }

  setScene(name) {
    if (!SCENES[name] || name === this.scene) return;
    this.scene = name;
    if (this.ctx && !this.quietAt) this.mix(this.ctx.currentTime);
  }

  // Liga os instrumentos num contexto (o do jogo ou um de teste).
  wire(ctx, dest) {
    this.ctx = ctx; this.lay = {}; this.bufs = {};
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = SCENES[this.scene].cut; this.tone.Q.value = 0.5;
    this.tone.connect(this.out).connect(dest);
    // Sala pequena de parede dura: um quarto de segundo, só para o som não ficar colado.
    const n = Math.round(ctx.sampleRate * 0.26), ir = ctx.createBuffer(2, n, ctx.sampleRate), r = dice(3);
    for (const c of [0, 1]) { const d = ir.getChannelData(c); for (let i = 0, low = 0; i < n; i++) { low += (r() * 2 - 1 - low) * 0.42; d[i] = low * Math.exp((-6.2 * i) / n) * Math.min(1, i / 180); } }
    const room = ctx.createConvolver(); room.buffer = ir; room.connect(this.tone);
    for (const k in LAYERS) {
      const g = ctx.createGain(), p = ctx.createStereoPanner(), send = ctx.createGain();
      p.pan.value = LAYERS[k].pan; send.gain.value = LAYERS[k].room;
      g.connect(p).connect(this.tone); g.connect(send).connect(room);
      this.lay[k] = g;
    }
    for (const name in this.kit) this.bufs[name] = this.kit[name].map((x) => amostra(ctx, x));
  }

  mix(t) {
    const S = SCENES[this.scene], glide = (p, v, c) => p.setTargetAtTime(v, t, c);
    glide(this.out.gain, S.out, 0.35); glide(this.tone.frequency, S.cut, 0.3);
    for (const k of QUIET) glide(this.lay[k].gain, S.dense || this.scene === 'fora' ? 1 : 0, 0.18);
  }

  // Começa (ou recomeça) da entrada, no instante t.
  start(t) { this.band = new Batucada(this.seed); this.queue.length = 0; this.end = t; }

  // Compõe e dispara tudo o que começa antes de until (tempo do contexto).
  fill(until) {
    while (this.end < until) {
      for (const e of this.band.next(SCENES[this.scene].dense)) this.queue.push({ ...e, t: e.t + this.end });
      this.end += PHRASE;
    }
    while (this.queue.length && this.queue[0].t < until) this.fire(this.queue.shift());
  }

  fire(e) {
    const { ctx } = this;
    if (e.t < ctx.currentTime) return; // o navegador travou: perde a nota, não o andamento
    const list = this.bufs[e.name], src = ctx.createBufferSource(), g = ctx.createGain(), v = e.v * LAYERS[e.layer].g;
    src.buffer = list[this.fired++ % list.length]; src.playbackRate.value = e.rate;
    g.gain.value = v;
    src.connect(g).connect(this.lay[e.layer]);
    src.start(e.t);
    // Mão que abafa a corda no fim da nota.
    if (e.len) { g.gain.setValueAtTime(v, e.t + e.len); g.gain.setTargetAtTime(0, e.t + e.len, 0.022); src.stop(e.t + e.len + 0.2); }
  }

  tick() {
    // Uma ou duas amostras por vez, enquanto o jogador ainda lê o título.
    if (!this.kit) {
      if (this.scene === 'fora') return;
      const t0 = performance.now();
      while (this.todo.length && performance.now() - t0 < 5) { const [name, fn] = this.todo.shift(); (this.made[name] ||= []).push(fn()); }
      if (this.todo.length) return;
      this.kit = pronto = this.made;
    }
    if (!this.audible) {
      if (this.quietAt) return;
      this.quietAt = performance.now(); this.queue.length = 0;
      if (this.s.ready) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      return;
    }
    if (this.ctx !== this.s.ctx) this.wire(this.s.ctx, this.s.music);
    const now = this.ctx.currentTime;
    // Calou por pouco tempo (mudo, olhada em outra aba): segue de onde estava.
    if (!this.band || (this.quietAt && performance.now() - this.quietAt > 4000)) this.start(now + 0.15);
    else if (this.end < now) { this.queue.length = 0; this.end = now + 0.1; }
    if (this.quietAt) { this.quietAt = 0; this.mix(now); }
    // Montar a partida trava o navegador por até um segundo: na abertura, agenda antes.
    this.fill(now + (this.scene === 'abertura' ? 1.8 : 0.45));
  }
}
