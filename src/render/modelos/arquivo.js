// Arquivo de um modelo (assets/modelos/*.bin): 'FAM1', tamanho do texto, texto (JSON) e números.
// O mesmo código escreve (oficina, tools/modelos) e lê (jogo). O texto diz onde está cada
// lista: { d: deslocamento, n: quantos números, t: tipo }.
const TIPO = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
const nomeDe = (a) => Object.keys(TIPO).find((k) => a instanceof TIPO[k]);

// Listas de números dentro de dados viram referências; o resto vai como está.
export function escreve(dados) {
  const partes = []; let o = 0;
  const poe = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), r = { d: o, n: a.length, t: nomeDe(a) }; partes.push(b); o += Math.ceil(b.length / 4) * 4; return r; };
  const anda = (v) => (ArrayBuffer.isView(v) ? { $: poe(v) } : Array.isArray(v) ? v.map(anda) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, anda(x)])) : v);
  const txt = new TextEncoder().encode(JSON.stringify(anda(dados))), T = Math.ceil(txt.length / 4) * 4, s = new Uint8Array(8 + T + o);
  s.set([70, 65, 77, 49]); new DataView(s.buffer).setUint32(4, txt.length, true); s.set(txt, 8);
  let p = 8 + T; for (const b of partes) { s.set(b, p); p += Math.ceil(b.length / 4) * 4; }
  return s;
}
export function le(buf) {
  const s = new Uint8Array(buf); if (s[0] !== 70 || s[1] !== 65 || s[2] !== 77 || s[3] !== 49) throw new Error('não é um modelo do jogo');
  const n = new DataView(buf).getUint32(4, true), base = 8 + Math.ceil(n / 4) * 4;
  const anda = (v) => (Array.isArray(v) ? v.map(anda) : v && typeof v === 'object' ? (v.$ ? new TIPO[v.$.t](buf, base + v.$.d, v.$.n) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, anda(x)]))) : v);
  return anda(JSON.parse(new TextDecoder().decode(s.subarray(8, 8 + n))));
}

// Posição em 16 bits na caixa do modelo; normal em 2 números (octaedro).
export function aperta(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i++) { const d = i % 3; if (P[i] < lo[d]) lo[d] = P[i]; if (P[i] > hi[d]) hi[d] = P[i]; }
  const Q = new Uint16Array(P.length); for (let i = 0; i < P.length; i++) { const d = i % 3; Q[i] = Math.round(((P[i] - lo[d]) / (hi[d] - lo[d] || 1)) * 65535); }
  return { lo, hi, Q };
}
export function solta({ lo, hi, Q }) { const P = new Float32Array(Q.length); for (let i = 0; i < Q.length; i++) { const d = i % 3; P[i] = lo[d] + (Q[i] / 65535) * (hi[d] - lo[d]); } return P; }
export function dobraNormal(N) {
  const O = new Int16Array((N.length / 3) * 2);
  for (let i = 0, k = 0; i < N.length; i += 3, k += 2) { let [x, y, z] = [N[i], N[i + 1], N[i + 2]]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; z /= s; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } O[k] = Math.round(x * 32767); O[k + 1] = Math.round(y * 32767); }
  return O;
}
export function abreNormal(O) {
  const N = new Float32Array((O.length / 2) * 3);
  for (let i = 0, k = 0; k < O.length; i += 3, k += 2) { let x = O[k] / 32767, y = O[k + 1] / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  return N;
}
