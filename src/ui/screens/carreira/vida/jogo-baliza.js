// A prova da baliza na tela: o papel com os três passos, o placar do exame (manobras, toques,
// relógio, volante e a vista de cima), a fala de quem vai junto e a ficha com o carimbo.
import { CORPO, REGRAS, RUA, VAGA } from '../../../../jogos/baliza/prova.js';
import { esc } from '../../../kit.js';
import { povo } from '../cenario.js';
import { binho, elenco, eu } from './elenco.js';
import { nome, nomeia } from './jogo-dupla.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), poe = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

// Quem dita a manobra, conforme o jeito escolhido na cena da prova: com calma, de uma vez ou com
// o Binho narrando. As chaves são as de Prova.etapa.
const FALAS = [
  { quem: 'Instrutor', passe: 'Passe da vaga e emparelhe com o cone da frente.', pareao: 'Pode parar aí.', direita: 'Agora ré, com o volante todo para a direita.', volte: 'Foi longe. Volte de ré, reto.', esquerda: 'Todo para a esquerda, devagar.', saia: 'Assim não entra. Vá para a frente e alinhe.', alinhe: 'Endireite o carro com o meio-fio.', frente: 'Sobrou traseira. Um pouco para a frente.', tras: 'Sobrou bico. Um pouco para trás.', pare: 'Está dentro. Solte os pedais.' },
  { quem: 'Instrutor', passe: 'Passe da vaga. Sem pressa. Por favor.', pareao: 'Aí. Aí! Pode parar!', direita: 'Ré, tudo para a direita. De-va-gar.', volte: 'Aí já é outro bairro. Volte de ré.', esquerda: 'Esquerda! Tudo para a esquerda!', saia: 'Não. Para a frente. De novo. Respire.', alinhe: 'Endireite. Eu rezo daqui.', frente: 'Um pouco para a frente. Eu disse um pouco.', tras: 'Um pouco para trás. Pouco!', pare: 'Solte tudo. Não encoste em mais nada.' },
  { quem: 'Binho', passe: 'Lá vem ele! Passa da vaga e emparelha com o cone!', pareao: 'PAROU! É agora, minha gente!', direita: 'Engatou a ré! Volante TODO para a direita!', volte: 'Foi longe demais! Volta de ré, volta!', esquerda: 'Virou o jogo! TUDO para a esquerda!', saia: 'Não deu! Vai para a frente e começa de novo!', alinhe: 'Quase! Endireita esse carro!', frente: 'Sobrou traseira! Um tiquinho para a frente!', tras: 'Sobrou bico! Um tiquinho para trás!', pare: 'ESTÁ DENTRO! Solta tudo! SOLTA TUDO!' },
];
const MOTIVO = { manobras: 'Precisou da quarta manobra. O limite é três.', toques: 'Dois toques. O limite é um.', cone: 'Derrubou o cone.', tempo: 'O tempo acabou antes da vaga.' };
// Observação do instrutor, pela distância do meio-fio (m).
const NOTA = [[0.24, 'Encostou como quem já tem financiamento.'], [0.46, 'Dentro da regra. Anotei com surpresa.'], [9, 'Dá para pegar um ônibus até a calçada, mas está dentro.']];
const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- o papel ----------

// A manobra em três quadros, vista de cima. A unidade do desenho é o metro.
const auto = (x, z, graus, oco) => `<g transform="translate(${x} ${z}) rotate(${graus})"${oco ? ' class="oco"' : ''}><rect x="${-CORPO.tras}" y="${-CORPO.meia}" width="${CORPO.tras + CORPO.frente}" height="${CORPO.meia * 2}" rx=".34"/><path d="M.28 -.56 Q.62 0 .28 .56 L.02 .5 L.02 -.5 Z M-1.42 -.5 L-1.62 -.54 Q-1.72 0 -1.62 .54 L-1.42 .5 Z"/></g>`;
const PASSOS = [
  ['Emparelhe com o cone da frente', `${auto(-2.8, -0.5, 0, true)}${auto(5.14, -0.5, 0)}<path class="seta" d="M-.6 -.5 H2.5 M1.8 -1.1 L2.5 -.5 L1.8 .1"/>`],
  ['Ré, volante todo para a direita', `${auto(5.14, -0.5, 0, true)}${auto(2.24, -0.35, -46)}`],
  ['Entrou a frente, todo para a esquerda', `${auto(2.24, -0.35, -46, true)}${auto(-0.4, 2.36, 0)}`],
];
const passos = () => `<ol class="jogo-passos">${PASSOS.map(([t, d], i) => `<li><svg viewBox="-4.9 -2.3 12.6 6.5" aria-hidden="true"><path class="calcada" d="M-5 ${RUA.meio} H8 V5 H-5 Z"/><rect class="vaga" x="${VAGA.x0}" y="${VAGA.z0}" width="${VAGA.x1 - VAGA.x0}" height="${VAGA.z1 - VAGA.z0}"/>${d}${[VAGA.x0, VAGA.x1].map((x) => [VAGA.z0, 3.28].map((z) => `<circle cx="${x}" cy="${z}" r=".24"/>`).join('')).join('')}</svg><span><b>${i + 1}</b> ${t}</span></li>`).join('')}</ol>`;

// ---------- a vista de cima ----------

// A frente do carro fica para o alto, como na câmera de cima: direita no volante é direita no mapa.
function mapa(cv, P) {
  const g = cv.getContext('2d'), k = devicePixelRatio || 1, w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const f = w / 8.6, v = P.v, meio = lim(v.x * 0.62, -7, 4), X = (z) => (z + 4.1) * f, Y = (x) => h / 2 - (x - meio) * f, ret = (x0, x1, z0, z1, cor) => { g.fillStyle = cor; g.fillRect(X(z0), Y(x1), (z1 - z0) * f, (x1 - x0) * f); };
  g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(21, 24, 28, .82)'; g.fillRect(0, 0, w, h); for (const s of [-1, 1]) ret(-40, 40, s > 0 ? RUA.meio : -9, s > 0 ? 9 : -RUA.meio, '#8f938f');
  g.strokeStyle = '#f3f5f4'; g.lineWidth = 0.11 * f; g.strokeRect(X(VAGA.z0), Y(VAGA.x1), (VAGA.z1 - VAGA.z0) * f, (VAGA.x1 - VAGA.x0) * f);
  const { pontos, bate } = P.rumo(16), ponta = P.marcha > 0 ? CORPO.frente : -CORPO.tras;
  if (P.fase === 'prova') for (const l of [-CORPO.meia, CORPO.meia]) for (const [a, b, cor] of bate < 0 ? [[0, 16, P.dentro() ? '#35d06f' : '#ffd23f']] : [[0, bate, '#ffd23f'], [bate, 16, '#ff5a4d']]) { g.strokeStyle = cor; g.lineWidth = 0.1 * f; g.beginPath(); for (let i = a; i <= b; i++) { const [x, z, y] = pontos[i], c = Math.cos(y), s = Math.sin(y); g.lineTo(X(z + s * ponta + c * l), Y(x + c * ponta - s * l)); } g.stroke(); }
  for (const q of P.cones) { g.fillStyle = q.caiu ? '#ff5a4d' : '#ff9a3c'; g.beginPath(); g.arc(X(q.z), Y(q.x), 0.24 * f, 0, 7); g.fill(); }
  // No referencial do carro: frente para o alto.
  g.save(); g.translate(X(v.z), Y(v.x)); g.rotate(v.yaw); const peca = (x, z, a, l, cor, gira = 0) => { g.save(); g.translate(z * f, -x * f); g.rotate(gira); g.fillStyle = cor; g.beginPath(); g.roundRect(-l * f / 2, -a * f / 2, l * f, a * f, Math.min(a, l) * 0.22 * f); g.fill(); g.restore(); };
  for (const s of [-1, 1]) { peca(v.T.a, s * 0.72, 0.62, 0.24, '#0e1013', v.d); peca(-v.T.b, s * 0.72, 0.62, 0.24, '#0e1013'); } peca((CORPO.frente - CORPO.tras) / 2, 0, CORPO.frente + CORPO.tras, CORPO.meia * 2, '#f3f5f4'); peca(0.36, 0, 0.4, 1.16, '#2c3a44'); peca(-1.5, 0, 0.26, 1.1, '#2c3a44'); peca(-0.55, 0, 0.3, 0.84, '#f2c21c'); g.restore();
}

// ---------- a dois ----------

// O que quem orienta manda, no balão por cima dele: os dois leem o mesmo.
const SINAIS = { vem: 'Pode vir!', para: 'PARA!', esquerda: '← Tudo à esquerda!', direita: 'Tudo à direita! →', agora: 'AGORA!' };
const conta = (f) => `${f.ok ? 'passou' : 'não passou'}: ${f.manobras} ${f.manobras === 1 ? 'manobra' : 'manobras'}, ${f.toques} ${f.toques === 1 ? 'toque' : 'toques'}`;

// ---------- a ficha da tela ----------

const casas = (n) => Array.from({ length: n }, () => '<i></i>').join('');
const VOLANTE = '<svg viewBox="-12 -12 24 24" data-j="volante" aria-hidden="true"><circle r="9.6"/><path d="M-9.6 0 H-2.6 M2.6 0 H9.6 M0 2.6 V9.6"/><circle r="2.8" class="meio"/><path class="alto" d="M-2.6 -9.3 A9.6 9.6 0 0 1 2.6 -9.3"/></svg>';

export function baliza(run, s, flow, d) {
  const ele = d ? d.gente[1 - d.eu] : null, antes = d ? d.gente[d.semente & 1] : null, quemE = (q) => (q === d.eu ? 'Você' : ele.nome), falas = FALAS[s.modo] || FALAS[0], voce = eu(run), sim = (p, a) => p.classList.toggle('foi', a);
  let fala = '', nova = '', dura = 0;
  const vale = (J) => J.revezo.melhor || J.prova;
  // O que muda conforme quem dirige; o balão sai do boneco de quem orienta.
  function dois(J, el, q) {
    const { sinal, sinalT } = J.revezo, b = q('balao'), T = SINAIS[sinal], p = T && J.balao(); el.querySelector('.jg').dataset.papel = J.fase === 'fim' ? '' : J.papel;
    b.classList.toggle('show', !!p); if (p) { const x = lim(p.x, innerWidth * 0.14, innerWidth * 0.86), teto = innerHeight * 0.2, y = Math.max(p.y, teto); b.classList.toggle('embaixo', p.y < teto); b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${(1 + 0.25 * Math.max(0, 1 - sinalT * 7)).toFixed(3)})`; poe(b.firstElementChild, T); }
    nomeia(q('nome'), p && J.papel === 'dirige' ? null : J.outro());
  }
  return {
    lugar: 'rua', hora: 'manha', semVolta: true, ok: 'Ligar o carro', pula: 'Resolver sem dirigir', onde: 'Autoescola Ponto Morto',
    comandos: d ? [['', 'Ao volante'], ['', 'Na calçada'], ['gas', 'Ir para a frente'], ['move', 'Vem, para, esquerda, direita'], ['brake', 'Ir de ré'], ['pass', 'Agora!'], ['steer', 'Virar o volante'], ['north', 'Mudar a vista'], ['start', 'Pausa']] : [['gas', 'Ir para a frente'], ['brake', 'Ir de ré'], ['steer', 'Virar o volante'], ['north', 'Ver de cima'], ['start', 'Pausa']],
    dica: d ? `${antes === ele ? ele.nome : 'Você'} dirige primeiro, vendo de perto. ${antes === ele ? 'Você' : ele.nome} fica na calçada, vê de cima, ouve o instrutor e manda os sinais. Depois trocam, e vale a melhor.` : 'As linhas no chão mostram por onde o carro vai passar. Se ficarem vermelhas, ele encosta.',
    cria: async (o) => new (await import('../../../../jogos/baliza/cena.js')).JogoBaliza(run.app.stage, { ...(d ? { seed: d.semente } : {}), gente: { volante: d ? d.gente.map((g) => ({ look: g.look, height: g.height || 1.78, number: g.numero, name: g.nome })) : voce, carona: elenco(run, 'instrutor', { gente: {} }, 'rua'), tras: binho() }, senhora: povo('Senhora da cadeira', { texto: 'senhora', cor: 0xc98fb0 }), ...o }),
    cartaz: () => `<p class="jogo-fatos"><b>Até ${REGRAS.manobras} manobras</b><b>${REGRAS.toques} toques reprovam</b><b>${REGRAS.tempo / 60} minutos</b><b>${d ? 'Uma tentativa cada' : `${REGRAS.tentativas} tentativas`}</b></p>${passos()}`,
    placar: () => `${d ? `${nome(d)}<div class="jg-balao" data-j="balao"><b></b></div>` : ''}<div class="jg-veu" data-j="veu"></div><div class="jg-regras"><div><small>Manobras</small><p data-j="manobras">${casas(REGRAS.manobras)}</p></div><div><small>Toques</small><p data-j="toques">${casas(REGRAS.toques)}</p></div></div>
      <div class="jg-tempo"><b class="num" data-j="tempo">${relogio(REGRAS.tempo)}</b><small data-j="vez">Primeira tentativa</small></div>
      <canvas class="jg-mapa jg-mapa-alto" data-j="mapa"></canvas><div class="jg-cambio">${VOLANTE}<b data-j="marcha">1ª</b></div><div class="jg-fala" data-j="fala"><b>${falas.quem}</b><span></span></div>`,
    marca(p, el, J, dt) {
      const P = J.prova, q = (n) => el.querySelector(`[data-j="${n}"]`), falta = Math.max(0, REGRAS.tempo - P.t), t = q('tempo');
      [...q('manobras').children].forEach((x, i) => sim(x, i < P.manobras)); [...q('toques').children].forEach((x, i) => sim(x, i < P.toques));
      poe(t, relogio(Math.ceil(falta))); t.classList.toggle('acaba', falta < 20); poe(q('vez'), d ? `${quemE(J.revezo.dirige)} ${J.papel === 'dirige' ? 'dirige' : 'dirige, você orienta'}` : P.tentativa > 1 ? 'Última tentativa' : 'Primeira tentativa'); if (d) dois(J, el, q); poe(q('marcha'), P.marcha > 0 ? '1ª' : 'Ré');
      q('volante').style.transform = `rotate(${(P.v.vol * 135).toFixed(1)}deg)`; q('veu').style.opacity = J.veu.toFixed(2); if (J.papel !== 'dirige') mapa(q('mapa'), P);
      // A fala muda quando a etapa assenta, para não piscar entre duas.
      const f = q('fala'), et = P.fase === 'prova' && J.papel !== 'dirige' ? P.etapa : ''; if (et !== nova) { nova = et; dura = 0; } else dura += dt;
      if (!et) { f.classList.remove('show'); fala = ''; } else if (et !== fala && (dura > 0.3 || !fala)) { fala = et; f.lastElementChild.textContent = falas[et]; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); }
    },
    comando(inp, J) { Object.assign(J.comando, { volante: inp.steer, gas: inp.gas, freio: inp.brake }); if (d) { Object.assign(J.comando, { sinalX: inp.moveX, sinalZ: inp.moveZ }); if (inp.passPressed) J.comando.agora = true; } if (inp.northPressed) J.vira(); },
    aviso(a, J) {
      if (a.tipo === 'largou') return { t: a.nome, d: 'foi embora: a prova agora é toda sua' };
      if (a.tipo === 'troca') return J.papel === 'dirige' ? { t: 'Você ao volante', d: J.D.so ? '' : `${ele.nome} orienta da calçada`, grande: true } : { t: 'Você orienta', d: `${ele.nome} só vê os seus sinais`, grande: true };
      if (d && a.tipo === 'errou') return { t: J.papel === 'dirige' ? 'Não deu' : `Não deu para ${ele.nome}`, d: MOTIVO[a.motivo], grande: true, ruim: true };
      if (d && a.tipo === 'passou' && !J.acabou) return { t: 'Está dentro!', d: J.D.so ? '' : 'agora troca', grande: true };
      if (a.tipo === 'toque' && a.n < REGRAS.toques) return { t: a.meio ? 'Meio-fio' : 'Encostou no cone', d: 'mais um toque reprova' };
      if (a.tipo === 'manobra' && a.n > 1 && a.n <= REGRAS.manobras) return { t: `Manobra ${a.n}`, d: a.n === REGRAS.manobras ? 'é a última' : `de ${REGRAS.manobras}` };
      if (a.tipo === 'errou') return { t: a.n < REGRAS.tentativas ? 'De novo' : 'Acabou', d: MOTIVO[a.motivo], grande: true, ruim: true };
      return null;
    },
    fim: (J) => (d ? (vale(J).ok ? 'Aprovados' : 'Reprovados') : J.prova.ok ? 'Aprovado' : 'Reprovado'),
    // A dois vale a melhor das duas tentativas. junto: { nome, sozinho, minha, dele }   cada uma { ok, toques, manobras }, ou null
    resultado(J) {
      const so = (f) => (f ? { ok: f.ok, toques: f.toques, manobras: f.manobras } : null), de = (q) => J.revezo.feitas.reduce((a, f) => (f.q === q && (!a || f.ok) ? f : a), null); if (!d) return so(J.prova);
      return { ...so(vale(J)), junto: { nome: ele.nome, sozinho: J.D.so, minha: so(de(d.eu)), dele: so(de(1 - d.eu)) } };
    },
    resumo(J, r) {
      if (d) { const f = vale(J); return `<h2>Exame prático</h2><div class="jogo-exame par"><dl>${J.revezo.feitas.map((x) => `<div><dt>${esc(quemE(x.q))}</dt><dd>${conta(x)}</dd></div>`).join('')}${f.ok ? `<div><dt>Distância do meio-fio</dt><dd class="num">${Math.round(f.folga * 100)} cm</dd></div>` : ''}<div><dt>Vale a melhor</dt><dd><b class="sum-carimbo${f.ok ? ' bom' : ''}">${f.ok ? 'APROVADOS' : 'REPROVADOS'}</b></dd></div></dl></div>
        <p class="jogo-dica">Observação do instrutor: “${f.ok ? NOTA.find(([m]) => f.folga <= m)[1] : MOTIVO[f.motivo]}”</p>`; }
      const P = J.prova, cm = Math.round(P.folga * 100), L = [['Manobras', `${r.manobras} de ${REGRAS.manobras}`], ['Toques', String(r.toques)], ['Tempo', relogio(P.t)], ...(r.ok ? [['Distância do meio-fio', `${cm} cm`], ['Fora do esquadro', `${P.torto.toFixed(1).replace('.', ',')}°`]] : [])];
      return `<h2>Exame prático</h2><div class="jogo-exame"><dl><div><dt>Candidato</dt><dd>${esc(voce.name)}</dd></div>${L.map(([a, b]) => `<div><dt>${a}</dt><dd class="num">${b}</dd></div>`).join('')}</dl><b class="sum-carimbo${r.ok ? ' bom' : ''}">${r.ok ? 'APROVADO' : 'REPROVADO'}</b></div>
        <p class="jogo-dica">Observação do instrutor: “${r.ok ? NOTA.find(([d]) => P.folga <= d)[1] : MOTIVO[P.motivo]}”</p>`;
    },
  };
}
