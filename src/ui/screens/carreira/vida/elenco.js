// Quem aparece na história, como boneco e como nome.
//
//   elenco(run, quem, s, lugar)   item da vitrine de alguém da cena (s: K.now da cena)
//   eu(run, mais)                 o usuário de roupa de rua · euNo(run, lugar, mais): com a
//                                 roupa que o lugar pede (vestiário, treino, rua)
//   deRua(run, p)                 alguém do elenco com a roupa de rua dele
//   COR[quem]                     a cor de cada um: etiqueta da fala e fundo da foto do celular
//   binho() · olheiro()           os dois do bairro que são sempre os mesmos
//   foto(quem)                    miniatura de perfil, ou '' de quem não tem
import { SKINS, lookFromSeed } from '../../../../data/looks.js';
import { PARTES, ROUPAS, roupaDe } from '../../../../data/roupas.js';
import { miniatura } from '../../../arte/objetos.js';
import { doll, me, seedOf, stranger } from '../pecas.js';
import { povo, terno } from '../cenario.js';

export const COR = {
  mae: 0x2f8f8a, duda: 0xf2b52c, nonato: 0x3c7f4e, marlene: 0xc93f36, binho: 0x3b6fc4, agente: 0x5b3a78, capitao: 0xe08a3a, joia: 0x1f2c66, coach: 0x86b04a, tecnico: 0x86b04a,
  olheiro: 0x7a6a3a, banco: 0x1f6b5c, oficina: 0x2b2f3a, imobiliaria: 0xe9c04f, loja: 0xe0695a, fa: 0xd8407f, clube: 0x17805a, prefeitura: 0xd9c9ab, eu: 0x15181c, colega: 0x2d5a9c, garoto: 0xe8642c, medica: 0x4a9c8c, instrutor: 0x676c74,
};
const FOTO = { coach: 'tecnico' }, COM_FOTO = new Set(['olheiro', 'mae', 'duda', 'nonato', 'marlene', 'binho', 'agente', 'capitao', 'joia', 'tecnico', 'banco', 'oficina', 'imobiliaria', 'loja', 'fa', 'clube', 'prefeitura']);
export const foto = (quem) => { const id = FOTO[quem] || quem; return COM_FOTO.has(id) ? miniatura('gente', id) : ''; };

// ---------- roupa ----------

const FARDA = { vestiario: 'uniforme', tunel: 'uniforme', ct: 'agasalho' };
const rua = (look, roupa) => ({ ...look, outfit: 'rua', roupa });
// Roupa de rua sorteada pelo nome: quem é do elenco usa sempre a mesma.
function sorteada(seed, min = 0, max = 99) {
  const veste = {};
  PARTES.forEach(([parte], i) => {
    const h = seedOf(`${seed} ${parte}`), lista = ROUPAS.filter((x) => x.parte === parte && !x.dada && x.estilo >= min && x.estilo <= max), usa = i < 3 || h % 5 === 0;
    const x = lista[(h >>> 5) % lista.length]; veste[parte] = usa && x ? [x.id, (h >>> 11) % x.cores.length] : null;
  });
  return roupaDe(veste);
}
export const eu = (run, mais = {}) => me(run, { pose: 'conversa', look: rua(run.c.players[run.c.me.id].look, run.K.outfit(run.c)), ...mais });
export function euNo(run, lugar, mais = {}) {
  const farda = run.c.clubId && FARDA[lugar]; if (!farda) return eu(run, mais);
  return me(run, { pose: 'conversa', look: { ...run.c.players[run.c.me.id].look, outfit: farda }, ...mais });
}

// ---------- gente fixa ----------

// O Binho é sempre o mesmo, em qualquer carreira: menos o tom da pele, que combina com o bairro.
const BINHO = { ...lookFromSeed(47), skin: 8, hair: { style: 'degrade', color: 0 }, beard: { style: 'nada', color: 0 } };
const ROUPA_DO_BINHO = roupaDe({ cima: ['listrada', 1], baixo: ['tactel', 2], pe: ['feira', 0], cabeca: ['aba_reta', 2], rosto: null, pescoco: null, pulso: ['camelo', 0] });
// O homem do boné: o mesmo em todo mural. O boné desbotou no sol e não está à venda.
const OLHEIRO = { ...lookFromSeed(312, { age: 57 }), skin: 5, hair: { style: 'social', color: 9 }, beard: { style: 'bigode', color: 9 } };
const ROUPA_DO_OLHEIRO = { ...roupaDe({ cima: ['xadrez', 1], baixo: ['calca', 1], pe: ['sapato', 1], cabeca: null, rosto: null, pescoco: null, pulso: ['aco', 0] }), cabeca: { tipo: 'bone', cor: 0x77704a, cor2: 0xcfc4a0, arte: null } };
const BRANCO = { cor: 0xd9dbdc, cor2: 0xf6f7f7 };
export const deRua = (run, p, mais = {}) => doll(run, p.id, { pose: 'conversa', look: rua(p.look, sorteada(p.id + p.name)), height: p.height, ...mais });
export const binho = () => FIXOS.binho();
export const olheiro = () => FIXOS.olheiro();
const pele = (run) => SKINS[run.c.players[run.c.me.id].look.skin ?? 6];

const FIXOS = {
  mae: (run) => { const p = povo('Mãe', { texto: 'mãe', cor: 0xc8553d }); return { ...p, cores: { ...p.cores, pele: { cor: pele(run) }, cabelo: { cor: 0x241b17, cor2: 0x57463b }, calca: { cor: 0x2a3547 } }, rosto: { sobr: { cor: 0x1a1411 } } }; },
  nonato: () => { const p = povo('Seu Nonato', { texto: 'senhor', cor: 0x3c5a48 }); return { ...p, cores: { ...p.cores, pele: { cor: 0x7a4f33 }, cabelo: BRANCO }, rosto: { sobr: { cor: 0xc9cccd } } }; },
  medica: () => povo('Doutora', { texto: 'senhora', cor: 0xf1f3f2 }),
  binho: () => ({ look: rua(BINHO, ROUPA_DO_BINHO), height: 1.76, name: 'Binho' }),
  olheiro: () => ({ look: rua(OLHEIRO, ROUPA_DO_OLHEIRO), height: 1.71, name: 'Homem do boné' }),
  agente: (run, s) => terno(s.nomes.agente),
  coach: (run, s) => stranger(s.nomes.coach, { kit: run.team.kit }),
};

export function elenco(run, quem, s, lugar) {
  if (quem === 'eu') return euNo(run, lugar);
  if (FIXOS[quem]) return { pose: 'conversa', ...FIXOS[quem](run, s) };
  const p = run.c.players[s.gente[quem]];
  if (!p) return { pose: 'conversa', name: quem, look: rua(lookFromSeed(seedOf(quem)), sorteada(quem)), height: 1.8 }; // saiu do mundo da carreira: vai um figurante
  const farda = FARDA[lugar], look = farda ? { ...p.look, outfit: farda } : rua(p.look, sorteada(p.id + p.name, quem === 'joia' ? 8 : 0, quem === 'garoto' ? 4 : 99));
  return doll(run, p.id, { pose: 'conversa', look, height: quem === 'garoto' ? Math.min(p.height, 1.66) : p.height });
}
