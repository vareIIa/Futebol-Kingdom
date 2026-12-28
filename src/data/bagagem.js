// Tudo que o jogo guarda no navegador, num arquivo só: opções, personagens, clubes criados e
// carreiras. O navegador guarda por endereço: quem jogava num lugar e passa para outro (o site
// publicado, outro computador) começaria do zero.
//
//   fazBagagem()      → o texto do arquivo
//   leBagagem(texto)  → { ok: true, tem, dia, troca() } ou { ok: false, message }. Só troca() mexe no que
//                       está aqui: devolve false, sem mudar nada, se não coube
//   temAqui()         → o que há neste navegador: { carreiras, personagens, clubes }
//
// Depois da troca a página recarrega: clubes, som e opções são lidos uma vez, ao abrir.
import { store } from '../core/store.js';
import { limpa, TETO } from '../rede/limpa.js';

const MARCA = 'Futebol Arcade', MEU = /^(futebol|carreira)[.-][\w.-]{1,60}$/;
const CLUBES = 'futebol.clubes.v1'; // clubes.js confere campo a campo ao ler, e a limpeza trocaria o apóstrofo de um nome
const eObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const chaves = () => store.keys().filter((k) => MEU.test(k));

function conta(le) {
  const tamanho = (v) => (eObj(v) ? Object.keys(v).length : 0), { list } = le('futebol.craques.v1') || {};
  return { carreiras: tamanho(le('carreira.indice')), personagens: Array.isArray(list) ? list.length : 0, clubes: tamanho((le(CLUBES) || {}).edicoes) };
}
export const temAqui = () => conta((k) => store.get(k));

export function fazBagagem() {
  return JSON.stringify({ jogo: MARCA, dia: new Date().toISOString().slice(0, 10), guardado: Object.fromEntries(chaves().map((k) => [k, store.get(k)])) });
}

export function leBagagem(texto) {
  let b;
  try { b = JSON.parse(texto); } catch { /* não é JSON: cai na recusa */ }
  if (!eObj(b) || b.jogo !== MARCA || !eObj(b.guardado)) return { ok: false, message: 'Esse arquivo não é do Futebol Arcade.' };
  // O arquivo pode ter vindo de outra pessoa: passa pela mesma limpeza do que chega pela rede.
  const novos = Object.entries(b.guardado).filter(([k]) => MEU.test(k)).map(([k, v]) => [k, k === CLUBES ? v : limpa(v)]).filter(([, v]) => v !== null);
  if (!novos.length) return { ok: false, message: 'Esse arquivo está vazio.' };
  const mapa = new Map(novos);
  return { ok: true, tem: conta((k) => mapa.get(k)), dia: /^\d{4}-\d\d-\d\d$/.test(b.dia) ? b.dia : '', troca: () => troca(novos) };
}

function troca(novos) {
  const antes = chaves().map((k) => [k, store.get(k)]);
  for (const [k] of antes) store.remove(k);
  if (novos.every(([k, v]) => store.set(k, v))) return true;
  for (const [k] of novos) store.remove(k);
  for (const [k, v] of antes) store.set(k, v);
  return false;
}
