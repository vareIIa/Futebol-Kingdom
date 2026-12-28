// O kartódromo na tela: a corrida com o elenco e a tentativa de recorde. Cada um é uma ficha para
// jogo.js, que cuida do que é igual em todos (cartaz, pausa, resultado).
import { LARGADA } from '../../../../jogos/kart/pista.js';
import { ritmoDe } from '../../../../jogos/kart/piloto.js';
import { rngFrom, shuffle } from '../../../../career/rng.js';
import { lookFromSeed } from '../../../../data/looks.js';
import { esc } from '../../../kit.js';
import { hex } from '../../../theme.js';
import { seedOf } from '../pecas.js';
import { deRua, eu } from './elenco.js';
import { longe, nome, nomeia, tinta } from './jogo-dupla.js';

const VOLTAS = 3, mundo = async (run, o) => new (await import('../../../../jogos/kart/cena.js')).JogoKart(run.app.stage, o);
export const segundos = (t) => `${Math.floor(t / 100)}s${String(Math.round(t % 100)).padStart(2, '0')}`; // centésimos
const relogio = (s) => segundos(Math.floor(s * 100 + 1e-6)), sinal = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2).replace('.', ',')}`;

// Pinturas do kartódromo. Os rivais ficam com as cinco mais diferentes da cor de quem joga.
const PINTURAS = [[0xd8412f, 0xf4f1e6], [0x1f4f9c, 0xf2b61c], [0xf2b61c, 0x15181c], [0x2f7a52, 0xf4f1e6], [0x6b3f8f, 0xf4f1e6], [0xe9e5d8, 0xd8412f], [0x1b9aa0, 0x15181c], [0xe87722, 0xf4f1e6], [0x2b2f3a, 0xe9c04f]];
// Quando falta gente do elenco, o kartódromo completa a grade.
const DA_CASA = ['O cronometrista', 'O filho do dono', 'O moço do capacete', 'O vizinho', 'O instrutor'];

function voce(run) {
  const b = eu(run), k = run.team ? run.team.kit : { shirt: 0x17a05a, shorts: 0xf4d21f }, cor2 = [k.trim, k.p2, k.shorts, 0xf4f1e6].find((c) => c != null && longe(c, k.shirt) > 140) ?? 0x15181c;
  return { nome: b.name, look: b.look, height: b.height, numero: b.number, cor: k.shirt, cor2, ritmo: 0.8, vaga: 5 };
}
// As duas pessoas, na ordem de gente: a cor de cada uma é a do kart dela. A do segundo muda se for quase a do primeiro.
function vocesDois(d) {
  const cores = d.gente.map((g) => tinta(g.cor)); if (longe(...cores) < 90) cores[1] = PINTURAS.map(([c]) => c).sort((a, b) => longe(b, cores[0]) - longe(a, cores[0]))[0];
  return d.gente.map((g, i) => ({ nome: g.nome, look: g.look, height: g.height || 1.78, numero: g.numero || i + 8, cor: cores[i], cor2: longe(cores[i], 0xf4f1e6) > 140 ? 0xf4f1e6 : 0x15181c, ritmo: 0.8, vaga: 4 + ((i + d.semente) % 2) }));
}
// s.ritmo: a volta do mais rápido, em centésimos; cada um atrás dele é um pouco mais lento.
function grade(run, s, d) {
  const r = rngFrom(s.semente), gente = s.rivais.map((id) => run.c.players[id]).filter(Boolean).map((p) => { const b = deRua(run, p); return { nome: p.name, look: b.look, height: b.height, numero: b.number }; });
  while (gente.length < 5) { const nome = DA_CASA[gente.length], h = seedOf(nome); gente.push({ nome, look: { ...lookFromSeed(h), outfit: 'agasalho' }, height: 1.68 + (h % 20) / 100, numero: 30 + (h % 60) }); }
  const nos = d ? vocesDois(d) : [voce(run)], perto = (c) => Math.min(...nos.map((q) => longe(c, q.cor))), n = 6 - nos.length, L = Array.from({ length: n }, (_, i) => i), cores = PINTURAS.slice().sort((a, b) => perto(b[0]) - perto(a[0])).slice(0, n), vagas = shuffle(r, L), forca = shuffle(r, L);
  return [...nos, ...gente.slice(0, n).map((g, i) => ({ ...g, cor: cores[i][0], cor2: cores[i][1], vaga: vagas[i], ritmo: ritmoDe((s.ritmo / 100) * (1 + 0.014 * forca[i])), coragem: 0.3 + r() * 0.6, mao: 0.55 + r() * 0.4 }))];
}

// ---------- mapa ----------

// Traçado visto de cima, com a largada marcada. Devolve quem põe um ponto nele.
function mapa(cv, P) {
  const g = cv.getContext('2d'), k = devicePixelRatio || 1, w = (cv.width = cv.clientWidth * k), h = (cv.height = cv.clientHeight * k), X = Array.from(P.x), Z = Array.from(P.z), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), f = Math.min((w * 0.86) / (x1 - x0), (h * 0.86) / (z1 - z0));
  const em = (x, z) => [w / 2 + (x - (x0 + x1) / 2) * f, h / 2 + (z - (z0 + z1) / 2) * f], linha = new Path2D(); X.forEach((x, i) => linha[i ? 'lineTo' : 'moveTo'](...em(x, Z[i]))); linha.closePath();
  const i = Math.round(LARGADA / P.ds), [a, b] = em(X[i], Z[i]), dx = -P.tz[i] * h * 0.07, dz = P.tx[i] * h * 0.07;
  return {
    limpa() { g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.strokeStyle = 'rgba(21, 24, 28, .8)'; g.lineWidth = h * 0.085; g.stroke(linha); g.strokeStyle = '#f3f5f4'; g.lineWidth = h * 0.034; g.stroke(linha); g.beginPath(); g.moveTo(a - dx, b - dz); g.lineTo(a + dx, b + dz); g.lineWidth = h * 0.022; g.stroke(); },
    ponto(x, z, cor, r = 0.045, oco = false) { const [u, v] = em(x, z); g.beginPath(); g.arc(u, v, r * h, 0, 7); g.lineWidth = h * 0.018; g.strokeStyle = oco ? cor : '#15181c'; if (!oco) { g.fillStyle = cor; g.fill(); } g.stroke(); },
  };
}

// ---------- placar ----------

const poe = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
const velocimetro = '<div class="jg-vel"><b class="num" data-j="vel">0</b><small>km/h</small></div>', luzes = '<div class="jg-luzes" data-j="luzes"><i></i><i></i><i></i></div>';
// O que é igual nos dois: velocidade, mapa e as luzes da largada.
function comum(p, el, J) {
  const C = J.corrida, eu_ = J.meu, q = (n) => el.querySelector(`[data-j="${n}"]`); if (!p.mapa || p.mapaEm !== q('mapa')) { p.mapaEm = q('mapa'); p.mapa = mapa(p.mapaEm, C.P); }
  poe(q('vel'), String(Math.round(eu_.v.vel * 3.6)));
  p.mapa.limpa(); const f = J.fantasma; if (J.vulto && J.vulto.raiz.visible && f) { const [x, z] = [J.vulto.raiz.position.x, J.vulto.raiz.position.z]; p.mapa.ponto(x, z, '#cfd8ff', 0.045, true); }
  for (const k of C.karts) if (k !== eu_) p.mapa.ponto(k.v.x, k.v.z, hex(k.p.cor), k.id < J.gente ? 0.06 : 0.045); if (J.D) nomeia(q('nome'), J.outro()); p.mapa.ponto(eu_.v.x, eu_.v.z, hex(eu_.p.cor), 0.066);
  return q;
}
const LUGAR = ['', 'Primeiro lugar', 'Segundo lugar', 'Terceiro lugar', 'Quarto lugar', 'Quinto lugar', 'Último lugar'];
const COMANDOS = [['gas', 'Acelerar'], ['brake', 'Frear e dar ré'], ['steer', 'Virar'], ['look', 'Olhar para trás'], ['north', 'Trocar a câmera'], ['start', 'Pausa']];
const comando = (inp, J) => { Object.assign(J.comando, { volante: inp.steer, gas: inp.gas, freio: inp.brake, tras: inp.lookBack }); if (inp.northPressed) J.capacete = !J.capacete; };
const CONTRAMAO = { t: 'Contramão', d: 'a pista vai para o outro lado' };
const base = { lugar: 'kart', hora: 'noite', comandos: COMANDOS, dica: 'Freie antes da curva e acelere na saída. Na grama o kart quase para.', comando };

// O que a carreira quer saber do outro: como ele foi, e se ficou até o fim.
const junto = (J, mais) => (J.D ? { junto: { nome: J.D.nome, sozinho: J.D.so, ...mais(J.corrida.karts[1 - J.lado]) } } : null);

export function corrida(run, s, flow, d) {
  const pilotos = grade(run, s, d), eu_ = pilotos[d ? d.eu : 0], ele = d ? pilotos[1 - d.eu] : null, chama = (k) => (k === eu_ ? 'Você' : k.nome), classe = (k) => (k === eu_ ? ' class="eu"' : k === ele ? ' class="par"' : ''), largada = pilotos.slice().sort((a, b) => a.vaga - b.vaga);
  return {
    ...base, ok: 'Correr', pula: 'Resolver sem correr', onde: 'Kartódromo Pneu Careca',
    cria: (o) => mundo(run, { modo: 'corrida', voltas: VOLTAS, pilotos, seed: s.semente, recorde: '38s90', dono: 'IMPOSSÍVEL', ...o }),
    cartaz: () => `<p class="jogo-fatos"><b>${VOLTAS} voltas</b><b>6 karts</b><b>${s.melhor ? `Sua melhor: ${segundos(s.melhor)}` : d ? 'Vocês largam atrás' : 'Largando em último'}</b></p>
      <ol class="jogo-grade">${largada.map((k, i) => `<li${classe(k)}><i class="num">${i + 1}</i><em style="--cor:${hex(k.cor)};--cor2:${hex(k.cor2)}"></em><b>${esc(chama(k))}</b></li>`).join('')}</ol>`,
    placar: () => `${d ? nome(d) : ''}<div class="jg-pos"><b class="num" data-j="pos">6</b><i>º</i><span>de 6</span></div><div class="jg-volta"><small>Volta</small><b class="num" data-j="volta">1/${VOLTAS}</b></div>
      <ol class="jg-ordem" data-j="ordem">${pilotos.map(() => '<li><i class="num"></i><em></em><b></b><span class="num"></span></li>').join('')}</ol>
      <div class="jg-tempo"><b class="num" data-j="tempo">0s00</b><small data-j="melhor"></small></div>${velocimetro}${luzes}<canvas class="jg-mapa" data-j="mapa"></canvas>`,
    marca(p, el, J, dt) {
      const C = J.corrida, k = J.meu, q = comum(p, el, J), pos = q('pos'); if (pos.textContent !== String(k.pos)) { pos.textContent = k.pos; pos.parentElement.classList.remove('pula'); void pos.offsetWidth; pos.parentElement.classList.add('pula'); }
      poe(q('volta'), `${Math.min(VOLTAS, Math.max(1, k.volta))}/${VOLTAS}`); poe(q('tempo'), relogio(C.fase === 'grade' || !k.volta ? 0 : k.fim ? k.voltas.at(-1) : C.t - k.t0)); poe(q('melhor'), k.melhor ? `Melhor ${relogio(k.melhor)}` : '');
      if ((p.ordemT = (p.ordemT || 0) - dt) > 0) return; p.ordemT = 0.2;
      C.ordem.forEach((o, i) => { const li = q('ordem').children[i], d = (o.m - k.m) / Math.max(7, k.v.u), perto = (Math.abs(i + 1 - k.pos) === 1 || (o.p === ele && o !== k)) && C.t > 3 && !k.fim && !o.fim; li.className = o === k ? 'eu' : o.p === ele ? 'par' : ''; poe(li.children[0], String(i + 1)); li.children[1].style.setProperty('--cor', hex(o.p.cor)); li.children[1].style.setProperty('--cor2', hex(o.p.cor2)); poe(li.children[2], chama(o.p)); poe(li.children[3], perto ? sinal(-d).slice(0, -1) : ''); });
    },
    aviso(a, J) {
      if (a.tipo === 'contramao') return CONTRAMAO;
      if (a.tipo === 'passou') return { t: 'Passou', d: a.nome, bom: true }; if (a.tipo === 'perdeu') return { t: a.nome, d: 'passou você' };
      if (a.tipo === 'largou') return { t: a.nome, d: 'saiu: a máquina assume o kart' }; if (a.tipo === 'chegouEle') return { t: ele.nome, d: 'recebeu a bandeirada' }; if (a.tipo === 'chegou' && d) return { t: LUGAR[J.meu.pos], bom: J.meu.pos <= 3 };
      if (a.tipo === 'volta') return { t: a.ultima ? 'Última volta' : relogio(a.k), d: a.ultima ? relogio(a.k) : a.extra ? 'sua melhor na corrida' : '' };
      return null;
    },
    fim: (J) => LUGAR[J.meu.pos],
    // junto: { nome, sozinho, pos, melhor, frente }   o lugar e a melhor volta do parceiro · cheguei na frente dele
    resultado(J) { const k = J.meu, R = J.corrida.resultado(), em = (id) => R.findIndex((x) => x.id === id) + 1, pos = em(k.id); return { pos, melhor: Math.round(k.melhor * 100), rival: R[pos > 1 ? 0 : 1].nome, ...junto(J, (o) => ({ pos: em(o.id), melhor: Math.round(o.melhor * 100), frente: pos < em(o.id) })) }; },
    resumo(J, r) {
      const R = J.corrida.resultado(), t0 = R[0].t;
      return `<h2>${LUGAR[r.pos]}</h2><ol class="jogo-grade jogo-chegada">${R.map((x, i) => `<li${classe(pilotos[x.id])}><i class="num">${i + 1}</i><em style="--cor:${hex(pilotos[x.id].cor)};--cor2:${hex(pilotos[x.id].cor2)}"></em><b>${esc(chama(pilotos[x.id]))}</b><span class="num">${i ? sinal(x.t - t0) : `${Math.floor(x.t / 60)}min${relogio(x.t % 60).padStart(5, '0')}`}</span></li>`).join('')}</ol>`;
    },
  };
}

export function recorde(run, s, flow, d) {
  const pilotos = d ? vocesDois(d) : [voce(run)], dele = (J) => J.corrida.karts[1 - J.lado].melhor;
  let melhor = 0; // a melhor da sessão, em centésimos (vale entre uma bateria e outra)
  const alvos = [...s.placas, { t: s.recorde, nome: s.meu ? 'seu recorde' : '“impossível”', tem: s.meu, giz: true }], nota = () => Math.min(melhor || 1e6, s.melhor || 1e6);
  // (Placa só vale em tomada de tempo: a volta feita na corrida não conta.)
  const tem = (a, t = melhor) => a.tem || (t > 0 && t <= a.t), lista = () => { const vai = alvos.find((a) => !tem(a)); return alvos.map((a) => `<li class="${tem(a) ? 'tem' : a === vai ? 'vai' : ''}${a.giz ? ' giz' : ''}"><b class="num">${segundos(a.t)}</b><span>${esc(a.nome)}</span></li>`).join(''); };
  return {
    ...base, ok: 'Acelerar', pula: 'Resolver sem correr', onde: 'Kartódromo Pneu Careca', denovo: 'Mais uma bateria', encerra: 'Devolver o capacete',
    cria: (o) => mundo(run, { modo: 'recorde', voltas: VOLTAS, pilotos, seed: s.semente, fantasma: s.volta, marca: s.melhor / 100, recorde: segundos(s.meu ? s.melhor : s.recorde), dono: s.meu ? voce(run).nome.toLocaleUpperCase('pt-BR') : 'IMPOSSÍVEL', ...o }),
    cartaz: () => `<p class="jogo-fatos"><b>${VOLTAS} voltas</b><b>Largada lançada</b><b>${s.melhor ? `Sua melhor: ${segundos(s.melhor)}` : 'Nenhuma volta anotada'}</b></p><ol class="jogo-alvos">${lista()}</ol>`,
    placar: () => `${d ? `${nome(d)}<div class="jg-disputa" data-j="disputa"><span>Você</span><b class="num"></b><span>${esc(d.gente[1 - d.eu].nome)}</span><b class="num"></b></div>` : ''}<div class="jg-volta"><small>Volta</small><b class="num" data-j="volta">1/${VOLTAS}</b></div><div class="jg-crono"><b class="num" data-j="tempo">0s00</b><i class="num" data-j="dif"></i></div>
      <ol class="jg-alvos" data-j="alvos">${lista()}</ol>${velocimetro}<canvas class="jg-mapa" data-j="mapa"></canvas>`,
    marca(p, el, J) {
      const C = J.corrida, k = J.meu, q = comum(p, el, J), x = k.volta && !k.fim ? J.diferenca() : null, dif = q('dif');
      poe(q('volta'), k.volta ? `${Math.min(VOLTAS, k.volta)}/${VOLTAS}` : 'de embalo'); poe(q('tempo'), relogio(!k.volta ? 0 : k.fim ? k.voltas.at(-1) : C.t - k.t0));
      poe(dif, x == null ? '' : sinal(x)); dif.className = `num ${x == null ? '' : x < 0 ? 'bom' : 'ruim'}`;
      if (d) { const [, a, , b] = q('disputa').children, v = dele(J); poe(a, k.melhor ? relogio(k.melhor) : '–'); poe(b, v ? relogio(v) : '–'); a.classList.toggle('bom', k.melhor > 0 && (!v || k.melhor < v)); b.classList.toggle('bom', v > 0 && (!k.melhor || v < k.melhor)); }
    },
    aviso(a, J, el) {
      if (a.tipo === 'contramao') return CONTRAMAO; if (a.tipo === 'largou') return { t: a.nome, d: 'saiu da pista: agora é você e o relógio' };
      if (a.tipo === 'voltaDele' && a.extra) return { t: `${d.gente[1 - d.eu].nome} ${relogio(a.k)}`, d: J.meu.melhor && J.meu.melhor < a.k ? 'a sua ainda é melhor' : 'é a volta a bater' };
      if (a.tipo !== 'volta') return null; const t = Math.floor(a.k * 100 + 1e-6), antes = nota(), alvo = alvos.filter((x) => !tem(x) && t <= x.t && !x.giz).pop(); melhor = Math.min(melhor || 1e6, t); el.querySelector('[data-j="alvos"]').innerHTML = lista();
      if (t < s.recorde && antes >= s.recorde) return { t: relogio(a.k), d: 'o “impossível” caiu', bom: true, grande: true };
      return { t: relogio(a.k), d: alvo ? `vale a ${alvo.nome}` : t < antes ? 'sua melhor volta' : `${sinal((t - antes) / 100)} da sua melhor`, bom: t < antes };
    },
    fim: (J) => (d && !J.D.so && dele(J) ? (J.meu.melhor < dele(J) ? 'A volta é sua' : `A volta é de ${J.D.nome}`) : relogio(Math.min(...J.meu.voltas))),
    // junto: { nome, sozinho, melhor, frente }   a melhor volta do parceiro nesta bateria · a minha foi melhor
    resultado: (J) => ({ melhor: melhor || 0, volta: J.fantasma, ...junto(J, (o) => ({ melhor: Math.floor(o.melhor * 100 + 1e-6), frente: J.meu.melhor > 0 && (!o.melhor || J.meu.melhor < o.melhor) })) }),
    resumo: (J, r) => `<h2 class="tempo">${r.melhor ? segundos(r.melhor) : 'SEM TEMPO'}</h2>${J.D ? `<ol class="jogo-grade jogo-chegada">${[J.meu, J.corrida.karts[1 - J.lado]].sort((a, b) => (a.melhor || 1e3) - (b.melhor || 1e3)).map((k, i) => `<li class="${k === J.meu ? 'eu' : 'par'}"><i class="num">${i + 1}</i><em style="--cor:${hex(k.p.cor)};--cor2:${hex(k.p.cor2)}"></em><b>${esc(k === J.meu ? 'Você' : k.nome)}</b><span class="num">${k.melhor ? relogio(k.melhor) : 'sem tempo'}</span></li>`).join('')}</ol>` : ''}<p class="jogo-fatos">${J.meu.voltas.map((t, i) => `<b>Volta ${i + 1}: ${relogio(t)}</b>`).join('')}</p><ol class="jogo-alvos">${lista()}</ol>`,
  };
}
