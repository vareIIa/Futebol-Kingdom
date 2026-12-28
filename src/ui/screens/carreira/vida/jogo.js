// Os programas da cidade que se jogam: cartaz, jogo, pausa e resultado. O que é de cada um (o
// mundo 3D, o placar, os comandos) está na ficha dele; o que vale na carreira, em career/jogos.js.
//
// Ficha (jogo-kart.js, ...), criada com (run, s = K.now(c), flow):
//   onde, lugar, hora      o nome do lugar, o desenho dele (enquanto o 3D é montado) e a luz
//   ok, pula, denovo, encerra    os botões; sem denovo, o resultado sai direto · semVolta: não dá para recomeçar na pausa
//   comandos, dica         [[botão de controls.js, o que faz]] (sem botão, é um título) e a frase de quem nunca jogou.
//                          É o único lugar em que se vê um botão: durante o jogo, nem na pausa, nenhum aparece.
//   cria({ sound, vibra }) → Promise do mundo (o 3D só é baixado aqui): prepara, comeca, recomeca, pausa, update, render, dispose,
//                          fase ('vitrine' → jogo → 'fim'), avisos e desloca
//   cartaz() · placar()    HTML do papel e o do placar por cima do jogo
//   marca(p, el, J, dt)    põe o placar em dia, a cada quadro
//   comando(inp, J)        a entrada de cada quadro vira comando
//   aviso(a, J, el)        → { t, d, bom, ruim, grande } de um aviso do mundo, ou null
//   fim(J)                 a frase curta de quando acaba; logo depois vem o papel
//   A dois: com p.dupla = { elo, eu, gente: [{ nome, cor, look, height, numero }, …], semente } o jogo é dos dois
//   (docs/multiplayer.md, seção 8). Quem abre a tela a entrega nos parâmetros, ou deixa em run.jogoADois = (s) => dupla
//   ou null. A ficha a recebe como quarto argumento, o mundo a repassa a jogos/dupla.js (J.D) e o placar ganha `junto`.
//   resultado(J) → placar de K.playGame (e a chance de guardar a melhor marca antes de recomeçar) · resumo(J, placar) → HTML
import { button, esc, glyph } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { beats, custas, efeito } from '../pecas.js';
import { altinha } from './jogo-altinha.js';
import { baliza } from './jogo-baliza.js';
import { comQuem, jaVem, janela } from './jogo-dupla.js';
import { corrida, recorde } from './jogo-kart.js';

const FICHAS = { kart: corrida, recorde, baliza, altinha }, RESPIRO = 1.2; // s entre acabar e o papel chegar

export function registerJogo(flow, app, run) {
  const { K } = run, j = (n) => flow.box.querySelector(`[data-j="${n}"]`);

  // ---------- andamento ----------

  // Um passo depois do cartaz, para ele aparecer sem esperar o 3D.
  async function monta(p) {
    p.montando = true; let J = null;
    try {
      J = await p.G.cria({ sound: app.sound, vibra: (...a) => app.input.rumble(...a), dupla: p.dupla });
      if (!(await J.prepara()) || p.saiu) { J.dispose(); return; }
    } catch (e) {
      console.error(e); if (J) J.dispose(); p.falhou = true; if (p.saiu) return;
      flow.toast('Hoje não abriu. Dá para resolver sem jogar.', { type: 'erro' }); flow.refresh(); return;
    }
    p.J = J; p.pronto = true; flow.dress(); enquadra(p);
    if (p.quer && p.fase === 'cartaz') comeca(p);
  }
  // O papel cobre um lado: o assunto vai para o meio do que sobra.
  function enquadra(p) { const f = flow.box.querySelector('.jogo-folha'); if (p.J && f) p.J.desloca = f.getBoundingClientRect().right / innerWidth / 2; }

  function comeca(p) { p.quer = true; if (!p.pronto) { flow.refresh(); return; } p.fase = 'jogo'; p.fim = 0; p.mapa = null; flow.refresh(); p.J.comeca(); }
  function denovo(p) { if (p.J.D && !p.outra) { p.J.D.denovo(); flow.refresh(); return; } p.outra = false; p.G.resultado(p.J); p.fase = 'jogo'; p.fim = 0; p.mapa = null; if (!p.J.D) p.J.recomeca(); flow.refresh(); }
  // A partida acabou: ou o resultado já vale, ou ele escolhe se tenta de novo.
  function acaba(p, extra) {
    p.placar = { ...p.G.resultado(p.J), ...extra }; p.fase = 'fim'; p.mapa = null;
    if (p.G.denovo && !extra) flow.refresh(); else fecha(p, p.placar);
  }
  // Como o outro foi (placar.junto) é só para esta tela: na carreira de cada um entra o que é dele.
  function fecha(p, placar) {
    if (p.dupla) sai(p);
    const { junto, ...meu } = placar || {}, out = placar ? K.playGame(run.c, meu) : K.playGame(run.c);
    if (!out.ok) { flow.toast(out.message, { type: 'erro' }); run.step(); return; }
    p.out = out; p.b = { t: 0 }; run.save(); p.fase = 'fim'; flow.refresh();
  }

  // ---------- a dois ----------

  // Avisa que fui: o outro segue com a máquina no meu lugar.
  function sai(p) { if (p.J && p.J.D) p.J.D.sai(); else p.dupla.elo.manda({ j: 'jogo', n: p.dupla.semente, de: '', a: 'sai' }); }
  // A janela abre quando o jogo dos dois para e fecha quando ele volta.
  async function pausaDois(p) {
    p.parado = true; flow.play('ok'); p.janela = janela(flow, p.J.D, esc(p.s.titulo)); const r = await flow.modal(p.janela); p.janela = null; p.parado = false;
    if (r === 'larga' && !p.saiu) acaba(p, { desistiu: true });
  }
  function acompanha(p) {
    const { D } = p.J;
    if (p.fase === 'cartaz') { const el = j('dois'), t = jaVem(D); if (el && el.textContent !== t) el.textContent = t; if (D.corre && !p.quer) comeca(p); }
    if (p.fase === 'jogo' && D.parou && !p.janela && p.J.fase !== 'fim') pausaDois(p);
    if (p.janela && flow.modals.length) {
      if (D.P && !D.parou) { flow.done('segue'); return; }
      const e = D.espera, k = [D.quero, D.eleQuer, D.so, e.falta, e.caiu, e.fora, e.voltando, D.parou && D.parou.onde].join(); if (k !== p.janelaEra) { p.janelaEra = k; flow.drawModal(); }
    }
    if (p.fase === 'fim' && !p.out) {
      if (p.J.fase !== 'fim') { p.outra = true; denovo(p); return; } // os dois quiseram outra
      const k = [D.quero, D.eleQuer, D.foiEle].join(); if (k !== p.fimEra) { p.fimEra = k; flow.refresh(); }
    }
  }

  async function pausa(p) {
    if (p.fase !== 'jogo' || p.parado || p.J.fase === 'fim') return;
    if (p.J.D) { if (p.J.D.P) p.J.D.pedePausa(); else pausaDois(p); return; }
    p.parado = true; p.J.pausa(true); flow.play('ok');
    const r = await flow.modal({
      render: () => `<div class="dialogo"><h2>Pausa</h2><p>${esc(p.s.titulo)}</p><div class="dialogo-botoes" data-group="pausa">${button({ id: 'segue', act: 'vai', label: 'Continuar', strong: true, first: true, data: { r: 'segue' } })}${p.G.semVolta ? '' : button({ id: 'denovo', act: 'vai', label: 'Recomeçar', data: { r: 'denovo' } })}${button({ id: 'larga', act: 'vai', label: 'Desistir', data: { r: 'larga' } })}</div></div>`,
      act: { vai: (el) => flow.done(el.dataset.r) }, back: () => flow.done('segue'), start: () => flow.done('segue'),
    });
    p.parado = false; if (p.saiu) return;
    if (r === 'larga') { acaba(p, { desistiu: true }); return; }
    p.J.pausa(false); if (r === 'denovo') denovo(p);
  }

  // ---------- desenho ----------

  const comandos = (p) => `<ul class="jogo-comandos">${p.G.comandos.map(([b, t]) => (b ? `<li>${glyph(b, flow.family)}<span>${esc(t)}</span></li>` : `<li><b>${esc(t)}</b></li>`)).join('')}</ul>`;
  const cartaz = (p) => `<section class="tela tela-jogo"><article class="folha papel jogo-folha"><header><h2>${esc(p.s.titulo)}</h2></header><p class="aparte">${esc(p.G.onde)}. ${esc(p.s.sub)}</p>
    ${p.dupla ? comQuem(p.dupla) : ''}${p.G.cartaz()}${comandos(p)}<p class="jogo-dica">${esc(p.G.dica)}</p>${p.s.hints.length ? `<p class="efeitos">${custas(p.s.hints)}</p>` : ''}
    <div class="jogo-pe" data-group="pe">${p.falhou ? '' : button({ id: 'ok', act: 'comeca', label: p.quer ? 'Já vai...' : p.G.ok, strong: true, first: true, ok: p.G.ok })}${button({ id: 'pula', act: 'pula', label: p.G.pula, ok: 'Resolver' })}</div></article></section>`;
  const placar = (p) => `<section class="jg">${p.G.placar()}<div class="jg-aviso" data-j="aviso"><b></b><span></span></div></section>`;
  const outraVez = (p) => {
    const D = p.J.D, o = { id: 'denovo', act: 'denovo', label: p.G.denovo, strong: true, first: true, ok: p.G.denovo }; if (!D) return button(o);
    return D.foiEle ? '' : button({ ...o, ...(D.quero ? { label: `Esperando ${D.nome}` } : { sub: D.eleQuer ? `${D.nome} já quer` : 'Quando os dois quiserem' }) });
  };
  const fim = (p) => `<section class="tela tela-jogo"><article class="folha papel jogo-folha jogo-fim">${p.J && p.placar && !p.placar.desistiu ? p.G.resumo(p.J, p.placar) : `<h2>${esc(p.s.titulo)}</h2>`}
    ${p.out ? `<p class="jogo-texto">${esc(p.out.text)}</p><ul class="jogo-efeitos">${p.out.changes.map(efeito).join('')}</ul>` : ''}
    <div class="jogo-pe" data-group="pe">${p.out ? button({ id: 'segue', act: 'segue', label: 'Continuar', strong: true, first: true, ok: 'Continuar' }) : outraVez(p) + button({ id: 'fecha', act: 'fecha', label: p.G.encerra, first: !!p.J.D && p.J.D.foiEle, ok: p.G.encerra })}</div></article></section>`;

  // Um aviso de cada vez; o que fica (o grande, o do fim) não sai para dar lugar a um miúdo.
  function mostra(p, x, dura, fica = x.grande) {
    const el = j('aviso'); el.children[0].textContent = x.t; el.children[1].textContent = x.d || ''; el.className = `jg-aviso show${x.bom ? ' bom' : ''}${x.ruim ? ' ruim' : ''}${x.grande ? ' grande' : ''}`; p.avisoFica = !!fica; p.avisoT = dura;
  }
  function avisa(p, dt) {
    const J = p.J, el = j('aviso'); if (!el) return; p.avisoT = Math.max(0, (p.avisoT || 0) - dt);
    for (const a of J.avisos.splice(0)) {
      if (a.tipo === 'luz' || a.tipo === 'verde') { const L = j('luzes'); if (L) { [...L.children].forEach((x, i) => x.classList.toggle('acesa', a.tipo === 'verde' || i < a.k)); L.classList.toggle('verde', a.tipo === 'verde'); L.classList.add('show'); p.luzT = a.tipo === 'verde' ? 0.9 : 0; } continue; }
      const x = p.G.aviso(a, J, flow.box); if (x && !(p.avisoFica && p.avisoT > 0)) mostra(p, x, x.grande ? 4 : 1.9);
    }
    if (!p.avisoT) el.classList.remove('show');
    if (p.luzT && (p.luzT -= dt) <= 0) { p.luzT = 0; j('luzes').classList.remove('show'); }
  }

  run.stop('jogo', 'car-programa', {
    enter: (p) => {
      p.dupla = p.dupla || (run.jogoADois && run.jogoADois(p.s)) || null;
      Object.assign(p, { G: FICHAS[p.s.jogo](run, p.s, flow, p.dupla), J: null, janela: null, outra: false, fase: 'cartaz', t: 0, montando: false, pronto: false, falhou: false, quer: false, saiu: false, parado: false, placar: null, out: null });
      p.some = () => { if (document.hidden) pausa(p); }; document.addEventListener('visibilitychange', p.some);
    },
    // O mundo que está na tela é descartado pelo fluxo, coberto pela tinta.
    leave: (p) => { p.saiu = true; document.removeEventListener('visibilitychange', p.some); if (p.J && flow.vista !== p.J) p.J.dispose(); },
    render: (p) => ({ cartaz, jogo: placar, fim })[p.fase](p),
    act: {
      comeca: (el, p) => { if (!p.quer) comeca(p); }, pula: (el, p) => fecha(p), denovo: (el, p) => denovo(p),
      fecha: (el, p) => fecha(p, p.placar), segue: () => run.step(),
    },
    sons: { comeca: 'start', denovo: 'start' },
    mount: (p, el) => { enquadra(p); if (p.out) beats(p.b, 0, el); },
    joga: (inp, p) => {
      if (p.fase !== 'jogo') return false;
      if (p.J.fase === 'fim') { if (p.fim > 0.4 && (inp.okPressed || inp.startPressed)) p.fim = 99; return true; }
      if (inp.pausePressed || inp.startPressed) { pausa(p); return true; }
      p.G.comando(inp, p.J); return true;
    },
    tick: (dt, p) => {
      p.t += dt; if (!p.montando && !p.out && p.t > 0.4 && !flow.wipe) monta(p);
      if (p.J && p.J.D && !p.out) acompanha(p);
      if (p.fase === 'jogo' && !p.parado) {
        p.G.marca(p, flow.box, p.J, dt); avisa(p, dt);
        if (p.J.fase === 'fim') { if (!p.fim) mostra(p, { t: p.G.fim(p.J) }, RESPIRO, true); if ((p.fim += dt) > RESPIRO) acaba(p); }
      }
      if (p.out && p.b.t < 3) beats(p.b, dt, flow.box);
    },
    back: false,
    hints: (p, el, list) => (p.fase === 'jogo' ? [] : list),
    theme: (p) => (p.pronto ? run.team : temaDaHora(p.G.hora)),
    music: (p) => (p.fase === 'cartaz' ? 'leitura' : 'fora'),
    vista: (p) => (p.pronto ? p.J : null),
    scene: (p) => ({ print: { kind: 'lugar', id: p.G.lugar, hora: p.G.hora, paisagem: K.cityView(run.c).paisagem, cor: run.team ? run.team.kit.shirt : 0x17a05a } }),
  }, 'player');
}
