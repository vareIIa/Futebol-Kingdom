// Mede a câmera numa partida com um jogador humano simulado, sem desenhar nada.
//   (await import('/tools/camera.js')).camera({ raiz: '/src', modo: 'jogador', seeds: [2100], seg: 120 })
// jogador, bola: % do tempo fora do quadro e a vez mais longa (s); salto: maior mudança de velocidade
// da câmera de um quadro para o outro, em % da velocidade máxima (p99 e máximo); trocas: em quantos
// segundos o jogador novo entra no quadro depois de uma troca (média e a pior). lista: [] recebe uma
// linha para cada vez em que a bola some do quadro.
import * as THREE from 'three';
import { soloBot } from './partida.js';

export async function camera({ raiz = '/src', modo = 'jogador', seeds = [2100], seg = 120, dist = 1, fov = 36, lista = null } = {}) {
  const [{ BroadcastCamera }, { Match, attackDir }] = await Promise.all([import(raiz + '/render/env/camera.js'), import(raiz + '/sim/match.js')]);
  const R = { quadros: 0, jogador: 0, bola: 0, piorJ: 0, piorB: 0, v: [], dv: [], troca: [], perto: [] }, V = new THREE.Vector3();
  for (const seed of seeds) {
    const m = new Match({ seed }), bot = soloBot(seed), cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 400), C = new BroadcastCamera(cam);
    m.duration = seg; C.mode = modo; C.dist = dist;
    const F = {}, ant = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3();
    let ultT = 0, fj = 0, fb = 0, quem = null, desde = -1, k = 0, ax = 0;
    for (let i = 0; i < seg * 60; i++) {
      if (i % 900 === 0) await new Promise((r) => setTimeout(r));
      m.step(1 / 60, bot(m)); m.events.length = 0;
      const c = m.controlled, b = m.ball, o = m.owner || b, t = m.possessionTeam();
      if (!c || m.phase !== 'play') { k = 0; continue; }
      Object.assign(F, { x: c.x, z: c.z, vx: c.vx, vz: c.vz, dir: attackDir(c.team), step: 0 });
      const corte = Math.abs(b.x - ax) > 25; ax = b.x;
      C.update(b.x, b.z, 1 / 60, { by: b.y, vx: o.vx, vz: o.vz, free: !m.owner, attack: t >= 0 ? attackDir(t) : 0, zoom: 0, focus: F });
      cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.updateProjectionMatrix();
      const fora = (x, y, z) => { V.set(x, y, z).project(cam); return V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1; };
      const J = fora(c.x, 1, c.z), B = fora(b.x, b.y, b.z);
      R.quadros++;
      if (J) { R.jogador++; fj++; R.piorJ = Math.max(R.piorJ, fj / 60); } else fj = 0;
      if (B) { R.bola++; fb++; R.piorB = Math.max(R.piorB, fb / 60); if (lista && fb === 6) { V.set(b.x, b.y, b.z).project(cam); lista.push(`${seed} ${(i / 60).toFixed(1)} s bola ${((b.x - c.x) * F.dir).toFixed(0)} à frente ${(b.z - c.z).toFixed(0)} ao lado y${b.y.toFixed(1)} v${Math.hypot(b.vx, b.vz).toFixed(0)} tela ${V.x.toFixed(2)} ${V.y.toFixed(2)} ${m.owner ? 'dono ' + m.owner.role + (m.owner.team === c.team ? ' nosso' : ' deles') : 'solta'} câmera a ${Math.hypot(cam.position.x - c.x, cam.position.z - c.z).toFixed(0)} m, altura ${cam.position.y.toFixed(0)}, troca há ${((i - ultT) / 60).toFixed(1)}`); } } else fb = 0;
      if (c !== quem) { if (quem && k > 5) desde = i; quem = c; ultT = i; }
      if (desde >= 0 && !J) { R.troca.push((i - desde) / 60); desde = -1; }
      va.copy(cam.position).sub(ant).multiplyScalar(60);
      if (k > 1 && !corte) { R.v.push(va.length()); R.dv.push(vb.sub(va).length()); }
      vb.copy(va); ant.copy(cam.position); k++;
    }
  }
  const q = (a, f) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))] : 0), r = (x) => +x.toFixed(2), vm = q(R.v, 1);
  return { jogadorFora: r(100 * R.jogador / R.quadros) + '%', piorVez: r(R.piorJ), bolaFora: r(100 * R.bola / R.quadros) + '%', piorBola: r(R.piorB), vMax: r(vm),
    salto: `${r(100 * q(R.dv, 0.99) / vm)}% / ${r(100 * q(R.dv, 1) / vm)}%`, trocas: R.troca.length, entraEm: r(R.troca.reduce((a, b) => a + b, 0) / Math.max(1, R.troca.length)), pior: r(q(R.troca, 1)) };
}
