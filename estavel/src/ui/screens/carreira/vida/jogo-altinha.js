// A altinha na tela: o papel com as quatro partes do corpo e o botão de cada uma; no jogo, a conta, as
// três bolas, o anel que fecha em volta da bola, a frase que vem e o Binho narrando.
import { lookFromSeed } from '../../../../data/looks.js';
import { rngFrom } from '../../../../career/rng.js';
import { plural } from '../../../../career/text.js';
import { BOLAS } from '../../../../jogos/altinha/roda.js';
import { glyph } from '../../../kit.js';
import { binho, deRua, eu } from './elenco.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), poe = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
// O botão pela altura: o de baixo é o pé, o de cima é a cabeça.
const BOTAO = { pe: 'pass', coxa: 'lob', peito: 'shoot', testa: 'through' }, CAMPO = [['passPressed', 'pe'], ['lobPressed', 'coxa'], ['shootPressed', 'peito'], ['throughPressed', 'testa']];
const NOME = { pe: 'Pé', coxa: 'Coxa', peito: 'Peito', testa: 'Cabeça' }, CEDO = 0.95; // s antes do toque em que o anel aparece

// ---------- o Binho ----------

const CONTA = [[10, 'Dez! Já dá para contar para os outros.'], [20, 'Vinte! Ninguém respira!'], [30, 'Trinta! A Dona Marlene acordou!'], [45, 'Quarenta e cinco! Olha o telhado do lado!'], [60, 'Sessenta! Isso é coisa séria!'], [80, 'Oitenta! Eu vou precisar sentar!'], [100, 'CEM! CEM! Alguém viu isso?'], [130, 'Cento e trinta! Perdi a voz!'], [170, 'Cento e setenta. Eu nem conto mais, eu assisto.'], [220, 'Duzentos e vinte! Vou pedir para você assinar a bola.'], [300, 'Trezentos. Eu vou contar isso para os meus netos.']];
const ERRO = {
  dormiu: ['Essa passou olhando para você!', 'A bola foi. Você ficou.', 'Dormiu em pé!'], tarde: ['Chegou atrasado! A bola não espera.', 'Quase! Um tantinho antes.'],
  cedo: ['Calma! Ela ainda estava descendo!', 'Foi antes dela. Escuta a batida!'], trocou: ['Era de {parte}! De {parte}!', 'Foi com tudo, menos com {a}.'],
};
const NIVEL = ['', ['Agora vale peito', 'entrou o tamborim'], ['Agora vale cabeça', 'entrou o cavaquinho'], ['Apertou o passo', 'entrou a caixa'], ['No meio da batida', 'entrou o agogô'], ['Roda de mestre', 'a rua inteira no assobio']];
const PUBLICO = ['', ['Acendeu um telhado', 'tem gente olhando'], ['Mais um telhado', 'já estão contando junto'], ['O morro inteiro olhando', 'hoje ninguém dorme']];
const COMO = { dormiu: 'passou direto', tarde: 'chegou atrasado', cedo: 'foi antes da bola', trocou: 'era de ' }, ARTIGO = { pe: 'o pé', coxa: 'a coxa', peito: 'o peito', testa: 'a cabeça' };

// ---------- o papel ----------

// De lado, com a bola na altura de cada toque e o fio até o botão. Um metro vale dez.
const TOQUES = [['testa', 14.6, 3.2], ['peito', 15.6, 8.4], ['coxa', 17.4, 13.6], ['pe', 18.8, 18.8]], ALTURA = { testa: 4.4, peito: 8, coxa: 11.6, pe: 17.2 };
const corpo = (f) => `<div class="jogo-corpo"><svg viewBox="0 0 30 22" aria-hidden="true"><path class="chao" d="M1 21.4 H27"/><circle class="gente" cx="10.6" cy="3.5" r="1.75"/><path class="gente" d="M10.3 6.8 L9.9 12.2" stroke-width="3.5"/><path class="gente" d="M9.7 12.6 L9.3 16.8 L8.8 20.7 H10.2" stroke-width="1.75"/><path class="gente" d="M10.5 12.5 L13.6 14.6 L14.9 18.6 L16.4 18" stroke-width="1.75"/><path class="gente" d="M9.8 7 L7 10 L4.6 9.3 M10.6 7 L12.6 10 L14.4 9" stroke-width="1.35"/>
  ${TOQUES.map(([p, x, y]) => `<path class="fio" d="M${x + 1.3} ${ALTURA[p]} L25.4 ${y} H30"/><circle class="bola" cx="${x}" cy="${ALTURA[p]}" r="1.1"/>`).join('')}</svg>
  <ul>${TOQUES.map(([p]) => `<li>${glyph(BOTAO[p], f)}<b>${NOME[p]}</b></li>`).join('')}</ul></div>`;

export function altinha(run, s, flow) {
  const voce = eu(run), p2 = run.c.players[s.rivais[0]], colega = p2 ? deRua(run, p2) : { look: { ...lookFromSeed(s.semente), outfit: 'agasalho' }, height: 1.76, name: 'O vizinho' }, kit = run.team ? run.team.kit : { shirt: 0x17a05a, trim: 0xf4d21f };
  const quem = ['', 'Binho', colega.name], r = rngFrom(s.semente), um = (L) => L[Math.floor(r() * L.length)];
  let melhor = 0, bateu = false, fala = 'Espera a bola. Fechou o anel, bota o pé!', falaT = 4, vez = 0; // melhor: da noite, entre uma rodada e outra
  const diz = (t, dura = 2.6) => { fala = t; falaT = dura; };

  // Anéis e botões por cima da bola. O primeiro fecha; o segundo só mostra onde é.
  function mira(q, J) {
    const A = J.aneis().slice(0, 2), [alvo, sombra, anel, outra] = q('aneis').children, a = A[0], perto = a && a.falta < CEDO ? lim((CEDO - a.falta) / 0.14, 0, 1) : 0, agora = a && Math.abs(a.falta) < 0.065;
    for (const [c, k] of [[alvo, 1.22], [sombra, 0], [anel, 0]]) { c.style.opacity = perto; if (perto) { c.setAttribute('cx', a.x); c.setAttribute('cy', a.y); c.setAttribute('r', a.r * (k || 1.3 + 3.4 * Math.max(0, a.falta))); } }
    anel.classList.toggle('agora', !!agora); botao(q('botao'), a, perto, agora);
    // A seguinte só aparece quando é noutra parte do corpo: na mesma, um desenho cobriria o outro.
    const b = A[1], v = b && a && b.c.parte !== a.c.parte && b.falta < 1.7 ? 0.55 : 0; outra.style.opacity = v; if (v) { outra.setAttribute('cx', b.x); outra.setAttribute('cy', b.y); outra.setAttribute('r', b.r * 1.22); } botao(q('depois'), b, v, false);
  }
  function botao(el, a, v, agora) {
    el.style.opacity = v; if (!v) return; const k = a.c.parte + flow.family; if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = glyph(BOTAO[a.c.parte], flow.family); } el.classList.toggle('agora', !!agora); el.style.transform = `translate(${(a.x + a.r * 1.5).toFixed(1)}px, ${(a.y + a.r * 1.1).toFixed(1)}px)`;
  }
  // O toque deixa uma marca que abre e some: verde é no tempo.
  function marca2(q, J, a) { const L = q('marcas'), n = vez++ % 3, c = L.children[n], P = J.ponto(a.x, a.y, a.z); c.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px)`; c.className = ''; void c.offsetWidth; c.className = a.nota > 1 ? 'bom' : a.nota ? 'foi' : 'ruim'; c.textContent = a.nota > 1 ? '+2' : a.nota ? '+1' : ''; }

  return {
    lugar: 'laje', hora: 'noite', espera: 2.4, ok: 'Entrar na roda', pula: 'Resolver sem jogar', denovo: 'Mais uma rodada', encerra: 'Descer da laje', onde: 'Laje da pensão',
    comandos: [['mira', 'Escolher quem recebe'], ['start', 'Pausa']],
    dica: 'O anel fecha em volta da bola. Aperte quando ele encostar nela: no tempo certo, o toque vale dois.',
    cria: async (o) => new (await import('../../../../jogos/altinha/cena.js')).JogoAltinha(run.app.stage, { gente: [voce, binho(), colega], melhor: s.melhor, dono: voce.name.toLocaleUpperCase('pt-BR'), camisa: [kit.shirt, kit.trim ?? 0xf4d21f], seed: s.semente, ...o }),
    cartaz: () => `<p class="jogo-fatos"><b>${BOLAS} bolas</b><b>Vale a maior sequência</b><b>${s.melhor ? `Seu recorde: ${s.melhor}` : 'Sem recorde ainda'}</b></p>${corpo(flow.family)}`,
    placar: () => `<svg class="jg-aneis" data-j="aneis" aria-hidden="true"><circle class="alvo"/><circle class="sombra"/><circle class="anel"/><circle class="outra"/></svg><div class="jg-marcas" data-j="marcas"><b></b><b></b><b></b></div>
      <div class="jg-botao" data-j="depois"></div><div class="jg-botao" data-j="botao"></div><div class="jg-frase" data-j="frase"></div><div class="jg-aqui" data-j="aqui"></div>
      <div class="jg-conta"><div class="jg-pos"><b class="num" data-j="n">0</b><span data-j="nt">toques</span></div><div class="jg-volta"><small>Recorde</small><b class="num" data-j="melhor">${Math.max(s.melhor, melhor) || '–'}</b></div></div>
      <ol class="jg-bolas" data-j="bolas">${'<li><i></i><b class="num"></b></li>'.repeat(BOLAS)}</ol><div class="jg-fala" data-j="fala"><b>Binho</b><span></span></div>`,
    marca(p, el, J, dt) {
      const R = J.roda, q = (n) => el.querySelector(`[data-j="${n}"]`), n = R.vale ? R.n : 0, c = q('n');
      if (c.textContent !== String(n)) { const sobe = n > +c.textContent; c.textContent = n; poe(q('nt'), n === 1 ? 'toque' : 'toques'); if (sobe) { c.parentElement.classList.remove('pula'); void c.offsetWidth; c.parentElement.classList.add('pula'); } }
      [...q('bolas').children].forEach((li, i) => { const x = R.series[i]; li.className = x ? 'foi' : i === R.series.length ? 'vai' : ''; poe(li.lastElementChild, x ? String(x.n) : ''); });
      mira(q, J);
      // A frase inteira de quem joga, em botões; o da vez vem primeiro.
      const L = R.fase === 'fim' || R.auto ? [] : R.fila.filter((x) => !x.q && !x.auto && x.p === null), k = L.map((x) => x.parte).join() + flow.family, f = q('frase'); if (f.dataset.k !== k) { f.dataset.k = k; f.innerHTML = L.length > 1 ? L.map((x) => glyph(BOTAO[x.parte], flow.family)).join('') : ''; }
      if (L.length) { const e = J.eu(), P = J.ponto(e.x, 0, e.z + 0.42); f.style.transform = `translate(${P.x.toFixed(1)}px, min(${P.y.toFixed(1)}px, 100vh - 3.4rem)) translate(-50%, 0)`; }
      // Um deles pede a bola: mandar para ele vale três.
      const a = q('aqui'), quer = R.chama && R.t >= R.chama.t ? R.chama.q : 0; a.classList.toggle('show', !!quer); if (quer) { const P = J.naTela(quer), g = quer + flow.family; if (a.dataset.k !== g) { a.dataset.k = g; a.innerHTML = `<b>Aqui!</b>${glyph(quer === 1 ? 'cima' : 'baixo', flow.family)}`; } a.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px) translate(-50%, -100%)`; }
      const F = q('fala'); if (fala) { F.lastElementChild.textContent = fala; fala = null; F.classList.remove('show'); void F.offsetWidth; F.classList.add('show'); } else if (falaT > 0 && (falaT -= dt) <= 0) F.classList.remove('show');
    },
    comando(inp, J) { J.comando.mira = inp.moveZ < -0.4 ? 1 : inp.moveZ > 0.4 ? -1 : 0; for (const [campo, parte] of CAMPO) if (inp[campo]) J.aperta(parte); },
    aviso(a, J, el) {
      const q = (n) => el.querySelector(`[data-j="${n}"]`);
      if (a.tipo === 'toque') {
        if (a.meu) marca2(q, J, a); if (a.vale && a.n > melhor) { melhor = a.n; if (melhor > s.melhor) poe(q('melhor'), String(melhor)); } const antes = a.n - a.vale, m = CONTA.find(([n]) => antes < n && a.n >= n); if (m) diz(m[1]);
        if (a.meu && s.melhor && !bateu && a.n > s.melhor) { bateu = true; return { t: 'Recorde da laje', d: `passou dos ${s.melhor}`, bom: true, grande: true }; } return null;
      }
      if (a.tipo === 'nivel') return { t: NIVEL[a.k][0], d: NIVEL[a.k][1], bom: true };
      if (a.tipo === 'publico') return { t: PUBLICO[a.k][0], d: PUBLICO[a.k][1], bom: true };
      if (a.tipo === 'atendeu') return { t: '+3', d: `${quem[a.q]} pediu, você mandou`, bom: true };
      if (a.tipo === 'caiu') { marca2(q, J, { ...a, nota: 0 }); diz(a.ultima ? 'NA RUA! Cuidado aí embaixo!' : um(ERRO[a.motivo]).replaceAll('{parte}', NOME[a.parte].toLowerCase()).replace('{a}', ARTIGO[a.parte]), 3); return { t: plural(a.n, 'toque', 'toques'), d: a.ultima ? 'era a última bola' : J.roda.series.length === BOLAS - 1 ? 'resta uma bola' : 'restam duas bolas', ruim: true }; }
      if (a.tipo === 'rua') { diz('Quem isolou, desce. É a regra da laje.', 3); return null; }
      if (a.tipo === 'devolve') { diz('Olha ela voltando! Valeu, vizinho!', 3); return null; }
      return null;
    },
    grito: (J) => plural(J.roda.melhor, 'toque', 'toques'),
    resultado(J) { melhor = Math.max(melhor, J.roda.melhor); return { toques: melhor }; },
    resumo(J) {
      const R = J.roda, n = R.melhor, i = R.series.findIndex((x) => x.n === n), pct = R.dados ? Math.round((100 * R.certos) / R.dados) : 0;
      return `<h2>${plural(n, 'toque', 'toques')}</h2><ol class="jogo-series">${R.series.map((x, k) => `<li${k === i ? ' class="melhor"' : ''}><span>${k + 1}ª bola</span><b class="num">${x.n}</b><em>${x.motivo === 'trocou' ? COMO.trocou + NOME[x.parte].toLowerCase() : COMO[x.motivo]}</em></li>`).join('')}</ol>
        <p class="jogo-fatos"><b>${pct}% no tempo certo</b><b>${melhor > n ? `Melhor da noite: ${melhor}` : n > s.melhor ? 'Recorde da laje' : `Recorde: ${s.melhor}`}</b></p>`;
    },
  };
}
