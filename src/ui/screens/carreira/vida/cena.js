// Cena da história: o lugar desenhado no fundo, quem conversa na frente e a fala embaixo.
// A câmera abre em quem está em cena e corta para quem fala. No meio há uma pergunta, e a
// resposta muda a carreira. O roteiro vem pronto do motor (src/career/cenas.js).
//
// Fases (p.fase): capa (abre um capítulo) → falas → pergunta → depois. Pular leva à
// pergunta com o resumo do que passou; depois dela, encerra. Em carreira com "só o resumo",
// a cena já começa na pergunta.
import { esc, nav, nameLines } from '../../../kit.js';
import { hex, contrast, INK, PAPER } from '../../../theme.js';
import { temaDaHora } from '../../../palco.js';
import { beats, custas, efeito, narrow } from '../pecas.js';
import { COR, elenco, eu, euNo, foto } from './elenco.js';
import { aviso } from './comum.js';
import { comoEle } from '../dupla/pecas.js';

const LETRAS = 54; // por segundo
const TOM = { mae: 208, duda: 335, nonato: 104, marlene: 188, binho: 168, agente: 122, capitao: 114, joia: 150, coach: 108, olheiro: 127, eu: 140, medica: 214, instrutor: 118, colega: 132, garoto: 246 };
// Onde cada um fica no plano de todos: [x, z, giro], pela ordem da cena.
const MARCAS = { 1: [[0, 0, 0.3]], 2: [[-0.46, 0, 0.5], [0.46, 0, -0.5]], 3: [[-0.74, 0.05, 0.6], [0.02, -0.3, 0], [0.78, 0.05, -0.6]] };
const A_SOS = new Set(['casa', 'quarto', 'sala', 'estudio', 'escritorio']); // conversa de um só
const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');

export function registerCena(flow, app, run) {
  const { K } = run;

  // ---------- andamento ----------

  // Entra na próxima linha; os enquadramentos no caminho mudam quem está em cena. Devolve
  // false no fim do roteiro. p.pos: a quantas falas do enquadramento estamos.
  function anda(p) {
    while (++p.i < p.linhas.length) {
      const q = p.linhas[p.i];
      if (q.lugar) { p.quadro = q; p.pos = -1; continue; }
      p.pos++; p.fala = q; p.n = calmo.matches ? q.t.length : 0; p.saldo = 0; p.pausa = 0; p.voz = q.t.length / 15 + 0.3; p.soou = 0;
      return true;
    }
    return false;
  }
  const lugar = (q) => `${q.lugar} ${q.hora} ${q.gente}`;
  // Lugar novo entra com a tinta passando; no mesmo lugar, só corta a câmera.
  function mostra(p, antes) { if (antes && antes !== lugar(p.quadro)) flow.replace('car-cena', p); else flow.refresh(); }

  function comeca(p, inteira) {
    const { s } = p;
    p.linhas = s.falas; p.i = -1; p.pos = -1; p.quadro = s.falas[0]; p.fala = null; p.t = 0;
    p.fase = !inteira && s.breve ? 'pergunta' : s.capitulo && !p.capa ? 'capa' : 'falas';
    if (p.fase === 'falas') anda(p); else if (p.fase === 'pergunta') resume(p);
  }
  // O que se perdeu ao pular, no lugar em que a pergunta acontece.
  function resume(p) { p.fase = 'pergunta'; p.quadro = p.s.falas.filter((q) => q.lugar).pop(); p.fala = { t: p.s.resumo }; p.n = p.s.resumo.length; p.voz = 0; }

  function segue(p) {
    if (p.n < (p.fala ? p.fala.t.length : 0) && p.fase !== 'capa') { p.n = p.fala.t.length; flow.refresh(); return; }
    const antes = p.fase === 'capa' ? 'capa' : lugar(p.quadro);
    if (p.fase === 'capa') { p.capa = true; p.fase = 'falas'; }
    if (anda(p)) mostra(p, antes);
    else if (p.fase === 'falas') { p.fase = 'pergunta'; flow.refresh(); } else run.step();
  }
  function pula(p) {
    if (p.fase === 'depois') { conta(p); run.step(); return; }
    const antes = p.fase === 'capa' ? 'capa' : lugar(p.quadro);
    resume(p); mostra(p, antes);
  }
  // Pulou antes de ler o que mudou: um aviso só diz tudo.
  function conta(p) { if (p.mudou.length && !(p.relogio.t > 2)) flow.toast(aviso(p.mudou), { title: p.s.titulo, seconds: 4.5 }); }

  function responde(el, p) {
    const out = K.playScene(run.c, Number(el.dataset.i));
    if (!out.ok) { flow.toast(out.message, { type: 'erro' }); return; }
    const antes = lugar(p.quadro);
    p.mudou = out.changes; p.relogio = { t: 0 }; run.save();
    if (p.s.breve) { conta(p); run.step(); return; }
    p.fase = 'depois'; p.linhas = [...out.falas, ...p.s.depois]; p.i = -1;
    if (anda(p)) mostra(p, antes); else run.step();
  }

  // ---------- desenho ----------

  const etiqueta = (x) => { const c = COR[x.quem]; return `<p class="cena-nome" style="--quem:${hex(c)};--quem-letra:${hex(contrast(PAPER, c) > contrast(INK, c) ? PAPER : INK)}">${esc(x.nome)}${x.de ? ` <small>${esc(x.de)}</small>` : ''}</p>`; };
  // Só quem não está em cena mostra a foto: é voz de telefone, de rádio ou do outro quarto.
  const rosto = (p) => (p.fala.quem && !p.quadro.gente.includes(p.fala.quem) ? foto(p.fala.quem) : '');
  function fala(p) {
    const x = p.fala, falta = x.t.length - p.n;
    return `<div class="cena-fala papel${x.quem ? '' : ' narra'}${falta ? '' : ' dita'}"><i class="cena-progresso" style="--k:${(p.fase === 'falas' ? (p.i + 1) / p.linhas.length : 1).toFixed(3)}"></i>${x.quem ? etiqueta(x) : ''}${rosto(p)}<p class="cena-texto"><span>${esc(x.t.slice(0, p.n))}</span><i>${esc(x.t.slice(p.n))}</i></p>${p.fase === 'pergunta' ? '' : '<i class="cena-mais"></i>'}</div>`;
  }
  const opcao = (o, i) => `<button type="button" class="cena-opcao papel"${nav({ id: `o${o.index}`, act: 'responde', ok: 'Escolher', first: !i, off: o.can ? null : o.why, data: { i: o.index } })}><b>${esc(o.label)}</b><span class="efeitos">${custas(o.hints)}</span></button>`;
  const toque = `<button type="button" class="cena-toque" aria-label="Continuar"${nav({ id: 'avanca', act: 'avanca', ok: 'Continuar', first: true })}></button>`;

  function html(p) {
    const { s } = p;
    if (p.fase === 'capa') return `<section class="tela tela-cena cena-capa">${toque}<p class="cena-rotulo">${esc(s.capitulo.rotulo)}</p><p class="cena-linha papel">${esc(s.capitulo.linha)}</p></section>`;
    const pergunta = p.fase === 'pergunta';
    return `<section class="tela tela-cena cena-${p.fase}">${pergunta ? '' : toque}
      <p class="tira papel cena-titulo"><b>${esc(s.titulo)}</b>${esc(s.fio ? `${s.fio.nome}, ${s.fio.titulo.toLowerCase()}` : s.sub)}</p>
      ${p.fase === 'depois' ? `<ul class="cena-mudou">${p.mudou.map(efeito).join('')}</ul>` : ''}
      ${pergunta ? `<div class="cena-opcoes" data-group="opcoes" data-wrap>${s.opcoes.map(opcao).join('')}</div>` : ''}${fala(p)}</section>`;
  }

  // ---------- palco ----------

  // Em dupla, o parceiro que está vendo a mesma cena aparece nela, por último na fila.
  const comigo = ({ s, quadro: q }) => { const D = run.dupla, dele = D && D.junto && D.P.dele.queue[0]; return !!dele && dele.type === 'scene' && dele.id === s.id && q.gente.includes('eu') && q.gente.length < 3 && !A_SOS.has(q.lugar); };
  const olhos = (m) => (m.height ? m.height * 0.925 : 1.6);
  // Na pergunta ele se vira para as respostas.
  const ESCOLHE = { yaw: 0.42, olha: { x: 1.9, y: 1.52, z: 2.2 } };
  function gente(p) {
    const { quadro, s } = p, lista = quadro.gente.map((quem) => elenco(run, quem, s, quadro.lugar));
    if (comigo(p)) lista.push(euNo(comoEle(run), quadro.lugar));
    const marcas = MARCAS[lista.length];
    return lista.map((m, i) => {
      const [x, z, yaw] = marcas[i], outro = lista.length === 1 ? null : lista.length === 2 ? 1 - i : i === 1 ? 0 : 1;
      // Conversam olhando um para o outro, meio virados para nós, como no teatro.
      return { ...m, x, z, yaw, ...(p.fase === 'pergunta' && quadro.gente[i] === 'eu' ? ESCOLHE : outro === null ? {} : { olha: { x: marcas[outro][0], y: olhos(lista[outro]), z: 1.15 } }) };
    });
  }
  // Plano de todos para abrir, narrar e ouvir voz de fora; fechado em quem fala no resto.
  function plano(p) {
    const n = p.quadro.gente.length + (comigo(p) ? 1 : 0), eu_ = p.quadro.gente.indexOf('eu'), alvo = p.fala.quem ? p.quadro.gente.indexOf(p.fala.quem) : -1;
    if (p.fase === 'pergunta') return { view: 'fala', alvo: eu_, side: narrow() ? -0.27 : -0.2, up: 0.02 };
    if (alvo < 0 || (!p.pos && p.fase === 'falas')) return { view: 'dois', alvo: 0, side: 0, up: 0.02 };
    return { view: 'fala', alvo, side: Math.sign(MARCAS[n][alvo][0]) * 0.1, up: 0.02 }; // sobra tela para onde ele olha
  }
  function cena(p) {
    const { s, quadro: q } = p;
    if (p.fase === 'capa') return { print: { kind: 'letras', lines: nameLines(s.capitulo.titulo), box: [0.042, 0.2, narrow() ? 0.66 : 0.62, 0.7] }, models: [eu(run, { pose: 'espera' })], view: 'costas', side: 0.26, up: -0.03, zoom: 0.86, avanca: 0.01 };
    const c = plano(p), perto = c.view === 'fala';
    return {
      print: { kind: 'lugar', id: q.lugar, hora: q.hora, paisagem: s.paisagem, semente: 7, ...(run.team ? { cor: run.team.kit.shirt } : {}), ...q.p },
      quadro: { zoom: perto ? 1.5 : 1.06, x: perto ? c.side * -0.4 : 0, y: perto ? 0.04 : 0 }, models: gente(p), cut: true, avanca: 0.011, ...c,
    };
  }

  // ---------- a cada quadro ----------

  // O texto corre como quem fala: respira na vírgula, para no ponto.
  function digita(p, dt) {
    const x = p.fala; p.voz -= dt;
    if (p.n >= x.t.length) return;
    p.pausa -= dt; if (p.pausa > 0) return;
    p.saldo += dt * LETRAS;
    while (p.saldo >= 1 && p.n < x.t.length) {
      p.saldo--; const c = x.t[p.n++];
      if (x.t[p.n] === ' ' && '.!?:'.includes(c)) { p.pausa = 0.24; break; } if (c === ',') { p.pausa = 0.09; break; }
    }
    if (x.quem && p.n - p.soou >= 4) { p.soou = p.n; flow.play('voz', TOM[x.quem]); }
    const el = flow.box.querySelector('.cena-texto');
    if (el) { el.firstChild.textContent = x.t.slice(0, p.n); el.lastChild.textContent = x.t.slice(p.n); if (p.n >= x.t.length) el.parentNode.classList.add('dita'); }
  }

  run.stop('scene', 'car-cena', {
    enter: (p) => { if (!p.fase) comeca(p); },
    render: html,
    act: { avanca: (el, p) => segue(p), responde },
    sons: { avanca: 'page' },
    mount: (p, el) => { if (p.relogio) beats(p.relogio, 0, el); },
    tick: (dt, p) => {
      if (flow.modals.length || (flow.wipe && !flow.wipe.done)) return;
      if (p.fase === 'capa') { p.t += dt; if (p.t > 3.4) segue(p); return; }
      digita(p, dt);
      if (p.relogio) beats(p.relogio, dt, flow.box);
      if (flow.palco) flow.palco.showcase.fala(p.voz > 0 && p.fala.quem ? p.quadro.gente.indexOf(p.fala.quem) : -1);
    },
    // Na pergunta não há o que pular: voltar salva e sai.
    back: (p) => { if (p.fase === 'pergunta') run.leave(); else pula(p); },
    backLabel: (p) => (p.fase === 'pergunta' ? 'Salvar e sair' : 'Pular'),
    start: (p) => { if (p.fase === 'pergunta') flow.panel.activate(); else pula(p); },
    extra: (p) => {
      if (p.fase === 'pergunta') return p.s.breve ? { west: { label: 'Ver a cena', run: () => { p.s = { ...p.s, breve: false }; comeca(p, true); flow.replace('car-cena', p); } } } : {};
      if (p.fase === 'depois') return {};
      return { west: { label: 'Só o resumo', run: () => { K.setOptions(run.c, { scenes: 'resumo' }); flow.toast(`As próximas cenas vêm em resumo. ${run.c.me.rua ? 'Para assistir a uma inteira: Ver a cena.' : 'Para voltar atrás: celular, História.'}`, { seconds: 5 }); pula(p); } } };
    },
    hints: (p, el, base) => base.filter((h) => h.btn !== 'turn'),
    turn: () => {},
    theme: (p) => temaDaHora(p.quadro.hora),
    scene: cena,
  }, 'player');
}
