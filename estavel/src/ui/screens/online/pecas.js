// As peças da parede: cartaz de jogo e de lugar, pino de cada um, código, sinal da ligação e a mão
// do par ou ímpar. Só HTML e pintura; quem decide é sessao.js.
import { esc, nav } from '../../html.js';
import { hex, mixLab } from '../../theme.js';
import { onFont } from '../../type.js';
import { modoDe, lugarDe } from '../../../data/campos.js';
import { pintaModo } from './arte/modos.js';
import { pintaQuadra, horaDaArte } from './arte/lugares.js';
import { paletaDe } from '../../arte/traco.js';
import { TANTO } from './regras.js';
import { jeito, horaDe, RESUMO } from './textos.js';

// ---------- cartazes ----------

// Cada cartaz é pintado uma vez no tamanho em que aparece; redesenhar a tela só copia.
const prontos = new Map();
onFont(() => prontos.clear());
let onde = null, espera = 0; // a janela mudou de tamanho: os que estão à vista são pintados de novo
window.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => { if (onde) pintaCartazes(onde); }, 80); });
export function pintaCartazes(raiz) {
  onde = raiz;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  for (const el of raiz.querySelectorAll('canvas[data-on]')) {
    const W = Math.round(el.clientWidth * dpr), H = Math.round(el.clientHeight * dpr);
    if (!W || !H) continue;
    const chave = `${el.dataset.on}/${W}x${H}`, [tipo, id, hora] = el.dataset.on.split(':');
    let c = prontos.get(chave);
    if (!c) {
      c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      if (tipo === 'modo') pintaModo(g, W, H, id);
      else {
        // O céu do lugar é o degradê da hora, que aqui não está atrás do papel.
        const o = document.createElement('canvas'); o.width = W; o.height = H; pintaQuadra(o.getContext('2d'), W, H, { id, hora, bola: true });
        const d = g.createLinearGradient(0, 0, 0, H); paletaDe(horaDaArte(hora)).ceu.forEach((x, i) => d.addColorStop(i / 2, hex(x)));
        g.fillStyle = d; g.fillRect(0, 0, W, H); g.drawImage(o, 0, 0);
      }
      if (prontos.size > 60) prontos.delete(prontos.keys().next().value);
      prontos.set(chave, c);
    }
    el.width = W; el.height = H; el.getContext('2d').drawImage(c, 0, 0);
  }
}

// O que cada cartaz diz. tipo: 'modo' ou 'lugar'.
export function dizer(tipo, id, sorte = 'Tanto faz') {
  if (id === TANTO) return { nome: sorte, curto: sorte === 'Tanto faz' ? 'o outro decide' : 'o jogo escolhe', frase: sorte === 'Tanto faz' ? 'Vale o que o outro cravar. Se ninguém se importa, a sorte escolhe.' : 'Jogo, quadra e rival na sorte.', fatos: [] };
  if (tipo === 'modo') { const m = modoDe(id); return { nome: m.nome, curto: RESUMO[id], frase: m.frase, fatos: jeito(id) }; }
  const l = lugarDe(id); return { nome: l.nome, curto: horaDe(l.horas[0]), frase: l.frase, fatos: [l.beira] };
}
// itens: [{ id, off }]. quem: classes de quem está em cada um, postas pela sala.
export function parede(tipo, itens, { act = 'voto', primeiro, sorte, dentro = '', cls = '' } = {}) {
  return `<div class="on-parede ${cls}" data-group="parede" data-geo style="--n:${itens.length}">${itens.map(({ id, off = null }, i) => {
    const d = dizer(tipo, id, sorte), arte = id === TANTO ? 'modo:tanto' : tipo === 'modo' ? `modo:${id}` : `lugar:${id}:${lugarDe(id).horas[0]}`;
    return `<button type="button" class="on-cartaz" style="--torto:${[-0.7, 0.5, -0.3, 0.8, -0.6, 0.4][i % 6]}deg"${nav({ id: `c:${id}`, act, off, ok: act === 'voto' ? 'Cravar' : 'Escolher', first: id === primeiro, data: { v: id } })}>
      <canvas data-on="${arte}"></canvas><span class="on-cartaz-pe"><b class="caber" data-fit="2.5" data-fit-max="2.5">${esc(d.nome)}</b><small>${esc(off || d.curto)}</small></span><i class="on-marca" aria-hidden="true"></i></button>`;
  }).join('')}${dentro}</div>`;
}

// ---------- pinos ----------

// O do dono é redondo, o do outro é quadrado: quem não distingue as cores distingue a forma.
const CABECA = ['<circle cx="20" cy="17" r="14.5"/>', '<rect x="5.5" y="2.5" width="29" height="29" transform="rotate(4 20 17)"/>'];
export const cabeca = (i) => `<svg viewBox="0 0 40 60" class="on-cabeca" aria-hidden="true"><path d="M20 24 L20 57" stroke="var(--tinta)" stroke-width="5" stroke-linecap="round"/><g fill="var(--p${i})" stroke="var(--tinta)" stroke-width="4.5">${CABECA[i]}</g><path d="M11 13 q3 -7 10 -7" stroke="var(--papel)" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
export const pino = (i, nome, preso) => `<div class="on-pino on-p${i}${preso ? ' preso' : ''}" data-pino="${i}">${cabeca(i)}<b>${esc(nome)}</b></div>`;

// Os dois pinos na parede: cada um corre para o seu alvo (em fração da parede). O meu com o mouse
// anda junto com ele; pelo direcional e o do outro, deslizam até lá e se inclinam na corrida.
export class Pinos {
  constructor(eu) { this.eu = eu; this.p = [0, 1].map((i) => ({ x: 0.3 + i * 0.4, y: -0.1, tx: 0.3 + i * 0.4, ty: 0.1, v: 0, seco: false })); this.el = [null, null]; this.parede = null; }
  liga(raiz) { this.parede = raiz.querySelector('.on-parede'); this.el = [0, 1].map((i) => raiz.querySelector(`[data-pino="${i}"]`)); this.mede(); this.poe(); }
  // junta: distância entre os pinos em que uma etiqueta encostaria na outra (px).
  mede() {
    if (!this.parede) return;
    this.W = this.parede.clientWidth; this.H = this.parede.clientHeight; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    this.quadro = this.el[0] && this.el[1] ? this.el[0].parentNode : null; if (!this.quadro) return;
    this.quadro.classList.remove('perto'); this.junta = this.el.reduce((s, e) => s + e.querySelector('b').offsetWidth, 3 * this.rem);
  }
  alvo(i, x, y, seco = false) { const p = this.p[i]; p.tx = x; p.ty = y; p.seco = seco; }
  // Onde o pino fica quando está num cartaz: preso na borda de cima, cada um do seu lado.
  doCartaz(id, i) {
    const c = this.parede && this.parede.querySelector(`[data-nav="${CSS.escape(`c:${id}`)}"]`);
    return c ? { x: (c.offsetLeft + c.offsetWidth * (i ? 0.72 : 0.28)) / this.W, y: (c.offsetTop + c.offsetHeight * 0.075) / this.H } : null;
  }
  passo(dt) {
    let anda = !!this.parede && this.parede.clientWidth !== this.W; // (a janela mudou de tamanho)
    if (anda) this.mede();
    for (const [i, p] of this.p.entries()) {
      const k = p.seco ? 1 : 1 - Math.exp(-dt * (i === this.eu ? 26 : 15)), dx = (p.tx - p.x) * k, dy = (p.ty - p.y) * k;
      if (Math.abs(dx) + Math.abs(dy) > 1e-5 || Math.abs(p.v) > 0.01) anda = true;
      p.x += dx; p.y += dy; p.v += ((dt > 0 ? dx / dt : 0) * 9 - p.v) * Math.min(1, dt * 14);
    }
    if (anda) this.poe();
  }
  poe() {
    for (const [i, p] of this.p.entries()) if (this.el[i]) this.el[i].style.transform = `translate(${(p.x * this.W).toFixed(1)}px, ${(p.y * this.H).toFixed(1)}px) rotate(${Math.max(-16, Math.min(16, p.v)).toFixed(1)}deg)`;
    if (!this.quadro) return;
    // Perto um do outro, as etiquetas se encontram no meio e crescem para fora: nenhum nome fica tapado.
    const [a, b] = this.p, d = (b.x - a.x) * this.W, perto = d > 0 && d < this.junta && Math.abs(b.y - a.y) * this.H < 2.4 * this.rem;
    this.quadro.classList.toggle('perto', perto); if (perto) this.quadro.style.setProperty('--meio', `${(d / 2).toFixed(1)}px`);
  }
}

// Quem falta: um vulto pontilhado no lugar do boneco.
export const VULTO = '<svg viewBox="0 0 300 420" class="on-vulto" aria-hidden="true"><path d="M150 22 c44 0 66 32 63 72 c-2 34 -18 56 -34 66 l2 26 c40 14 86 24 96 66 l22 176 H1 L23 252 c10 -42 56 -52 96 -66 l2 -26 c-16 -10 -32 -32 -34 -66 c-3 -40 19 -72 63 -72 Z"/></svg>';

// ---------- ligação, código, setas ----------

export function medida(sala) {
  const e = sala.estado, ida = sala.elo ? Math.round(sala.elo.ping.ida) : 0;
  if (e !== 'aberta') return { barras: 0, texto: { esperando: 'Sala aberta', ligando: 'Ligando…', caiu: 'Sem ligação', fechada: 'Sala fechada' }[e] };
  return { barras: ida < 70 ? 3 : ida < 150 ? 2 : 1, texto: ida < 70 ? 'Ligação ótima' : ida < 150 ? 'Ligação boa' : 'Ligação lenta', ida };
}
export function sinal(sala) {
  const m = medida(sala);
  return `<span class="on-sinal" data-sinal><i class="on-barras on-barras-${m.barras}" aria-hidden="true"><i></i><i></i><i></i></i><span>${m.texto}${m.ida ? ` <span class="num">${m.ida} ms</span>` : ''}</span></span>`;
}
export function poeSinal(raiz, sala) { for (const el of raiz.querySelectorAll('[data-sinal]')) { const h = sinal(sala); if (el.outerHTML !== h && el.dataset.era !== h) { const n = document.createElement('div'); n.innerHTML = h; el.innerHTML = n.firstElementChild.innerHTML; el.dataset.era = h; } } }
// O código em casas de carteirinha: dá para ditar letra por letra.
export const codigo = (c, cls = '') => `<span class="on-codigo ${cls}" aria-label="Código ${esc([...c].join(' '))}">${[...c].map((l) => `<i>${esc(l)}</i>`).join('')}</span>`;

// ---------- par ou ímpar ----------

// Punho visto de costas, com `n` dedos levantados. pele: cor da pessoa; i: de quem é a manga. O
// contorno é a mesma forma por baixo, mais gorda.
export function mao(n, pele, i) {
  const alto = [16, 6, 14, 30], e = hex(mixLab(pele, 0x15181c, 0.34));
  const forma = (c, dobra) => {
    const polegar = n > 4 ? `<rect x="26" y="58" width="18" height="66" rx="9" fill="${c}" transform="rotate(-42 38 116)"/>` : `<rect x="24" y="98" width="46" height="16" rx="8" fill="${dobra}"/>`;
    const dedos = [0, 1, 2, 3].map((k) => { const y = n > k ? alto[k] : 66; return `<rect x="${30 + k * 17.5}" y="${y}" width="16.5" height="${100 - y}" rx="8.2" fill="${c}"/>`; }).join('');
    return `${n > 4 ? polegar : ''}<rect x="30" y="78" width="69" height="58" rx="16" fill="${c}"/>${dedos}<rect x="40" y="126" width="48" height="50" fill="${c}"/>${n > 4 ? '' : polegar}`;
  };
  const vinco = [0, 1, 2].map((k) => `<path d="M${47 + k * 17.5} 78 v22" stroke="${e}" stroke-width="2.4"/>`).join(''), unha = [0, 1, 2, 3].map((k) => (n > k ? `<rect x="${34 + k * 17.5}" y="${alto[k] + 4}" width="8.5" height="8" rx="4" fill="${hex(mixLab(pele, 0xffffff, 0.35))}"/>` : '')).join('');
  return `<svg class="on-mao" viewBox="-16 0 142 190" aria-hidden="true"><g stroke="var(--tinta)" stroke-width="9" stroke-linejoin="round">${forma('var(--tinta)', 'var(--tinta)')}</g>${forma(hex(pele), hex(mixLab(pele, 0x15181c, 0.12)))}${vinco}${unha}
    <path d="M28 150 h72 v44 h-72 Z" fill="var(--papel)" stroke="var(--tinta)" stroke-width="4.5"/><path d="M28 162 h72" stroke="var(--p${i})" stroke-width="8"/></svg>`;
}
