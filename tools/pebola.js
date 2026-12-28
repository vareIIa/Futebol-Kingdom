// Pé na bola nas finalizações no ar (voleio, tesoura, bicicleta, peixinho), em lances de
// verdade: a que distância da bola a chuteira (ou a testa) está desenhada no passo do contato
// e a junta mais rápida, do preparo a 1 s depois. Não desenha nada na tela.
//
//   const B = await import('/tools/pebola.js');
//   await B.mede('/src', (C, cada) => C.humano('/src', { n: 30, lt: true, botao: 'pass', cada }))
//   await B.mede('/src', (C, cada) => C.emJogo('/src', { seeds: [1, 2], cada }))
//
// Roda duas vezes: a primeira acha quem bate e quando; a segunda refaz o mesmo lance com o
// corpo dele desenhado desde 1,5 s antes. so: { k, de, ate, mais } guarda, só do lance k, o
// rastro das pernas entre esses dois passos (contados do contato), em rastro; mais(v, p) devolve
// um texto a acrescentar em cada linha.
import * as THREE from 'three';
import { costas } from './coluna.js';

const inv = new THREE.Matrix4(), l = new THREE.Vector3(), SUB = 3;
// Da superfície da bola até a caixa da chuteira (m; negativo: entrou).
function chuteira(lg, b) {
  inv.copy(lg.ankle.matrixWorld).invert(); l.set(b.x, b.y, b.z).applyMatrix4(inv);
  const x = Math.max(-0.06, Math.min(0.2, l.x)), y = Math.max(-0.045, Math.min(0.045, l.y)), z = Math.max(-0.055, Math.min(0.055, l.z));
  const d = Math.hypot(l.x - x, l.y - y, l.z - z);
  return (d > 0 ? d : -Math.min(0.2 - l.x, l.x + 0.06, 0.045 - Math.abs(l.y), 0.055 - Math.abs(l.z))) - 0.11;
}
const NOMES = ['body', 'spine', 'head', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ombroL', 'ombroR'];
const juntas = (v) => [v.body, costas(v), v.head, v.legL.hip, v.legR.hip, v.legL.knee, v.legR.knee, v.armL.shoulder, v.armR.shoulder];

export async function mede(raiz, roda, so = null) {
  const C = await import('/tools/cruzamento.js?v=' + Math.random()), { PlayerView } = await import(`${raiz}/render/actors.js`);
  const achou = [];
  await roda(C, (m, evs, k) => { for (const e of evs) if (e.type === 'volley' || e.type === 'header') achou.push({ k, tick: m.tick, id: e.id, jeito: e.style || m.players[e.id].acroK }); });
  const cena = new THREE.Scene(), fila = achou.map((a) => ({ ...a, v: null, cm: null, w: 0, junta: '', em: 0 }));
  const rastro = [], n2 = (x) => +(+x).toFixed(2);
  await roda(C, (m, evs, k) => {
    for (const a of fila) {
      const dt = m.tick - a.tick;
      if (a.k !== k || dt < -90 || dt > 60 || (so && so.k !== k)) continue;
      const p = m.players[a.id], v = a.v || (a.v = new PlayerView(cena, p));
      PlayerView.match = m; // (o gesto lê a partida: aerial.js)
      for (let s = 1; s <= SUB; s++) {
        v.update(s / SUB, 1 / 60 / SUB, false, m.owner === p, m.ball);
        const Q = juntas(v).map((o) => o.quaternion.clone());
        if (a.q && dt > -20) Q.forEach((q, i) => { const w = 2 * Math.acos(Math.min(1, Math.abs(q.dot(a.q[i])))) * 60 * SUB; if (w > a.w) { a.w = w; a.junta = NOMES[i]; a.em = dt; } });
        a.q = Q;
        if (so && dt >= so.de && dt <= so.ate) rastro.push([`${dt}.${s}`, p.action, `v${n2(p.speed)}`, `F${n2(p.facing)}`, `y${n2(v.body.position.y)}`, p.kickT > 0 ? 'chute' : '-', p.depT >= 0 ? `${p.depJ} ${n2(p.depT)}` : '-', v.standing ? 'parado' : 'anda', ...[0, 1].map((i) => { const g = i ? v.legR : v.legL, o = v.plant[i], A = v.ankW[i]; return `${i ? 'D' : 'E'} ${o.ar ? 'ar' : 'CH'} th${n2(g.hip.rotation.z)} kn${n2(g.knee.rotation.z)} hx${n2(g.hip.rotation.x)} hy${n2(g.hip.rotation.y)} x${n2(A.x - v.root.position.x)} z${n2(A.z - v.root.position.z)} y${n2(A.y)}`; }), so.mais ? so.mais(v, p) : ''].join(' '));
      }
      if (dt === 0) {
        v.root.updateMatrixWorld(true);
        a.cm = /peixinho|cabeca/.test(a.jeito) ? 100 * l.set(0.213, 0.037, 0).applyMatrix4(v.head.matrixWorld).distanceTo(m.ball) : 100 * chuteira((/voleio/.test(a.jeito) ? p.kickFoot === 1 : p.acroL > 0) ? v.legR : v.legL, m.ball);
        a.y = +m.ball.y.toFixed(2); a.falta = p.kickStyle === 'volley' && v.kk ? +(100 * (v.kk.falta || 0)).toFixed(1) : +(100 * ((p.acroK === 'cabecae' ? v.cbFalta : v.ac && v.ac.falta) || 0)).toFixed(1); a.T = +(p.kickWind || 0).toFixed(2);
      }
    }
  });
  PlayerView.match = null;
  const lances = fila.map((a) => ({ k: a.k, tick: a.tick, jeito: a.jeito, y: a.y, cm: a.cm === null ? null : +a.cm.toFixed(1), falta: a.falta, T: a.T, junta: `${a.w.toFixed(0)} ${a.junta} ${a.em}` }));
  const r = {};
  for (const a of lances) { const q = r[a.jeito] ||= { n: 0, ate3cm: 0, pior: 0 }; q.n++; if (Math.abs(a.cm) <= 3) q.ate3cm++; q.pior = Math.max(q.pior, Math.abs(a.cm)); }
  return { r, lances, rastro };
}
