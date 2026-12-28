// Os jogos da cidade a dois só na conta, sem tela: duas máquinas de mentira ligadas por par(), em tempo
// simulado, cada uma com o seu robô. Em Node:
//   node tools/jogos-dupla.mjs [jogo] [ida/treme/perde] [fps0] [fps1] [ops...] [s<semente>]
//       jogo: kart, recorde, altinha ou baliza (sem ele, todos em várias redes)
//       ops: queda (5 s sem rede no meio) · recarrega (a pessoa 1 abre a página de novo) · sai (ela vai embora) ·
//            pausa (a 0 pausa e as duas voltam)
// A cada segundo o estado das duas é comparado: `dif` tem de ser zero.
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// O desenho não roda aqui, mas os módulos dele são importados: three vira um nada que aceita tudo.
const src = fileURLToPath(new URL('../src/', import.meta.url)), nomes = new Set();
for (const f of readdirSync(src, { recursive: true })) if (f.endsWith('.js')) for (const [, n] of readFileSync(src + f, 'utf8').matchAll(/THREE\.([A-Za-z]\w*)/g)) nomes.add(n);
const NADA = `const D = new Proxy(function () {}, { get: (t, k) => (k === 'prototype' ? t.prototype : k === Symbol.toPrimitive ? () => 1 : k === Symbol.iterator ? undefined : D), apply: () => D, construct: () => D, set: () => true });\n${[...nomes].map((n) => `export const ${n} = D;`).join('\n')}`;
registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: 'nada:three', shortCircuit: true } : n(q, c)), load: (u, c, n) => (u === 'nada:three' ? { format: 'module', source: NADA, shortCircuit: true } : n(u, c)) });

globalThis.location = { search: '?teste', pathname: '/tools/' };
const { par } = await import('./rede/par.js'), { soma } = await import('../src/jogos/dupla.js'), { robo, cria } = await import('./rede/robos.js');
const muda = { espera() {}, conta() {}, sinal() {}, limpa() {} };

export async function joga(jogo, { ida = 40, treme = 10, perde = 0, fps = [60, 60], ops = [], semente = 7 } = {}) {
  let agora = 1000, s = 12345; const fila = [], rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const poe = (em, fn) => { let i = fila.length; while (i && fila[i - 1].em > em) i--; fila.splice(i, 0, { em, fn }); }, relogio = { agora: () => agora, depois: (ms, fn) => poe(agora + Math.max(0, ms), fn) };
  const elos = par({ ida, treme, perde, relogio, sorteia: rnd }), fim = [], H = [new Map(), new Map()];
  const abre = (eu) => {
    const J = cria(jogo, { elo: elos[eu], eu, semente, faixa: muda, relogio: () => agora }), l = { eu, J, bot: robo(jogo, J, semente * 31 + eu), last: agora, fps: fps[eu], div: 0, quadros: 0 };
    const conta = J.numeros.bind(J); J.numeros = () => { const L = conta(); H[eu].set(`${J.D.rodada}:${J.D.P.t}`, soma(L)); return L; }; // (o condutor pede os números a cada 60 passos)
    J.comeca(); return l;
  };
  const L = [abre(0), abre(1)];
  const quadro = (l) => {
    if (l.foi) return; const dt = (agora - l.last) / 1000; l.last = agora; const { J } = l;
    l.bot(dt); J.D.quadro(dt); J.depoisDoQuadro?.(dt); l.quadros++; if (J.D.divergiu) l.div = 1;
    if (J.D.parou && J.D.parou.onde === 'pausa' && !l.quer) { l.quer = true; relogio.depois(900 + 700 * l.eu, () => { J.D.quer(); l.quer = false; }); }
    if (J.D.fim && !fim[l.eu]) fim[l.eu] = agora;
    relogio.depois((1000 / l.fps) * (1 + (rnd() - 0.5) * 0.2) + (rnd() < 0.002 ? 40 : 0), () => quadro(l));
  };
  relogio.depois(0, () => quadro(L[0])); relogio.depois(180, () => { L[1].last = agora; quadro(L[1]); });
  const meio = jogo === 'baliza' ? 14000 : 30000;
  if (ops.includes('queda')) relogio.depois(meio, () => elos[0].derruba(5000));
  if (ops.includes('pausa')) relogio.depois(meio + 7000, () => L[0].J.D.pedePausa());
  if (ops.includes('sai')) relogio.depois(meio + 12000, () => { L[1].foi = true; L[1].J.D.sai(); });
  if (ops.includes('recarrega')) relogio.depois(meio + 9000, () => { L[1].foi = true; elos[0].derruba(); L[1].J.D.fecha(); relogio.depois(2500, () => { elos[0].religa({ novo: true }); L[1] = abre(1); L[1].voltou = true; quadro(L[1]); }); });
  const t0 = performance.now(); let n = 0;
  while (fila.length && agora < 1000 + 420e3 && !(fim[0] && (fim[1] || L[1].foi) && agora > Math.max(...fim.filter(Boolean)) + 1500)) { const q = fila.shift(); agora = q.em; q.fn(); if (++n % 4000 === 0) await 0; }
  let iguais = 0, dif = 0; const [a, b] = H; for (const [t, h] of a) if (b.has(t)) h === b.get(t) ? iguais++ : dif++;
  const [x, y] = L.map((l) => l.J), P = x.D.P;
  return { jogo, rede: `${ida}/${treme}/${perde}`, fps: fps.join('/'), ops: ops.join('+') || '-', iguais, dif, divergiu: L.map((l) => l.div).join(), passos: `${x.D.P.t}/${y.D.P?.t}`, atraso: `${P.atraso}/${y.D.P?.atraso}`, esperas: P.vezes, parado: Math.round(P.parado), fim: !!x.D.fim, dura: Math.round((agora - 1000) / 1000), conta: [x, y].map((J) => J.resumo()).join(' | '), ms: Math.round(performance.now() - t0) };
}

const [jogo, rede, f0, f1, ...ops] = process.argv.slice(2), semente = Number((ops.find((o) => /^s\d+$/.test(o)) || 's7').slice(1));
if (jogo) { const [ida, treme, perde] = (rede || '80/20/2').split('/').map(Number); console.log(await joga(jogo, { ida, treme, perde, fps: [+f0 || 60, +f1 || 60], ops, semente })); }
else {
  const R = []; for (const q of ['kart', 'recorde', 'altinha', 'baliza']) {
    for (const [ida, treme] of [[40, 8], [120, 20], [200, 30]]) R.push(await joga(q, { ida, treme, perde: 2, fps: [60, 144] }));
    R.push(await joga(q, { ida: 80, treme: 20, perde: 2, fps: [60, 30], ops: ['queda', 'pausa'] }), await joga(q, { ida: 80, treme: 20, perde: 2, ops: ['recarrega'] }), await joga(q, { ida: 80, treme: 20, perde: 2, ops: ['sai'] }));
  }
  console.table(R.map(({ conta, ...q }) => q)); for (const q of R) console.log(`${q.jogo} ${q.rede} ${q.ops}: ${q.conta}`);
}
