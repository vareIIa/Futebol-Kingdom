// O painel da sala: quem está, como vai a ligação, o código e o convite. Uma peça para a pausa da
// partida, a pausa e o mapa da carreira em dupla, e o lobby.
//
//   painelDaSala(sala, { S, sair }) → HTML    S: o estado da sala (docs/multiplayer.md, seção 5);
//                                             sair: rótulo do botão de sair (sem ele, não há)
//   atosDaSala(sala, flow, aoSair) → atos     junte ao `act` da tela que mostrar a peça
//   poePainel(raiz, sala)                     a cada meio segundo: a ligação ao vivo
//   abrePainel(flow, sala, { S: () => S, aoSair })   a mesma peça num diálogo
//   abreConversa(flow, ses, { gestos })       frases prontas, gestos e escrever, em qualquer fase.
//                                             gestos: false onde não há o boneco para fazê-los
import { button, crest, esc } from '../../kit.js';
import { teamById } from '../../../data/teams.js';
import { cabeca, codigo, sinal, poeSinal } from './pecas.js';
import { FRASES, GESTOS, FALA } from './regras.js';

export function painelDaSala(sala, { S, sair = '', first = false }) {
  const { gente } = S, lugar = (i) => {
    const g = gente[i], voce = i === sala.eu;
    if (!g) return `<li class="on-vago">${cabeca(i)}<span><b>Lugar vago</b><small>Mande o código ou o convite</small></span></li>`;
    return `<li>${cabeca(i)}<span><b>${esc(g.nome)}</b><small>${voce ? 'Você' : i ? 'Convidado' : 'Dono da sala'}</small></span>${g.time && teamById(g.time) ? crest(g.clube || teamById(g.time), 40) : ''}</li>`;
  };
  return `<div class="on-painel"><header><span>${esc(sala.nome)}</span>${sinal(sala)}</header>
    <ul>${lugar(0)}${lugar(1)}</ul>
    <div class="on-painel-codigo">${codigo(sala.codigo)}</div>
    <div class="on-painel-acoes" data-group="painel" data-geo>${button({ id: 'painel-convida', act: 'painelConvida', label: 'Copiar convite', sub: 'O endereço abre direto na sala', ok: 'Copiar', first })}
      ${button({ id: 'painel-copia', act: 'painelCopia', label: 'Copiar código', sub: 'Para quem já está no jogo', ok: 'Copiar' })}
      ${sair ? button({ id: 'painel-sai', act: 'painelSai', label: sair, ok: 'Sair' }) : ''}</div></div>`;
}
export const poePainel = poeSinal;

// Sem a janela em foco o navegador nega a área de transferência: o jeito antigo ainda serve.
export async function copia(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* tenta pelo campo */ }
  const f = document.createElement('textarea');
  f.value = texto; f.style.cssText = 'position:fixed;opacity:0'; document.body.append(f); f.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* negado também */ }
  f.remove();
  return ok;
}

export async function copiaConvite(flow, sala) {
  if (await copia(sala.convite())) flow.toast('Convite copiado. Cole na conversa com quem vai jogar.', { type: 'ok' });
  else flow.toast(`Não deu para copiar. Passe o código: ${sala.codigo}`, { type: 'erro', seconds: 6 });
}
export async function perguntaSaida(flow, sala, aoSair) {
  if (await flow.confirm({ title: 'Sair da sala?', text: sala.eu ? 'O seu lugar fica vago.' : 'Você criou a sala: ela fecha para os dois.', ok: 'Sair', cancel: 'Ficar', danger: true })) aoSair();
}
export const atosDaSala = (sala, flow, aoSair = () => {}) => ({
  painelConvida: () => copiaConvite(flow, sala),
  painelCopia: async () => { if (await copia(sala.codigo)) flow.toast(`Código ${sala.codigo} copiado.`, { type: 'ok' }); else flow.toast(`Não deu para copiar. O código é ${sala.codigo}`, { type: 'erro', seconds: 6 }); },
  painelSai: () => perguntaSaida(flow, sala, aoSair),
});

export function abreConversa(flow, ses, { gestos = true } = {}) {
  return flow.modal({
    render: () => `<div class="dialogo dialogo-largo on-dialogo" role="dialog" aria-modal="true"><h2>Conversa</h2>
      <div class="on-frases" data-group="frases" data-geo>${FRASES.map((f, i) => button({ id: `f${i}`, act: 'fala', label: f, small: true, first: !i, ok: 'Mandar', data: { v: f } })).join('')}</div>
      ${gestos ? `<h3 class="secao">Gestos</h3><div class="on-frases on-gestos" data-group="gestos" data-geo>${GESTOS.map(([id, nome]) => button({ id: `g:${id}`, act: 'gesto', label: nome, small: true, ok: 'Fazer', data: { v: id } })).join('')}</div>` : ''}
      <div class="dialogo-botoes" data-group="dialogo">${button({ id: 'escreve', act: 'escreve', label: 'Escrever uma frase', small: true, ok: 'Escrever' })}</div></div>`,
    act: {
      fala: (el) => { flow.done(null); ses.pede('fala', el.dataset.v); }, gesto: (el) => { flow.done(null); ses.pede('gesto', el.dataset.v); },
      escreve: async () => { flow.done(null); const t = await flow.prompt({ title: 'Escrever', label: `Para ${ses.outro ? ses.outro.nome : 'quem entrar'}`, max: FALA, ok: 'Mandar' }); if (t) ses.pede('fala', t); },
    },
  });
}

export function abrePainel(flow, sala, { S, aoSair }) {
  return flow.modal({
    render: () => `<div class="dialogo dialogo-largo on-dialogo" role="dialog" aria-modal="true"><h2>Sala</h2>${painelDaSala(sala, { S: S(), sair: 'Sair da sala', first: true })}</div>`,
    act: atosDaSala(sala, flow, () => { flow.done(null); aoSair(); }),
  });
}
