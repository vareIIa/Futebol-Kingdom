// O time do coração: escolher um dos vinte ou criar o seu no lugar de um da primeira divisão.
// O que se salva e quem aplica está em data/clubes.js e docs/clube.md.
import { coracao } from '../../../data/clubes.js';
import { teamById } from '../../../data/teams.js';
import { esc, nav, crest } from '../../kit.js';
import { registerEscolha } from './escolha.js';
import { registerEditor } from './editor.js';

export function registerClube(flow, app) {
  registerEscolha(flow, app);
  registerEditor(flow);
}

// Abre a escolha por cima da tela atual. onDone(id) corre logo antes de voltar a ela: só guarda
// o valor, quem redesenha é a volta. Voltar sem escolher não chama nada.
export const openCoracao = (flow, { onDone } = {}) => flow.go('clube-coracao', { onDone });

// A linha que abre a escolha, no meio das regras de uma tela (act: 'coracao').
export function linhaCoracao({ desc, off = null }) {
  const t = teamById(coracao());
  return `<button type="button" class="valor valor-abre"${nav({ id: 'coracao', act: 'coracao', ok: t ? 'Trocar' : 'Escolher', off, data: { desc } })}><span class="valor-nome">Time do coração</span><span class="valor-caixa"><span class="valor-atual">${t ? crest(t, 36) : ''}<b>${t ? esc(t.name) : 'Escolher'}</b></span></span></button>`;
}
