// Quem joga no lugar das pessoas nas bancadas dos jogos da cidade a dois (tools/jogos-dupla.*).
//   cria(jogo, { elo, eu, semente, faixa, relogio })   o jogo de um lado, só na conta, sem nada na tela
//   robo(jogo, J, semente) → f(dt), chamada antes de cada quadro: mexe no controle como uma pessoa mexeria
import { rng } from '../../src/render/env/common.js';
import { DT } from '../../src/jogos/kart/corrida.js';
import { JogoKart } from '../../src/jogos/kart/cena.js';
import { Piloto } from '../../src/jogos/kart/piloto.js';
import { manobrista } from '../dirige.js';
import { JogoBaliza } from '../../src/jogos/baliza/cena.js';
import { JogoAltinha } from '../../src/jogos/altinha/cena.js';
import { OUTROS, Roda } from '../../src/jogos/altinha/roda.js';

export const GENTE = [{ nome: 'Ana', cor: '#f2c21c', height: 1.7 }, { nome: 'Beto', cor: '#1f9ed8', height: 1.82 }];
const piloto = (nome, vaga, ritmo, i) => ({ nome, vaga, ritmo, coragem: 0.3 + i * 0.1, mao: 0.6 + i * 0.06, cor: 0xd8412f, cor2: 0xf4f1e6 });

export function cria(jogo, { elo, eu, semente, faixa, relogio }) {
  const dupla = { elo, eu, gente: GENTE, semente, faixa, relogio }, nos = GENTE.map((g, i) => piloto(g.nome, 4 + i, 0.8, i));
  if (jogo === 'kart' || jogo === 'recorde') {
    const J = new JogoKart(null, { modo: jogo === 'kart' ? 'corrida' : 'recorde', voltas: 3, seed: semente, dupla, pilotos: jogo === 'kart' ? [...nos, ...[0, 1, 2, 3].map((i) => piloto(`M${i}`, i, 0.9 + i * 0.03, i))] : nos });
    J.cenario = { povo: { celebrate() {} }, semaforo() {} }; J.ouve = (S) => { S.length = 0; };
    J.resumo = () => J.corrida.karts.map((k) => `${k.nome}:${k.pos}${k.fim ? `(${k.fim.toFixed(3)})` : ''}`).join(' '); return J;
  }
  if (jogo === 'altinha') {
    const J = new JogoAltinha(null, { gente: [], seed: semente, dupla }), conta = { minhas: 0, nota2: 0, caiu: 0, copias: 0 }; J.roda = new Roda(); J.laje = { vizinhos() {}, acende() {} };
    // Conta o que a tela mostrou, para comparar com a roda oficial: um toque que aqui valeu tem de valer lá.
    J.ouve = (S) => { for (const s of S) { if (s.tipo === 'toque' && s.q === eu && !s.auto) { conta.minhas++; conta.nota2 += s.nota > 1; } if (s.tipo === 'caiu') conta.caiu++; if (s.tipo === 'fim') J.fase = 'fim'; } S.length = 0; };
    const copia = J.copia.bind(J); J.copia = (nova) => { conta.copias += !nova; copia(nova); };
    J.depoisDoQuadro = (dt) => { if (!J.oficial) return; J.adianta(dt); J.ouve(J.roda.sinais); };
    J.resumo = () => { const R = J.oficial, p = R.pessoa(eu); return `${R.series.map((x) => `${x.n}${x.motivo[0]}${x.q}`).join(' ')} · dele/dela ${p ? `${p.toques} toques, ${p.certos} certos, costume ${(p.vies * 1000).toFixed(0)} ms` : 'foi'} · na tela ${conta.minhas} toques, ${conta.nota2} certos, ${conta.caiu} quedas, ${conta.copias} correções`; }; return J;
  }
  if (jogo === 'baliza') {
    const J = new JogoBaliza(null, { gente: { volante: [] }, seed: semente, dupla }); J.ouve = (S) => { for (const s of S) { if (s.tipo === 'troca') J.vez(); if (s.tipo === 'sinal') J.mandou = (J.mandou || 0) + 1; } };
    J.resumo = () => `${J.revezo.feitas.map((f) => `${f.q}:${f.ok ? 'passou' : f.motivo} ${f.manobras}m ${f.toques}t ${f.t.toFixed(3)}s ${f.folga.toFixed(4)}`).join(' ')} · sinais ${J.mandou || 0}`; return J;
  }
  throw new Error(`Sem robô para ${jogo}.`);
}

export function robo(jogo, J, semente) {
  const r = rng(semente);
  if (jogo === 'kart' || jogo === 'recorde') {
    const p = new Piloto(J.corrida.P, { ritmo: 0.9 + 0.05 * J.lado, coragem: 0.8, mao: 0.8, seed: semente });
    return (dt) => {
      const k = J.meu, v = k.v, era = [v.volante, v.gas, v.freio]; p.dirige(k, jogo === 'kart' ? J.corrida.karts : [k], Math.max(dt, DT), 1);
      Object.assign(J.comando, { volante: v.volante, gas: v.gas, freio: v.freio }); [v.volante, v.gas, v.freio] = era; // (só o controle: no kart quem mexe é a conta)
    };
  }
  if (jogo === 'baliza') {
    // Ao volante, o piloto da bancada da baliza, com um jeito diferente a cada pessoa; na calçada, o sinal da etapa.
    const DIZ = { passe: 'vem', pareao: 'para', direita: 'direita', esquerda: 'esquerda', pare: 'agora', volte: 'vem' }, EIXO = { vem: [0, -1], para: [0, 1], esquerda: [-1, 0], direita: [1, 0], agora: [0, 0] }; let bot = null, de = null, disse = '';
    return () => {
      const P = J.prova, c = J.comando; if (J.papel === 'dirige') { if (de !== P) { de = P; bot = manobrista({ x: 0.1 * (r() - 0.5), giro: 44 + 4 * r() }); } Object.assign(c, bot(P), { sinalX: 0, sinalZ: 0 }); return; }
      const k = P.fase === 'prova' ? DIZ[P.etapa] : '', [x, z] = EIXO[k] || [0, 0]; Object.assign(c, { volante: 0, gas: 0, freio: 0, sinalX: x, sinalZ: z }); if (k === 'agora' && disse !== k) c.agora = true; disse = k;
    };
  }
  if (jogo === 'altinha') {
    // Aperta pela tela dele, com o erro de uma pessoa boa; de vez em quando se distrai.
    let alvo = null, e = 0, manda = 0;
    return () => {
      const R = J.roda, c = R.vez(J.lado); if (!c || J.fase !== 'jogo') return; const k = `${c.b}${c.parte}`;
      if (k !== alvo) { alvo = k; e = r() < 0.012 ? 9 : 0.11 * (r() + r() + r() - 1.5) + 0.012; if (r() < 0.3) manda = Math.floor(r() * 3) - 1; }
      J.comando.mira = R.chama && R.chama.de === J.lado ? (R.chama.q === OUTROS[J.lado][0] ? 1 : -1) : manda; if (R.t >= R.hora(c) + e) J.aperta(c.parte);
    };
  }
}
