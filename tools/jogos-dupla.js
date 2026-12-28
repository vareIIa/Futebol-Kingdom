// Dirige os dois jogos de tools/jogos-dupla.html: a mesma carreira nas duas páginas, cada uma com a sua pessoa,
// num jogo da cidade a dois. O tempo e a rede são de mentira (tools/dupla.js).
//
//   await D.abre({ ida: 80, treme: 20, perde: 2 })   as duas carreiras abertas e ligadas
//   await D.joga('kart', { modo })                   o cartaz nas duas telas, com o mundo montado (kart, recorde, baliza, altinha)
//   D.vai()                                          as duas pessoas apertam o botão do cartaz
//   await D.passa(ms, { desenha })                   anda o tempo; a cada segundo da conta, compara o estado (D.iguais, D.dif)
//   D.robo[i] = null | D.maquina(i)                  quem segura o controle · D.inp[i]   o que se soma ao controle dele
//   D.mostra(i)                                      só o lado i, na página inteira (null: os dois)
//   D.estado() · D.aperta(i, 'ok')                   onde cada um está · um botão de menu
//   D.elos[0].derruba(5000) · await D.recarrega(1, 'kart')   a rede cai · a página 1 é aberta de novo
import { abre as liga, desenha, elos, erros, jogo, passa as anda, prende, robo } from './dupla.js';
import { soma } from '../src/jogos/dupla.js';
import { robo as jogador } from './rede/robos.js';

const F = [...document.querySelectorAll('iframe')];
export { desenha, elos, erros, jogo, robo };
export const L = [null, null], inp = [{}, {}]; // L[i]: a bancada de um lado (tools/dirige.js, dentro da página dele)
let gente = null, semente = 77, H = [], qual = '';
export let iguais = 0, dif = 0;

export function mostra(i) { document.body.classList.toggle('um', i !== null); F.forEach((f, k) => f.classList.toggle('atras', i !== null && k !== i)); }

const NOMES = [['Ana', '#f2c21c', 2], ['Beto', '#1f9ed8', 4]];
async function carreira(i) {
  const w = F[i].contentWindow, D = await w.eval("import('/tools/dirige.js')"); L[i] = await D.abre({ visual: NOMES[i][2] }); return L[i];
}
export async function abre(rede = {}) {
  await liga(rede); for (const i of [0, 1]) await carreira(i);
  // Quem cada um é, como a carreira a dois entrega: igual nas duas páginas.
  gente = []; for (const [i, [nome, cor]] of NOMES.entries()) { const e = (await F[i].contentWindow.eval("import('/src/ui/screens/carreira/vida/elenco.js')")).eu(L[i].run); gente.push({ nome, cor, look: JSON.parse(JSON.stringify(e.look)), height: e.height + (i ? 0 : -0.08), numero: i ? 10 : 7 }); }
  return estado();
}
const dupla = (i) => ({ elo: elos[i], eu: i, gente: JSON.parse(JSON.stringify(gente)), semente });
async function entra(i, o) {
  const { ATOS } = await F[i].contentWindow.eval("import('/src/career/passeios.js')"), ato = ATOS.find((a) => a.jogo === qual).id; // (é dele que vêm o título e os efeitos)
  L[i].run.jogoADois = () => dupla(i); await L[i].abra(qual, { ato, ...o }); robo[i] = maquina(i); vigia(i);
}
export async function joga(nome, o = {}) { qual = nome; semente = (semente * 31 + 7) & 0xffff; H = [new Map(), new Map()]; iguais = dif = 0; for (const i of [0, 1]) await entra(i, o); return estado(); }

// O resumo de cada segundo da conta, dos dois lados.
function vigia(i) {
  const J = L[i].J, numeros = J.numeros.bind(J);
  J.numeros = () => { const v = numeros(), k = `${J.D.rodada}:${J.D.P.t}`, s = soma(v), o = H[1 - i].get(k); H[i].set(k, s); if (o !== undefined) if (o === s) iguais++; else dif++; return v; };
}
export const vai = () => [0, 1].map((i) => aperta(i, 'ok'));
export function aperta(i, b) { L[i].F.press(b); return L[i].F.cur; }

// O robô mexe no comando do jogo; daqui sai o controle que daria aquilo.
export function maquina(i) {
  let J = null, bot = null;
  return (g, lido) => {
    const p = g.app.career.flow.params, o = { ...lido, ...inp[i] }; for (const k in inp[i]) if (k.endsWith('Pressed')) delete inp[i][k];
    if (!p || !p.J || p.J.fase === 'vitrine' || !p.J.D || !p.J.D.P) return o; if (p.J !== J) { J = p.J; bot = jogador(qual, J, 11 * i + 5); }
    bot(1 / 60); const c = J.comando; return { ...o, steer: c.volante || 0, gas: c.gas || 0, brake: c.freio || 0, moveX: c.sinalX || 0, moveZ: qual === 'altinha' ? -c.mira : c.sinalZ || 0, passPressed: o.passPressed || (qual === 'baliza' && !!c.agora) };
  };
}
export async function passa(ms, o) { await anda(ms, o); return estado(); }

// Fecha a página i no meio do jogo e abre de novo, na mesma carreira e no mesmo jogo.
export async function recarrega(i, o = {}) {
  elos[0].derruba(); const abriu = new Promise((r) => { F[i].addEventListener('load', r, { once: true }); }); robo[i] = null; F[i].contentWindow.location.reload(); await abriu; await prende(i); await carreira(i);
  elos[1 - i].religa({ novo: true }); await entra(i, o); return estado();
}

export function estado() {
  return [0, 1].map((i) => {
    const l = L[i]; if (!l) return null; const p = l.p, J = p && p.J, D = J && J.D, doc = F[i].contentWindow.document, diz = (s) => (doc.querySelector(s) || {}).textContent;
    return { tela: l.F.cur, fase: p && p.fase, jogo: J && J.fase, passo: D && D.P && D.P.t, atraso: D && D.P && D.P.atraso, parou: D && D.parou && D.parou.onde, so: D && D.so, conta: D && +D.conta.toFixed(1), junto: diz('#junto.show b'), janela: l.F.modals.length ? diz('.dialogo h2') : '', aviso: diz('.jg-aviso.show b'), iguais, dif, divergiu: D && D.divergiu, erros: erros.length };
  });
}
