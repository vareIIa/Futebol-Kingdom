// Criação de personagem. De fora só se usa openCreator(): a carreira o chama para o
// jogador e para o técnico; o menu principal chega pela tela `criar` (album.js).
//   inicio.js    de quem você parte (os rostos prontos)
//   editor.js    a ficha, o boneco e a carteirinha · partes.js, campo.js, minis.js, carta.js
//   registro.js  assinatura, carimbo e o que fazer depois
import { teamById } from '../../../data/teams.js';
import { registerEditor } from './editor.js';
import { registerStart } from './inicio.js';
import { registerRecord } from './registro.js';
import { registerAlbum } from './album.js';

let app = null;

export function registerCraque(flow, a) {
  app = a;
  registerStart(flow, app); registerEditor(flow, app); registerRecord(flow, app);
  registerAlbum(flow, app, openCreator);
}

// Abre a criação. base: personagem a editar (sem ele, começa escolhendo o rosto).
// onDone(craque): depois da carteirinha carimbada; sem ele, o registro oferece carreira,
// partida e menu. onCancel(): saiu sem terminar; sem ele, volta à tela de antes.
// club: id do clube cuja camisa ele veste no começo · replace: ocupa o lugar da tela atual.
export function openCreator(flow, { kind = 'jogador', base = null, club, onDone = null, onCancel = null, replace = false } = {}) {
  const S = app.setup, cancel = onCancel || (() => flow.pop());
  const open = (name, p) => (replace ? flow.replace(name, p) : flow.go(name, p));
  if (base) open('craque-editor', { draft: { ...base }, edit: true, onDone: onDone || (() => flow.pop()), onCancel: cancel });
  else open('craque-inicio', { kind, club: teamById(club) ? club : S.side ? S.away : S.home, onDone, onCancel: cancel });
}
