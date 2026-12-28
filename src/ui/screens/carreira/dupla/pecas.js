// Peças da carreira em dupla, em HTML: o rosto de cada um, o voto colado no botão e o que o outro
// está fazendo. Quem guarda o estado é ligacao.js (run.dupla).
//
//   rosto(run, ele, w)        a foto de um dos dois, com a cor dele na borda (ele: false é você)
//   comVotos(run, id, botao)  o mesmo botão, com o rosto de quem escolheu aquilo
//   recado(run)               a frase embaixo dos botões de uma decisão dos dois
//   semMim(run)               saí da partida e ele segue nela: o que entra no lugar dos botões, ou vazio
//   eleNoJogo(run, s)         como o outro entra neste jogo · eleNaSumula(run, out)  o que ele fez nele
//   ondeEstou(flow, run)      → { onde, lugar }  o que viaja na presença: só nomes desta lista
//   dizOnde(q)                → 'Na galeria'     q: a presença que chegou, ou null
//   noMapa(q)                 → o lugar da cidade em que ela fica
//   comoEle(run)              o run dele, só para vestir o boneco (vida/elenco.js)
// Na carreira de um, as que devolvem HTML devolvem vazio (ou o botão como veio): as telas chamam
// sem perguntar.
import { esc, photo } from '../../../kit.js';
import { change, comma, plural, teamOf } from '../pecas.js';

export function rosto(run, ele, w = 3) {
  const { c, dupla } = run, p = c.players[(ele ? dupla.P.dele : c).me.id], t = teamOf(p.club || c.clubId || 'coletes');
  return photo({ look: p.look, kit: t ? t.kit : undefined, number: p.num || 10, gk: p.pos === 'GOL' }, { w, cls: `dupla-rosto dupla-p${dupla.lugar(ele)}` });
}

export function comVotos(run, id, botao) {
  if (!run.dupla) return botao;
  const V = run.dupla.votos(), quem = [false, true].filter((ele) => V[ele ? 1 : 0] === id);
  return quem.length ? botao.replace('</button>', `<span class="dupla-votos">${quem.map((ele) => rosto(run, ele, 2.6)).join('')}</span></button>`) : botao;
}

export const comoEle = (run) => ({ ...run, c: run.dupla.P.dele });

const JEITO = { jogar: 'jogar', aovivo: 'acompanhar', simular: 'só o resultado' };
export function recado(run) {
  const D = run.dupla;
  if (!D) return '';
  const [meu, dele] = D.votos(), nome = esc(D.nome);
  const diz = !D.junto ? `Sem ${nome} por aqui. Este jogo é dos dois.` : dele && !meu ? `${nome} quer ${JEITO[dele]}. Falta você.` : meu && !dele ? `Falta ${nome} escolher.` : meu ? `${nome} quer ${JEITO[dele]}. Só vale quando os dois escolhem igual.` : 'Este jogo é dos dois: escolham o mesmo jeito.';
  return `<p class="dupla-recado${dele && !meu ? ' chama' : ''}">${diz}</p>`;
}

export function semMim(run) {
  const D = run.dupla;
  return D && D.falta === 'campo' ? `<p class="dupla-linha dupla-segue">${rosto(run, true, 5)}<span><b>${esc(D.nome)} segue em campo</b><small>Você saiu do jogo. A súmula chega no apito final.</small></span></p>` : '';
}

// ---------- a partida dos dois ----------

const STATUS = { titular: 'Titular', banco: 'No banco', lesionado: 'Machucado', suspenso: 'Suspenso', fora: 'Fora do jogo' };
export function eleNoJogo(run, s) {
  if (!run.dupla || !s.roles) return '';
  const r = s.roles[1 - run.dupla.eu];
  return `<p class="dupla-linha">${rosto(run, true, 2.6)}<span><b>${esc(run.dupla.nome)}</b> ${STATUS[r.status]}${r.status === 'banco' && r.minute ? `, entra aos ${r.minute}` : ''}</span></p>`;
}
export function eleNaSumula(run, out, at = 1.7) {
  if (!run.dupla) return '';
  const id = run.dupla.P.dele.me.id, l = out.report.players.flat().find((q) => q.id === id), d = out.dupla, jogou = !!l && l.minutes > 0;
  const fez = !jogou ? 'Não entrou em campo' : [l.goals && plural(l.goals, 'gol', 'gols'), l.assists && plural(l.assists, 'passe para gol', 'passes para gol')].filter(Boolean).join(', ') || plural(l.minutes, 'minuto', 'minutos');
  return `<div class="dupla-sumula" data-em="${at}"><p class="dupla-linha">${rosto(run, true, 2.6)}<span><b>${esc(run.dupla.nome)}</b> ${fez}</span>${jogou ? `<i class="num">${comma(l.rating)}</i>` : ''}</p>
    ${d ? `<div class="estados">${change({ label: 'Entrosamento', from: d.entrosa[0], to: d.entrosa[1], at: at + 0.15 })}</div>${d.passes ? `<p class="aparte">${d.passes === 1 ? 'Um gol saiu' : `${d.passes} gols saíram`} de passe entre vocês.</p>` : ''}` : ''}</div>`;
}

// ---------- onde cada um está ----------

const LUGAR = {
  casa: 'Em casa', ct: 'No CT', bairro: 'No Bairro Novo', galeria: 'Na galeria', patio: 'Na loja de carros', imobiliaria: 'Na imobiliária', escritorio: 'No escritório do empresário', radio: 'Na rádio',
  passeio: 'Passeando', laje: 'Na laje', kart: 'No kartódromo',
};
const FAZ = {
  semana: 'Vendo a semana', cidade: 'Escolhendo aonde ir', celular: 'No celular', treino: 'Acertando o treino', voce: 'Vendo a ficha', contrato: 'Lendo o contrato', campeonato: 'Vendo a tabela',
  cena: 'Numa conversa', evento: 'Resolvendo um assunto', mural: 'No mural', jogo: 'Esperando o jogo', aovivo: 'Acompanhando o jogo', sumula: 'Lendo a súmula', placar: 'Fechando a semana', proposta: 'Lendo uma proposta',
  aviso: 'Lendo um aviso', ano: 'Relembrando o ano', espera: 'Pronto, esperando você', consulta: 'Folheando o campeonato', kart: 'Correndo de kart', recorde: 'Atrás do recorde da pista', altinha: 'Jogando altinha', baliza: 'Fazendo baliza',
};
const TELA = {
  'car-cena': 'cena', 'car-evento': 'evento', 'car-mural': 'mural', 'car-feira': 'mural', 'car-jogo': 'jogo', 'car-rua-jogo': 'jogo', 'car-peneira': 'jogo', 'car-aovivo': 'aovivo', 'car-pos-jogo': 'sumula', 'car-rua-fim': 'sumula',
  'car-peneira-resultado': 'sumula', 'car-rua-taca': 'sumula', 'car-placar': 'placar', 'car-proposta': 'proposta', 'car-propostas': 'proposta', 'car-negocio': 'proposta', 'car-convocacao': 'aviso', 'car-temporada': 'ano', 'car-aposentar': 'ano', 'car-espera': 'espera',
};
export function ondeEstou(flow, run) {
  const { cur, params: p } = flow, pilha = [...flow.stack, { name: cur, params: p }].reverse(), aqui = pilha.find((x) => x.name === 'car-lugar');
  const onde = cur === 'car-semana' ? p.tab : cur === 'car-programa' ? (run.s && run.s.jogo) || 'evento' : TELA[cur] || (aqui ? 'lugar' : 'consulta');
  return { onde, lugar: aqui ? aqui.params.id : null };
}
export const dizOnde = (q) => (q && ((q.onde === 'lugar' && LUGAR[q.lugar]) || FAZ[q.onde])) || 'Na carreira';
const PONTO = { treino: 'ct', jogo: 'ct', kart: 'kart', recorde: 'kart', altinha: 'laje', baliza: 'patio' };
export const noMapa = (q) => (q && ((LUGAR[q.lugar] && q.lugar) || PONTO[q.onde])) || 'casa';
