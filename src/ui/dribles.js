// Como se pede cada drible, desenhado para o controle em uso: a lista da tela de controles e a de
// docs/dribles.md. Sai da mesma tabela que o jogo lê (sim/comandos.js): drible novo nela aparece aqui sozinho.
import { BOTOES, PADROES } from '../sim/comandos.js';
import { SKILLS } from '../sim/skills.js';
import { LABELS, glyph } from './controls.js';

const MODS = { LT: ['close'], RB: ['finesse'], LB: ['chip'], LBRB: ['chip', 'finesse'] };
// O mesmo desenho dá dois dribles, conforme o pé: aqui, o de quem é destro (comandos.js, sai).
const PAR = { elastico: ['elastico', -1], elastico_invertido: ['elastico', 1], abracadabra: ['abracadabra', 1], elastico_triplo: ['abracadabra', -1], elastico_ar: ['elastico_ar', -1], elastico_ar_invertido: ['elastico_ar', 1] };

// Os jeitos de pedir um drible: { mods, traco, mais } (o desenho do analógico direito, como em comandos.js) ou
// { como } (só botões). Para o outro lado é o espelho, que não entra na lista.
export function pedidosDe(id) {
  const [de, sg] = PAR[id] || [id, 1], r = [];
  for (const P of PADROES) {
    if (P.id !== de || (P.sg && P.sg !== sg) || r.some((q) => q.mod === P.mod)) continue; // (dois desenhos com os mesmos botões: basta o primeiro)
    r.push({ mod: P.mod, mods: MODS[P.mod] || [], traco: P.txt, mais: P.mais, onde: P.mod === 'AR' ? 'ar' : '' });
  }
  for (const B of BOTOES) if (B.id === id) r.push({ como: B.como, onde: B.onde || '' });
  return r;
}

// ---------- o desenho do analógico ----------
const GRAU = { f: -90, r: 0, b: 90, l: 180, e: 45, q: 135 };
const SETA = { f: '↑', r: '→', b: '↓', l: '←', e: '↘', q: '↙' }, CANTO = { fr: '↗', rf: '↗', rb: '↘', br: '↘', bl: '↙', lb: '↙', lf: '↖', fl: '↖' };
const partes = (g) => ({ P: g.toLowerCase().split('>'), seg: g !== g.toLowerCase() && g !== 'O', volta: g === 'O' });

// Um golpe em setas: "↓↘→" é girar de trás para a direita.
function setas(g) {
  const { P, seg, volta } = partes(g);
  if (volta) return 'uma volta inteira';
  return P.map((c, i) => (i ? CANTO[P[i - 1] + c] : '') + SETA[c]).join('') + (seg ? ' segurado' : '');
}

const rad = Math.PI / 180, em = (a, r) => [12 + r * Math.cos(a * rad), 12 + r * Math.sin(a * rad)], t = (v) => v.map((x) => +x.toFixed(1)).join(' ');
const flecha = ([x, y], rumo) => { const lado = (d) => [x - 4.6 * Math.cos((rumo + d) * rad), y - 4.6 * Math.sin((rumo + d) * rad)]; return `M${t(lado(34))}L${t([x, y])}L${t(lado(-34))}`; };

// Um golpe em figura, com o jogador virado para cima: risco do centro à borda (com a bolinha na ponta, segurado)
// ou o arco do giro. Se o giro volta por onde veio, a volta passa por dentro.
function figura(g) {
  const { P, seg, volta } = partes(g);
  let d, extra = '';
  if (volta) d = `M${t(em(-70, 8))}A8 8 0 1 1 ${t(em(-110, 8))}` + flecha(em(-110, 8), -8);
  else if (P.length === 1) {
    const a = GRAU[P[0]];
    d = `M12 12L${t(em(a, 9))}` + (seg ? '' : flecha(em(a, 9.6), a));
    if (seg) extra = `<circle class="cheio" cx="${em(a, 8)[0].toFixed(1)}" cy="${em(a, 8)[1].toFixed(1)}" r="3.6"/>`;
  } else {
    let a = GRAU[P[0]], r = 8.5, s0 = 0; d = `M${t(em(a, r))}`;
    for (let i = 1; i < P.length; i++) {
      const giro = ((GRAU[P[i]] - GRAU[P[i - 1]] + 540) % 360) - 180, s = Math.sign(giro);
      if (s0 && s !== s0) { r -= 4; d += `L${t(em(a, r))}`; }
      s0 = s; a += giro; d += `A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${t(em(a, r))}`;
    }
    d += flecha(em(a, r), a + 90 * s0 - 12 * s0);
  }
  return `<svg class="gesto" viewBox="0 0 24 24" role="img" aria-label="${setas(g)}"><circle class="aro" cx="12" cy="12" r="11"/><path d="${d}"/>${extra}</svg>`;
}

// ---------- o pedido inteiro ----------
const mais = '<i class="mais">+</i>';
// Na tela (HTML), com os botões do controle em uso. No teclado, o analógico direito é U segurado e as direções.
export function desenhaPedido(q, family) {
  const g = (n) => glyph(n, family), troca = (s) => s.replace(/\{(\w+)\}|( \+ |^\+ )|([^{}+]+)/g, (_, b, m, txt) => (b ? g(b) : m ? mais : `<span>${txt.trim().replace(/^,$/, '').replace(/^, /, '')}</span>`));
  if (q.como) return troca(q.como);
  const antes = [...q.mods, ...(family === 'keyboard' ? ['skill'] : [])].map(g);
  return [...antes, q.traco.split(' ').map(figura).join('')].join(mais) + (q.mais ? troca(q.mais) : '');
}
// Em texto, para a documentação.
export function escrevePedido(q, family = 'xbox') {
  const L = LABELS[family], n = (b) => (b === 'move' ? (family === 'keyboard' ? 'WASD' : 'esquerdo') : L[b]), troca = (s) => s.replace(/\{(\w+)\}/g, (_, b) => n(b));
  if (q.como) return troca(q.como);
  return [...q.mods.map(n), (family === 'keyboard' ? 'U ' : '') + q.traco.split(' ').map(setas).join(', ')].join(' + ') + (q.mais ? ' ' + troca(q.mais) : '');
}

// Os dribles em grupos, na ordem da tabela: [título, [{ id, nome, pedidos }]].
export function gruposDeDribles() {
  const G = [['1 estrela', []], ['2 estrelas', []], ['3 estrelas', []], ['4 estrelas', []], ['5 estrelas', []], ['Só na quadra', []], ['Na embaixadinha, com a bola no alto', []]], vi = new Set();
  const poe = (id) => {
    const sk = SKILLS[id], pedidos = sk && !vi.has(id) ? pedidosDe(id) : [];
    if (!pedidos.length) return;
    vi.add(id);
    G[pedidos[0].onde === 'ar' ? 6 : pedidos[0].onde === 'quadra' ? 5 : sk.estrelas - 1][1].push({ id, nome: sk.nome, pedidos });
  };
  for (const P of PADROES) { poe(P.id); for (const id in PAR) if (PAR[id][0] === P.id) poe(id); }
  for (const B of BOTOES) poe(B.id);
  return G;
}
