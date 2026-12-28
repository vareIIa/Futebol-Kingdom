// Os programas da cidade que se jogam: o que está em jogo e como o desempenho vira consequência.
// O jogo em si está em src/jogos/; a tela, em src/ui/screens/carreira/vida/jogo.js.
//
//   gameStop(c, jogo, { ato, modo })   a parada que a tela resolve
//   gameView(c, s)                     o que a tela precisa saber (K.now)
//   runGame(c, s, placar)              aplica o que aconteceu; sem placar, resolve no sorteio
//
// placar de cada jogo (tempos em centésimos de segundo):
//   kart    { pos, melhor, rival: nome }     recorde  { melhor, volta }   volta: o rastro dela
//   baliza  { ok, toques, manobras }         altinha  { toques }
//   em qualquer um, { desistiu: true } é quem largou no meio
// Só quem joga bate marca: o sorteio não mexe em recorde, placa nem no ritmo dos rivais.
import { ATOS } from './passeios.js';
import { sumFx, voices } from './vida.js';
import { absWeek, applyFx, hints } from './events.js';
import { clamp, int, pick, real, rngOf, shuffle, weighted } from './rng.js';
import { squadOf } from './world.js';
import { weekOf } from './calendar.js';
import { fill, plural } from './text.js';
import { ehGente } from './duo.js';

const RECORDE = 3890; // “impossível”, escrito a giz
export const segundos = (t) => `${Math.floor(t / 100)}s${String(Math.round(t % 100)).padStart(2, '0')}`;
// Placas na cabine da cronometragem, da mais fácil à mais difícil. Depois delas, o recorde.
const PLACAS = [
  { t: 4600, nome: 'placa de madeira', fx: { morale: 1 } },
  { t: 4350, nome: 'placa de lata', fx: { morale: 1.5, fol: 1 } },
  { t: 4120, nome: 'placa de ferro', fx: { morale: 2, fol: 2 } },
];
const CHEGADA = [
  { fx: { morale: 4, squad: 1, fol: 1 }, r: 'Primeiro lugar. {mate} exigiu a pesagem do seu capacete.' },
  { fx: { morale: 2 }, r: 'Segundo lugar, por um bico. {mate} já mandou emoldurar a foto da chegada.' },
  { fx: { morale: 1 }, r: 'Terceiro. O pódio era um engradado, e você coube nele.' },
  { r: 'Quarto lugar, e uma amizade atropelada com carinho na curva dois.' },
  { r: 'Quinto. A desculpa do pneu durou até o estacionamento.' },
  { fx: { morale: -1, squad: 1 }, r: 'Último. Sua chuteira passa a semana nos pés de {mate}. O elenco nunca riu tanto.' },
];
// Um aprovado para cada jeito escolhido na cena da prova.
const APROVA = [
  'Estacionou com calma e com sobra. A senhora da cadeira aplaudiu sem se levantar. Aprovado.',
  'Entrou na vaga sem respirar. O instrutor também. Aprovado pela convicção.',
  '“PARA TUDO! ESTACIONOU!”, narrou o Binho, com eco. Aprovados. Os dois.',
];
const REPROVA = ['Reprovado. O cone do canto pediu transferência.', 'Reprovado. O instrutor preferiu voltar a pé.', 'Reprovado. A vaga continua livre, e agora tem testemunha.'];
const LAJE = [
  [0, {}, 'A bola desceu quatro andares sozinha. Voltou com um bilhete da vizinha.'],
  [12, { morale: 1 }, 'A caixa-d’água defendeu mais do que você.'],
  [28, { morale: 2, fol: 1 }, 'O Binho contava em voz alta. Lá embaixo, alguém gritou “olé”.'],
  [55, { morale: 4, fol: 3, bond: { binho: 2 } }, 'Juntou gente no telhado do lado. Teve aplauso, e teve pedido de silêncio.'],
  [95, { morale: 6, fol: 6, bond: { binho: 3 } }, 'Uma hora pararam de contar, para olhar. A vizinha subiu. Para assistir.'],
];

// Conta a volta e guarda a melhor. Devolve se é melhor que a de antes.
function anota(L, t) { L.laps++; const nova = !L.lap || t < L.lap; if (nova) L.lap = t; return nova; }

// ver: o que a tela recebe · placar: o desfecho { fx, r } · sorteia: o placar de quem não quis jogar
const JOGOS = {
  kart: {
    ver: (c, s) => ({ melhor: c.me.life.lap, ritmo: c.me.life.grade, rivais: s.rivais }),
    placar(c, r, p) {
      const L = c.me.life;
      if (p.melhor) anota(L, p.melhor);
      // Quem ganha encontra a turma mais rápida na próxima; quem fica para trás, mais calma.
      if (!p.auto) L.grade = clamp(L.grade + (p.desistiu ? 45 : [-90, -40, -10, 15, 45, 70][p.pos - 1]), 3860, 4850);
      return p.desistiu ? { fx: { squad: -1.5 }, r: 'Encostou o kart e disse que era o motor. O motor negou.' } : CHEGADA[p.pos - 1];
    },
    sorteia: (c, r) => ({ pos: weighted(r, [1, 2, 3, 4, 5, 6], (n) => [2, 2, 3, 3, 2, 1][n - 1]) }),
  },
  recorde: {
    ver: (c) => { const L = c.me.life; return { melhor: L.lap, recorde: RECORDE, meu: !!L.lap && L.lap < RECORDE, placas: PLACAS.map((q, i) => ({ t: q.t, nome: q.nome, tem: i < L.placas })), volta: L.volta }; },
    placar(c, r, p) {
      const L = c.me.life, t = p.melhor, antes = L.lap, volta = `Volta em ${segundos(t)}.`, falta = `Faltam ${segundos(t - RECORDE)} para o “impossível”.`;
      if (!t) return { r: 'Devolveu o capacete sem fechar uma volta. O cronômetro ficou sem assunto.' };
      if (p.auto) return { r: `${volta} ${antes ? `Sua melhor ainda é ${segundos(antes)}.` : falta}` };
      const nova = anota(L, t), n = PLACAS.filter((q) => t <= q.t).length, novas = PLACAS.slice(L.placas, n), fx = sumFx(...novas.map((q) => q.fx));
      if (nova) L.volta = p.volta;
      L.placas = Math.max(L.placas, n);
      if (t < RECORDE && !c.me.flags.recorde) { c.me.flags.recorde = absWeek(c); return { fx: sumFx(fx, { morale: 7, fans: 1.5, fol: 6 }), r: `${volta} Apagaram o “impossível” e escreveram o seu nome. Com erro, mas escreveram.` }; }
      if (novas.length) return { fx, r: `${volta} O dono pregou uma ${novas.pop().nome} com o seu nome na cabine. ${falta}` };
      return { fx: nova && antes ? { morale: 1.5 } : {}, r: `${volta} ${t < RECORDE ? 'O recorde agora é seu contra você.' : `${nova ? 'Sua melhor até hoje.' : `Sua melhor ainda é ${segundos(L.lap)}.`} ${falta}`}` };
    },
    sorteia: (c, r) => ({ melhor: Math.round((c.me.life.lap || 4480) + real(r, 20, 260)) }),
  },
  baliza: {
    ver: (c, s) => ({ modo: s.modo }), // o jeito escolhido na cena da prova
    placar(c, r, p, s) {
      const L = c.me.life;
      if (!p.ok) return { fx: { morale: -2, flag: 'aulas' }, r: p.desistiu ? 'Desligou o carro e pediu para remarcar. O instrutor agradeceu.' : pick(r, REPROVA) };
      const liso = !p.auto && !p.toques && p.manobras === 1;
      L.story.push({ id: 'baliza', titulo: 'A baliza', cap: L.chapter, y: c.year, w: weekOf(c), t: 'Você passou na baliza. O cone do canto não quis comentar. A carteira é sua.', esc: liso ? 'Numa manobra só' : `Em ${plural(p.manobras, 'manobra', 'manobras')}` });
      return { fx: { licence: true, unflag: 'aulas', morale: liso ? 7 : 4 }, r: liso ? 'Uma manobra só, sem encostar em nada. O instrutor pediu para ver de novo, por prazer.' : APROVA[s.modo] };
    },
    sorteia: (c, r) => ({ ok: true, toques: 0, manobras: int(r, 2, 3) }),
  },
  altinha: {
    ver: (c, s) => ({ melhor: c.me.life.alta, rivais: s.rivais }),
    placar(c, r, p) {
      const L = c.me.life, antes = L.alta, nova = !p.auto && p.toques > antes, [, fx, t] = LAJE.filter(([n]) => p.toques >= n).pop();
      if (nova) L.alta = p.toques;
      if (p.desistiu && !p.toques) return { r: 'Desceu antes de a bola subir. O Binho ficou com a bola e com a razão.' };
      return { fx: sumFx(fx, nova && antes ? { morale: 1.5 } : {}), r: `${plural(p.toques, 'toque', 'toques')} sem cair. ${t}${nova && antes ? ` A melhor marca era ${antes}.` : ''}` };
    },
    sorteia: (c, r) => ({ toques: int(r, 8, 34) }),
  },
};

export const NOMES = Object.keys(JOGOS);

const atoDe = (s) => ATOS.find((a) => a.id === s.ato) || { t: 'Prova prática', d: 'Baliza, com o instrutor do lado e o Binho atrás.' };
// Quem vai junto: o companheiro da vez e gente do elenco que esteja inteira.
function turma(c, r, v, n) {
  const L = shuffle(r, squadOf(c, c.clubId).filter((q) => !ehGente(c, q.id) && !q.inj && q.id !== v.ids.mate).map((q) => q.id));
  return [v.ids.mate, ...L].filter(Boolean).slice(0, n);
}
export function gameStop(c, jogo, { ato = null, modo = 0 } = {}) {
  const v = voices(c), r = rngOf(c), s = { type: 'jogo', jogo, ato, modo, v, semente: int(r, 1, 1e6) }, n = { kart: 5, altinha: 1 }[jogo];
  if (n) s.rivais = turma(c, r, v, n);
  return s;
}
// Programa junto: a mesma corrida (ou roda) para os dois, e o outro ocupa o lugar de um rival.
export function mesmoJogo(a, b) {
  if (a.jogo === 'kart') a.rivais = a.rivais.slice(0, 4);
  a.junto = b.junto = true; b.semente = a.semente;
  if (a.rivais) b.rivais = a.rivais.slice();
}
export function gameView(c, s) {
  const a = atoDe(s);
  return { type: 'jogo', jogo: s.jogo, junto: !!s.junto, semente: s.semente, titulo: fill(a.t, s.v), sub: fill(a.d, s.v), hints: hints(c, a.fx, s.v), ...JOGOS[s.jogo].ver(c, s) };
}
export function runGame(c, s, placar) {
  const J = JOGOS[s.jogo], r = rngOf(c), a = atoDe(s), p = placar || { ...J.sorteia(c, r), auto: true }, out = J.placar(c, r, p, s), v = p.rival ? { ...s.v, mate: p.rival } : s.v;
  // Largou no meio: o cansaço fica, a parte boa não.
  const base = p.desistiu ? { energy: (a.fx && a.fx.energy) || 0 } : a.fx;
  return { ok: true, text: fill(out.r, v), changes: applyFx(c, r, sumFx(base, out.fx), v, fill(a.t, v)) };
}
