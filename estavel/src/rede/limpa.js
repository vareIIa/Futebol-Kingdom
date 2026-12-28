// Tudo que chega do outro lado passa por aqui antes de ser usado. O outro pode ser um
// desconhecido com o navegador mexido, e as telas do jogo montam HTML com texto: um nome com
// marcação viraria código rodando na máquina de quem lê.
//
//   limpa(obj)       cópia só com tipos de JSON, dentro dos tetos; null se passou de um teto
//                    que não dá para aparar (fundo ou grande demais: recado pela metade é pior)
//   limpaTexto(s, n) texto numa linha, sem marcação, com até n letras
//   limpaNome(s)     nome de gente ou de sala: até 16 letras
//
// Limpar o que já está limpo não muda nada. A partida conta com isso: quem manda a descrição
// joga com a cópia limpa (o que E.manda devolve), igual à de quem recebe.

export const TETO = Object.freeze({
  fundo: 24,          // objetos dentro de objetos
  nos: 300000,        // valores ao todo
  letras: 6e6,        // letras ao todo, com as chaves
  texto: 4000,        // letras num texto
  chave: 80,          // letras numa chave
  lista: 60000,       // itens numa lista ou chaves num objeto
  numero: 1e15,
});
export const NOME = 16;

const PROIBIDA = new Set(['__proto__', 'constructor', 'prototype']);
// Aspas e sinais de marcação viram o parecido que não significa nada em HTML.
const TROCA = { '<': '‹', '>': '›', '&': '＆', '"': '”', "'": '’', '`': '’' };
const PERIGO = /[<>&"'`]/g;
// Controle (inclusive quebra de linha), marcas invisíveis que invertem ou escondem texto e metade de emoji.
const CONTROLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;
const INVISIVEL = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]|\p{Cs}/gu;
const LIMPO = /^[ !#$%()*+,\-./0-9:;=?@A-Z[\\\]^_a-z{|}~\u00a1-\u024f]*$/; // quase todo texto do jogo: nada a trocar

function corta(s, n) {
  if (s.length <= n) return s;
  const c = s.charCodeAt(n - 1);
  return s.slice(0, c >= 0xd800 && c < 0xdc00 ? n - 1 : n); // sem partir um emoji ao meio
}

export function limpaTexto(s, n = TETO.texto) {
  s = corta(String(s), n);
  if (LIMPO.test(s)) return s;
  return s.replace(CONTROLE, ' ').replace(INVISIVEL, '').replace(PERIGO, (c) => TROCA[c]);
}

export function limpaNome(s, n = NOME) {
  if (typeof s !== 'string') return '';
  // NFC junta a letra e o acento; o que sobrar de acento empilhado sai (texto que escorre pela tela).
  const t = limpaTexto(s.slice(0, 200).normalize('NFC')).replace(/\p{M}+/gu, '').replace(/\s+/gu, ' ').trim();
  return [...t].slice(0, n).join('').trim();
}

export function limpa(obj, teto = TETO) {
  let nos = 0, letras = 0, passou = false;
  const texto = (s, n) => { const t = limpaTexto(s, n); letras += t.length; return t; };
  const anda = (v, fundo) => {
    if (passou || ++nos > teto.nos || letras > teto.letras || fundo > teto.fundo) { passou = true; return null; }
    switch (typeof v) {
      case 'string': return texto(v, teto.texto);
      case 'boolean': return v;
      case 'number': // -0 vira 0: o JSON não o guarda, e as duas máquinas têm de ficar iguais
        return Number.isFinite(v) ? Math.max(-teto.numero, Math.min(teto.numero, v)) + 0 : 0;
      case 'object': break;
      default: return null;
    }
    if (v === null) return null;
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      if (v.length > teto.lista) { passou = true; return null; }
      return Array.from(v, (q) => anda(q, fundo + 1));
    }
    const o = {}, ks = Object.keys(v);
    if (ks.length > teto.lista) { passou = true; return null; }
    for (const k of ks) {
      const q = v[k];
      if (q === undefined || typeof q === 'function') continue; // o JSON também os deixa de fora
      const c = texto(k, teto.chave);
      if (!PROIBIDA.has(c)) o[c] = anda(q, fundo + 1);
    }
    return o;
  };
  const r = anda(obj, 0);
  return passou ? null : r;
}
