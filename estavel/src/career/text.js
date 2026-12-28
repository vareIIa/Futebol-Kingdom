// Frases: artigo certo para cada clube e troca de marcadores nos modelos de texto.
import { teamById } from '../data/teams.js';
import { guestById } from './nations.js';

const FORMS = {
  a: { o: 'a', do: 'da', no: 'na', ao: 'à', pelo: 'pela' },
  o: { o: 'o', do: 'do', no: 'no', ao: 'ao', pelo: 'pelo' },
  os: { o: 'os', do: 'dos', no: 'nos', ao: 'aos', pelo: 'pelos' },
  as: { o: 'as', do: 'das', no: 'nas', ao: 'às', pelo: 'pelas' },
};
// Veículo ou patrocinador ("o Banco Cofrinho", "a Chuteiras Pé de Vento"): marca é feminina,
// menos quando o nome começa por uma destas palavras.
const MALE = /^(Banco|Café|Canal|Diário|Guaraná|Jornal|Portal|Posto|Supermercado) /;
const infoOf = (id) => teamById(id) || guestById(id) || { name: String(id), art: MALE.test(id) ? 'o' : 'a' };
export const teamName = (id) => infoOf(id).name;

// o('mare') "a Maré Alta" · de "da Maré Alta" · em "na" · para "à" · por "pela"
const form = (k) => (id) => { const t = infoOf(id); return `${FORMS[t.art || 'o'][k]} ${t.name}`; };
export const the = form('o'), ofThe = form('do'), inThe = form('no'), toThe = form('ao'), byThe = form('pelo');
// Clube e verbo combinando: does('trilhos', 'quer', 'querem') = "os Trilhos do Planalto querem".
const isPlural = (id) => infoOf(id).art.length > 1;
export const does = (id, one, many) => `${the(id)} ${isPlural(id) ? many : one}`;
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Troca {chave} pelo valor. {t} é o nome do time; {o t}, {do t}, {no t}, {ao t}, {pelo t} levam artigo;
// {t:ganha|ganham} é o verbo no número do time. frase: começa toda frase com maiúscula.
export function fill(s, v, frase = true) {
  const out = s.replace(/\{(\w+):([^|}]*)\|([^}]*)\}/g, (m, k, one, many) => (isPlural(v[k]) ? many : one)).replace(/\{(?:(o|do|no|ao|pelo) )?(\w+)\}/g, (m, art, k) => {
    if (v[k] == null) return m;
    return art ? form(art)(v[k]) : k === 't' || k === 'u' || k === 'rival' || k === 'coracao' ? teamName(v[k]) : v[k];
  });
  return frase ? out.replace(/(^|[.!?] )([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()) : out;
}
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const listOf = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`);
// 7.24 -> "7,2"
export const dec = (v, d = 1) => Number(v).toFixed(d).replace('.', ',');
