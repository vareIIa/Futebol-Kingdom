// O catálogo de dribles escrito em markdown, a partir dos dados: o resumo, os comandos e as fichas de
// docs/dribles.md. Usado por tools/dribles.html (?fichas=1) e por tools/dribles.mjs (--doc).
import { SKILLS, BASE, duracao } from '../src/sim/skills.js';
import { PADROES } from '../src/sim/comandos.js';
import { escrevePedido, gruposDeDribles, pedidosDe } from '../src/ui/dribles.js';

const n2 = (v) => v.toFixed(2).replace('.', ','), grau = (a) => `${Math.round(a * 180 / Math.PI)}°`;
const PE = { R: 'pé direito', L: 'pé esquerdo' }, estr = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const COM_O_CORPO = { coxa: 'coxa', peitoral: 'peito', tronco: 'peito', cabeca: 'cabeça' };
const sai = (r) => (Math.abs(r) < 0.05 ? 'reto à frente' : Math.abs(Math.abs(r) - Math.PI) < 0.05 ? 'para trás' : `${grau(Math.abs(r))} para a ${r > 0 ? 'direita' : 'esquerda'}`);
const jeitos = (id, family) => pedidosDe(id).map((q) => escrevePedido(q, family)).join(' · ou ');
// Quem não tem comando próprio diz de onde vem.
const semComando = (sk) => (sk.parteDe ? `faz parte de ${SKILLS[sk.parteDe] ? SKILLS[sk.parteDe].nome.toLowerCase() : sk.parteDe}` : 'só a IA e as combinações');

export function resumo() {
  const L = ['| Drible | ★ | Saída | Duração |', '|---|---|---|---|'];
  for (let n = 1; n <= 5; n++) for (const sk of Object.values(SKILLS)) if (sk.estrelas === n) L.push(`| ${sk.nome} | ${n} | ${sk.saida.vel < 0.6 ? 'parado' : sai(sk.saida.rumo)} | ${n2(duracao(sk))} s |`);
  return L.join('\n');
}

export function comandos() {
  const L = [];
  for (const [nome, lista] of gruposDeDribles()) {
    L.push(`**${nome}**`, '', '| Drible | Controle | Teclado |', '|---|---|---|');
    for (const { id, nome: d } of lista) L.push(`| ${d} | ${jeitos(id, 'xbox')} | ${jeitos(id, 'keyboard')} |`);
    L.push('');
  }
  return L.join('\n').trim();
}

function ficha(sk) {
  const L = [`#### ${sk.nome} ${sk.estrelas ? estr(sk.estrelas) : '(base)'} — \`${sk.id}\``, ''];
  L.push(`- **Serve para:** ${sk.serve}${sk.contra ? ` **Contra:** ${sk.contra}` : ''}`);
  if (sk.estrelas) L.push(`- **Comando:** ${jeitos(sk.id, 'xbox') || semComando(sk)}${sk.prefixo ? ` · começa igual a \`${sk.prefixo}\` e decide até ${n2(sk.decisao)} s` : ''}`);
  L.push(`- **Entrada:** ${n2(sk.entrada[0])}–${n2(sk.entrada[1])} m/s (escrito para ${n2(sk.vRef)}) · **saída:** ${sk.saida.vel < 0.6 ? 'parado' : `${sai(sk.saida.rumo)}, ~${n2(sk.saida.vel)} m/s`} · **duração:** ${n2(duracao(sk))} s`);
  let t0 = 0;
  L.push('- **Fases:**');
  sk.fases.forEach((fa, i) => {
    const ponto = (p) => `(${n2(p[1])}; ${n2(p[2])}${p[3] > 0.12 ? `; ${n2(p[3])} de altura` : ''})`;
    const toques = (fa.toques || []).map((c) => `${COM_O_CORPO[c.parte] || `${PE[c.pe]}, ${c.parte}`}${c.dur ? ` (contato de ${n2(c.dur)} s)` : ''} em ${n2(t0 + c.u * fa.dur)} s`).join('; ');
    const jeito = `${n2(fa.dur)} s${fa.segura ? `, enquanto segura: ${n2(fa.segura.min)}–${n2(fa.segura.max)} s` : ''}${fa.livre ? ', bola fora do pé' : ''}${fa.arco ? ', bola no ar' : ''}`;
    L.push(`  ${i + 1}. **${fa.nome}** (${jeito}) — bola ${fa.bola.map(ponto).join(' → ')}. ${toques ? `Toque: ${toques}` : 'Sem toque'}. Corpo no fim: ${n2(fa.corpo.v)} m/s, rumo ${grau(fa.corpo.rumo)}, tronco ${grau(fa.corpo.giro)}. ${fa.pose}`);
    t0 += fa.dur;
  });
  const jan = (l) => (l && l.length ? l.map(([x, y]) => `${n2(x)}–${n2(y)} s`).join(', ') : 'nenhuma');
  L.push(`- **Bote:** protegido ${jan(sk.protegido)}; vulnerável ${jan(sk.vulneravel)}.${sk.contraBote ? ' Ganha de quem já se jogou no bote.' : ''}${sk.soltaBola ? ' A bola fica solta por um tempo (é de quem chegar).' : ''}`);
  if (sk.fintas && sk.fintas.length) L.push(`- **Engana:** ${sk.fintas.map((x) => `${x.tipo}${x.lado ? ` para a ${x.lado > 0 ? 'direita' : 'esquerda'}` : ''}, pico em ${n2(x.t)} s (janela ${n2(x.janela[0])}–${n2(x.janela[1])} s), força ${n2(x.forca)}`).join('; ')}.`);
  if (sk.erro) L.push(`- **Se errar:** ${sk.erro.txt}`);
  if (sk.emendas && sk.emendas.length) L.push(`- **Emenda em:** ${sk.emendas.map((e) => `${e.para === '*' ? 'qualquer outro' : SKILLS[e.para].nome} (${n2(e.janela[0])}–${n2(e.janela[1])} s)`).join(', ')}.`);
  if (sk.reserva) L.push(`- **Reserva** (quem tem 2+ estrelas a menos): ${SKILLS[sk.reserva].nome}.`);
  return L.concat('').join('\n');
}
export function fichas() {
  const L = [];
  for (let n = 1; n <= 5; n++) L.push(`### ${n} estrela${n > 1 ? 's' : ''}\n`, ...Object.values(SKILLS).filter((s) => s.estrelas === n).map(ficha));
  L.push('### Movimentos de base\n', ...Object.values(BASE).map(ficha));
  return L.join('\n').trim();
}
export const total = { dribles: Object.keys(SKILLS).length, base: Object.keys(BASE).length, desenhos: PADROES.length };
