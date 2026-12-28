// Quem a pessoa é no jogo online: um nome curto que ela diz uma vez, o time e o personagem da
// última vez. Fica neste navegador; nada de conta ou e-mail.
import { store } from '../../../core/store.js';
import { lastCraque, craqueById, shirtName } from '../../../data/craques.js';
import { teamById } from '../../../data/teams.js';
import { coracao } from '../../../data/clubes.js';
import { limpaNome } from '../../../rede/limpa.js';
import { NOME } from './regras.js';

const KEY = 'futebol.online.v1';
const le = () => store.get(KEY, {}) || {};
export const guardaPessoa = (mais) => store.set(KEY, { ...le(), ...mais });
export const meuNome = () => limpaNome(le().nome || '');

// O que vai para a sala. Sem escolha guardada, joga o último personagem criado.
export function pessoa(app) {
  const g = le(), c = 'craque' in g ? craqueById(g.craque) : lastCraque(), S = app.setup;
  return { nome: meuNome(), craque: c && c.kind !== 'tecnico' ? c : null, time: teamById(g.time) ? g.time : S.side ? S.away : S.home, uniforme: g.uniforme || 'auto', coracao: coracao() };
}

// Pergunta o nome se ainda não houver (ou sempre, com `troca`). Devolve null se desistiu.
export async function pedeNome(flow, troca = false) {
  const tem = meuNome();
  if (tem && !troca) return tem;
  const c = lastCraque(), v = await flow.prompt({ title: 'Como te chamam?', label: 'O nome que aparece na sala', value: tem || limpaNome(c ? shirtName(c) : ''), max: NOME, note: 'Só um apelido. Não precisa de conta.', ok: 'É esse', check: (t) => (limpaNome(t) ? '' : 'Escreva ao menos uma letra.') });
  if (v == null) return null;
  guardaPessoa({ nome: limpaNome(v) });
  return meuNome();
}
