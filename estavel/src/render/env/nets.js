// Gols: armação (postes, travessão, suportes de trás) e rede de tecido simulado.
//
// A rede é uma caixa de quatro painéis (fundo, teto e duas laterais), cada um
// uma grade de partículas presa na armação e com estacas no chão. A malha de
// fios não é geometria: é desenhada no sombreador sobre o tecido, filtrada pelo
// tamanho do pixel, para ler bem de perto e virar só um véu claro de longe
// (sem serrilhado nem moiré na câmera de transmissão).
//
// A bola da simulação não conhece a rede (no gol ela só fica presa numa caixa),
// por isso a rede usa uma "bola sombra": acompanha a bola desenhada e, quando
// entra no gol ou bate na rede por fora, segue sozinha com a velocidade que
// trazia, empurra o tecido e é segurada por ele; uma mola fraca a traz de volta
// para a bola desenhada.
import * as THREE from 'three';
import { HL, GHW, GH, GD, tagEnv } from './common.js';
import { Cloth } from './cloth.js';

const POST_R = 0.06;            // raio dos postes e do travessão (igual à simulação)
const Z = GHW + POST_R;         // centro dos postes (como já eram desenhados)
const D = GD;                   // profundidade da caixa
const ATT = 0.06;               // a rede prende atrás do poste, não no centro dele

// Simulação.
const MASS = 0.02;              // kg por partícula (rede inteira ≈ 25 kg)
const SLACK = 0.015;            // folga das cordas: dá a barriga do tecido pendurado
const COMPLIANCE = 2e-3;        // elasticidade dos fios (XPBD)
const DAMP = 3.0;               // amortecimento do ar (1/s)
const H_ACTIVE = 1 / 240;       // passo com a bola perto
const SWAY = 0.03;              // balanço no vento com a rede dormindo (m)
const STILL = 0.04;             // abaixo disto (m/s) a rede pode dormir
const MAX_SUB = 20;             // limite de passos por quadro
const MAX_DT = 0.05;            // tempo simulado por quadro, no máximo (aba lenta)

// Bola sombra.
const BALL_R = 0.11;
const R_FREE = 0.12;            // raio de contato solta (bola + fio)
const R_FOLLOW = 0.12;          // raio de contato colada na bola desenhada
const BALL_W = 1 / 0.43;        // massa inversa da bola

// Desenho da malha (metros).
const CELL = 0.12;              // tamanho da malha
const THREAD = 0.006;           // espessura do fio

const SPH = new Float32Array(7); // rascunho do contato (sem alocar no laço)

function netMaterial() {
  const m = new THREE.MeshStandardMaterial({
    color: 0xf3f3f0, roughness: 0.85, metalness: 0,
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    emissive: 0x2a2a2a,         // fio claro não some na sombra do estádio à noite
  });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCell = { value: CELL };
    sh.uniforms.uThread = { value: THREAD / CELL };
    sh.uniforms.uHaze = { value: 2.6 };
    sh.fragmentShader = 'uniform float uCell, uThread, uHaze;\n' + sh.fragmentShader.replace(
      '#include <alphamap_fragment>',
      `#include <alphamap_fragment>
      {
        // Grade filtrada por caixa do tamanho do pixel: integra os fios dentro
        // do pixel, então de longe converge para a cobertura média (sem moiré).
        vec2 p = vUv / uCell;
        vec2 w = max(abs(dFdx(p)), abs(dFdy(p))) + 1e-4;
        vec2 a = p + 0.5 * w, b = p - 0.5 * w;
        float N = 1.0 / uThread;
        vec2 i = (floor(a) + min(fract(a) * N, 1.0) - floor(b) - min(fract(b) * N, 1.0)) / (N * w);
        float cov = 1.0 - (1.0 - i.x) * (1.0 - i.y);
        // De longe os fios viram véu: realça para a rede não sumir na transmissão.
        float far = smoothstep(0.3, 1.6, max(w.x, w.y));
        diffuseColor.a *= clamp(cov * mix(1.0, uHaze, far), 0.0, 1.0);
      }`);
  };
  m.customProgramCacheKey = () => 'goalnet-v1';
  return m;
}

class GoalNet {
  constructor(scene, side, mat) {
    this.side = side;
    this.grp = tagEnv(new THREE.Group());
    this.grp.position.x = side * HL;
    scene.add(this.grp);
    this.buildFrame();
    this.buildCloth(mat);
    this.frame = 0;
  }

  buildFrame() {
    const s = this.side;
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 });
    const postGeo = new THREE.CylinderGeometry(POST_R, POST_R, GH, 16);
    for (const c of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, white);
      post.position.set(0, GH / 2, c * Z);
      post.castShadow = true;
      this.grp.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GHW * 2 + POST_R * 4, 16), white);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, GH, 0);
    bar.castShadow = true;
    this.grp.add(bar);

    // Suportes de trás: estrutura fina que dá a caixa da rede (montantes,
    // tubos do teto e travessa de trás).
    const sup = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.55, metalness: 0.3 });
    const sGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 8);
    const up = new THREE.Vector3(0, 1, 0);
    const tube = (a, b) => {
      const m = new THREE.Mesh(sGeo, sup);
      const d = new THREE.Vector3().subVectors(b, a);
      m.scale.y = d.length();
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      m.castShadow = true;
      this.grp.add(m);
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const c of [-1, 1]) {
      tube(V(s * D, 0, c * Z), V(s * D, GH, c * Z));            // montante
      tube(V(s * POST_R, GH, c * Z), V(s * D, GH, c * Z));      // tubo do teto
    }
    tube(V(s * D, GH, -Z), V(s * D, GH, Z));                    // travessa de trás
  }

  buildCloth(mat) {
    const s = this.side, cl = new Cloth();
    const nz = 37, ny = 12, nx = 11;
    const dz = (2 * Z) / nz, dy = GH / ny, dx = (D - ATT) / nx;
    // Estacas: uma a cada três nós da beirada do chão; entre elas a rede fica
    // solta e deita na grama. Ficam um pouco para fora: a rede "sai" da caixa.
    const peg = (i) => i % 3 === 0;
    // Fundo.
    cl.panel(nz, ny, (i, j) => {
      const u = i / nz, out = j === 0 ? 0.22 * Math.min(1, Math.sin(Math.PI * u) * 5) : 0;
      return { p: [s * (D + out), j * dy, -Z + i * dz], pin: i === 0 || i === nz || j === ny || (j === 0 && peg(i)) };
    }, dz, dy, SLACK, [s, 0, 0]);
    // Teto: preso no travessão, nos tubos do teto e na travessa de trás.
    cl.panel(nz, nx, (i, j) => ({
      p: [s * (ATT + j * dx), GH, -Z + i * dz], pin: i === 0 || i === nz || j === 0 || j === nx,
    }), dz, dx, SLACK, [0, 1, 0]);
    // Laterais: presas no poste, no montante, no tubo do teto e nas estacas.
    for (const c of [-1, 1]) {
      cl.panel(nx, ny, (i, j) => {
        const u = i / nx, out = j === 0 ? 0.15 * Math.min(1, Math.sin(Math.PI * u) * 4) : 0;
        return { p: [s * (ATT + i * dx), j * dy, c * (Z + out)], pin: i === 0 || i === nx || j === ny || (j === 0 && peg(i)) };
      }, dx, dy, SLACK, [0, 0, c]);
    }
    cl.finish(MASS);
    this.cloth = cl;

    // Assenta o tecido antes do primeiro quadro (a barriga já aparece pronta).
    // Mesmo passo da simulação acordada: acordar não muda o equilíbrio.
    for (let k = 0; k < 600; k++) cl.step(H_ACTIVE, 2, COMPLIANCE, 6, null, null);
    cl.v.fill(0);
    this.settled = new Float32Array(cl.x); // estado assentado, para reiniciar
    this.base = new Float32Array(cl.x);    // forma em repouso enquanto dorme
    this.sleeping = true;
    this.stillT = 0;
    // Fase do balanço por nó: o vento passa como onda, não sobe tudo junto.
    this.ph = new Float32Array(cl.n * 4);
    for (let i = 0; i < cl.n; i++) {
      const ph = 0.7 * cl.x[i * 3] * s + 0.5 * cl.x[i * 3 + 2] + 0.4 * cl.x[i * 3 + 1];
      this.ph[i * 4] = Math.cos(ph); this.ph[i * 4 + 1] = Math.sin(ph);
      this.ph[i * 4 + 2] = Math.cos(1.3 * ph); this.ph[i * 4 + 3] = Math.sin(1.3 * ph);
    }

    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(cl.x, 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('uv', new THREE.BufferAttribute(cl.uv, 2));
    geo.setIndex(cl.tri);
    this.nrm = new THREE.BufferAttribute(new Float32Array(cl.n * 3), 3);
    this.nrm.setUsage(THREE.DynamicDrawUsage);
    cl.normals(this.nrm.array);
    geo.setAttribute('normal', this.nrm);
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; // o tecido se move; a caixa fixa ficaria errada
    this.mesh.renderOrder = 1;
    this.grp.add(this.mesh);

    // Caixa (local) onde a bola pode encostar na rede, com margem.
    this.box = { x0: Math.min(0, s * (D + 1)) - 0.6, x1: Math.max(0, s * (D + 1)) + 0.6, z: Z + 0.9, y: GH + 0.9 };
  }

  // Dentro da caixa da rede (coordenadas locais)?
  inside(lx, ly, lz) {
    const d = lx * this.side;
    return d > 0 && d < D && Math.abs(lz) < Z && ly < GH;
  }

  near(lx, ly, lz, m = 0) {
    const b = this.box;
    return lx > b.x0 - m && lx < b.x1 + m && Math.abs(lz) < b.z + m && ly < b.y + m;
  }

  // Algum nó encostando na esfera (centro local)?
  touches(lx, ly, lz, r) {
    const x = this.cloth.x, r2 = r * r;
    for (let k = 0; k < x.length; k += 3) {
      const dx = x[k] - lx; if (dx > r || dx < -r) continue;
      const dy = x[k + 1] - ly, dz = x[k + 2] - lz;
      if (dx * dx + dy * dy + dz * dz < r2) return true;
    }
    return false;
  }

  reset() {
    this.cloth.x.set(this.settled);
    this.cloth.v.fill(0);
    this.base.set(this.settled);
    this.sleeping = true;
    this.pos.needsUpdate = true;
  }

  // Dormindo, a rede não é simulada: só balança no vento, de forma analítica,
  // em torno da forma em que adormeceu. Simular o vento parado custaria a
  // simulação inteira o tempo todo, e trocar de passo entre "acordada" e
  // "em repouso" muda o ponto de equilíbrio e fica pulsando.
  // Balanço de cada nó: duas ondas; sin(at + ph) = sin(at)cos(ph) + cos(at)sin(ph)
  // com cos/sen da fase guardados, para não chamar trigonometria por nó.
  swayAll(t, fn) {
    const s1 = Math.sin(0.9 * t), c1 = Math.cos(0.9 * t), s2 = Math.sin(1.7 * t), c2 = Math.cos(1.7 * t);
    const P = this.ph, mob = this.cloth.mob, n = this.cloth.n;
    for (let i = 0; i < n; i++) {
      const q = i * 4;
      fn(i, SWAY * mob[i] * (0.6 * (s1 * P[q] + c1 * P[q + 1]) + 0.4 * (s2 * P[q + 2] + c2 * P[q + 3])));
    }
  }

  sway(t) {
    const x = this.cloth.x, b = this.base, po = this.cloth.pout;
    this.swayAll(t, (i, o) => {
      const k = i * 3;
      x[k] = b[k] + po[k] * o; x[k + 1] = b[k + 1] + po[k + 1] * o; x[k + 2] = b[k + 2] + po[k + 2] * o;
    });
  }

  sleep(t) {
    // Base = forma atual menos o balanço deste instante: sem salto ao dormir.
    const x = this.cloth.x, b = this.base, po = this.cloth.pout;
    this.swayAll(t, (i, o) => {
      const k = i * 3;
      b[k] = x[k] - po[k] * o; b[k + 1] = x[k + 1] - po[k + 1] * o; b[k + 2] = x[k + 2] - po[k + 2] * o;
    });
    this.cloth.v.fill(0);
    this.sleeping = true;
  }

  publish(full) {
    this.pos.needsUpdate = true;
    // Normais: só pesam na luz dos fios; com a rede dormindo basta de vez em quando.
    if (full || (this.frame++ % 4) === 0) { this.cloth.normals(this.nrm.array); this.nrm.needsUpdate = true; }
  }
}

// Os dois gols e a bola sombra. update(dt, ball) roda a cada quadro de desenho
// (vale também na repetição: a bola reproduzida empurra a rede igual).
export class Nets {
  constructor(scene) {
    const mat = netMaterial();
    this.goals = [new GoalNet(scene, 1, mat), new GoalNet(scene, -1, mat)];
    this.prevX = 0;
    // Bola sombra (coordenadas do mundo).
    this.sh = { mode: 'follow', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, side: 1 };
    this.prev = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, ok: false };
    this.time = 0;
    this.cost = 0;        // ms por quadro (média móvel), para medir pelo console
    this.lastHit = null;  // última batida: velocidade e profundidade máxima
    this.entry = null;    // velocidade com que a bola entrou no gol (à espera do tecido)
  }

  update(dt, ball) {
    const t0 = performance.now();
    if (!(dt > 0)) { this.prevX = ball.x; return; }
    const h = Math.min(dt, MAX_DT);
    this.time += h;
    const sh = this.sh, pv = this.prev;
    if (!pv.ok) { Object.assign(pv, { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz, ok: true }); sh.x = ball.x; sh.y = ball.y; sh.z = ball.z; }

    // Bola saltou (repetição começando ou terminando, reinício): a sombra vira
    // fantasma até sair de dentro do tecido, para não arrastar a rede.
    const jump = Math.hypot(ball.x - pv.x, ball.y - pv.y, ball.z - pv.z);
    const bs = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (jump > 2.5 + bs * dt * 2) {
      this.entry = null;
      // Bola que sai pela linha de fundo é reposta na hora pela simulação. Se
      // ia na direção da rede (lateral ou teto, por fora), a sombra segue a
      // trajetória que ela fazia, sem bola desenhada para acompanhar.
      const gp = this.goals[pv.x > 0 ? 0 : 1], ox = gp.side * HL, sp = Math.hypot(pv.vx, pv.vy, pv.vz);
      const fx = pv.x + pv.vx * 0.25 - ox, fy = pv.y + pv.vy * 0.25, fz = pv.z + pv.vz * 0.25;
      if (sh.mode === 'follow' && sp > 5 && gp.near(fx, fy, fz) && !gp.inside(pv.x - ox, pv.y, pv.z)) {
        Object.assign(sh, { x: pv.x, y: pv.y, z: pv.z, side: -1 });
        this.loose(pv, gp.side, true);
        sh.orphan = true;
      } else if (!(sh.mode === 'free' && sh.orphan)) sh.mode = 'ghost'; // a órfã não depende da bola
    }

    const gi = (sh.mode === 'free' ? sh.x : ball.x) > 0 ? 0 : 1, goal = this.goals[gi], s = goal.side;
    const lx = ball.x - s * HL, plx = pv.x - s * HL;

    // Entrou no gol: guarda a velocidade de antes da linha (a simulação freia
    // a bola dentro do gol de propósito; a rede não). A sombra continua colada
    // na bola desenhada até ela chegar perto do tecido e só então segue
    // sozinha com essa velocidade: assim a rede não estufa antes de a bola
    // chegar. Bola fraca que para no meio do gol não mexe na rede.
    if (sh.mode === 'follow') {
      const inMouth = lx * s > 0.05 && plx * s <= 0.05 && Math.abs(ball.z) < Z && ball.y < GH + 0.1;
      if (inMouth) {
        let vx = pv.vx, vy = pv.vy, vz = pv.vz;
        if (Math.hypot(vx, vy, vz) < 0.5) { vx = (ball.x - pv.x) / dt; vy = (ball.y - pv.y) / dt; vz = (ball.z - pv.z) / dt; }
        this.entry = { vx, vy, vz, t: 0, side: s };
      }
      const e = this.entry;
      if (e) {
        e.t += h;
        const d = lx * s;
        const close = d > D - 0.5 || Math.abs(ball.z) > Z - 0.45 || ball.y > GH - 0.4;
        if (e.side !== s || e.t > 0.6 || d < 0) this.entry = null;
        else if (close && goal.inside(lx, ball.y, ball.z)) this.release(ball, e, s);
      }
    }
    if (sh.mode === 'ghost') {
      // Volta a acompanhar quando a bola desenhada não está dentro do tecido.
      sh.x = ball.x; sh.y = ball.y; sh.z = ball.z;
      const g = this.goals.find((q) => q.near(ball.x - q.side * HL, ball.y, ball.z, 0.3));
      if (!g || !g.touches(ball.x - g.side * HL, ball.y, ball.z, R_FREE + 0.03)) sh.mode = 'follow';
    }

    // Passos: o gol com a bola perto (ou ainda balançando) é simulado em passo
    // fino; parado, dorme e só balança no vento (quase de graça).
    for (const g of this.goals) {
      const active = g === goal && (g.near(sh.x - s * HL, sh.y, sh.z, 1) || g.near(lx, ball.y, ball.z, 1));
      if (active || !g.sleeping) {
        g.sleeping = false;
        const sp = sh.mode === 'free' ? Math.hypot(sh.vx, sh.vy, sh.vz) : bs;
        // Passo fixo de 1/240 s; mais passos se a bola anda rápido (cada passo
        // ela avança no máximo 6 cm), com limite por quadro.
        const n = Math.min(MAX_SUB, Math.max(Math.round(h / H_ACTIVE) || 1, active ? Math.ceil(sp * h / 0.06) : 1));
        this.simulate(g, h / n, n, 2, active ? ball : null, null);
        g.publish(true);
        if (!active && g.cloth.maxSpeed2() < STILL * STILL) {
          if ((g.stillT += h) > 0.4) g.sleep(this.time);
        } else g.stillT = 0;
      } else {
        g.sway(this.time);
        g.publish(false);
      }
      if (g.cloth.bad()) { g.reset(); sh.mode = 'ghost'; }
    }

    // Transições da sombra depois dos passos.
    if (sh.mode === 'free') {
      sh.t += h;
      const d = Math.hypot(sh.x - ball.x, sh.y - ball.y, sh.z - ball.z);
      const dv = Math.hypot(sh.vx - ball.vx, sh.vy - ball.vy, sh.vz - ball.vz);
      if (!Number.isFinite(sh.x + sh.y + sh.z)) sh.mode = 'ghost';
      else if (sh.orphan) { if (sh.t > 1.2) sh.mode = 'ghost'; } // sem bola para acompanhar
      else if (d > 1.4) sh.mode = 'ghost';      // a bola foi para outro lado
      else if (sh.t > 0.3 && d < 0.06 && dv < 1) sh.mode = 'follow';
    }
    if (sh.mode !== 'free') { sh.orphan = false; sh.x = ball.x; sh.y = ball.y; sh.z = ball.z; sh.vx = ball.vx; sh.vy = ball.vy; sh.vz = ball.vz; }

    // Medida da batida (profundidade máxima além do fundo e tempo até assentar).
    const hit = this.lastHit;
    if (hit && hit.t < 6) {
      hit.t += h;
      const g = this.goals[hit.side > 0 ? 0 : 1], x = g.cloth.x, r = g.settled;
      let m = 0; // maior deslocamento de um nó em relação à rede assentada
      for (let k = 0; k < x.length; k += 3) {
        const dd = (x[k] - r[k]) ** 2 + (x[k + 1] - r[k + 1]) ** 2 + (x[k + 2] - r[k + 2]) ** 2;
        if (dd > m) m = dd;
      }
      m = Math.sqrt(m);
      if (hit.t < 1.5) hit.depth = Math.max(hit.depth, m);
      if (hit.settle === null && hit.t > 0.3 && g.cloth.maxSpeed2() < STILL * STILL) hit.settle = hit.t;
    }

    Object.assign(pv, { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz });
    this.prevX = ball.x;
    this.cost += (performance.now() - t0 - this.cost) * 0.1;
  }

  // Solta a sombra na posição da bola desenhada com a velocidade de entrada.
  release(ball, e, s) {
    this.loose(e, s, false);
    Object.assign(this.sh, { x: ball.x, y: ball.y, z: ball.z, side: 1 });
  }

  // Sombra solta com a velocidade v. A velocidade passa por uma curva: bola
  // fraca quase não mexe na rede (a folga e o peso do tecido engolem o
  // toque) e chute forte vai até o fim; linear, um toque de 11 m/s já
  // afundava a rede 45 cm.
  loose(v, s, outside) {
    const sp = Math.hypot(v.vx, v.vy, v.vz);
    const t = Math.min(1, Math.max(0, (sp - 5) / 21)), k = t * t * (3 - 2 * t);
    Object.assign(this.sh, { mode: 'free', vx: v.vx * k, vy: v.vy * k, vz: v.vz * k, t: 0, orphan: false });
    this.lastHit = { speed: sp, depth: 0, side: s, t: 0, settle: null, outside };
    this.entry = null;
  }

  // Passos finos de um gol com a bola sombra entrando no laço (contato nos
  // dois sentidos quando solta; empurrão puro quando colada na bola desenhada).
  simulate(g, h, n, iters, ball, wind) {
    const sh = this.sh, pv = this.prev, s = g.side, ox = s * HL;
    let switchFree = false;
    for (let k = 0; k < n; k++) {
      const f = (k + 1) / n;
      if (!ball) {
        // Gol sem a bola por perto: só o tecido.
      } else if (sh.mode === 'free') {
        // Mola fraca até a bola desenhada, que liga aos poucos: não rouba a
        // força do chute, mas não deixa a sombra se perder.
        const ramp = sh.orphan ? 0 : Math.min(1, sh.t / 0.35), kk = 45 * ramp, cc = 9 * ramp;
        sh.vx += (kk * (ball.x - sh.x) + cc * (ball.vx - sh.vx)) * h;
        sh.vy += (kk * (ball.y - sh.y) + cc * (ball.vy - sh.vy) - 9.81) * h;
        sh.vz += (kk * (ball.z - sh.z) + cc * (ball.vz - sh.vz)) * h;
        sh.x += sh.vx * h; sh.y += sh.vy * h; sh.z += sh.vz * h;
        if (sh.y < BALL_R) { sh.y = BALL_R; if (sh.vy < 0) sh.vy *= -0.4; sh.vx *= 1 - 2 * h; sh.vz *= 1 - 2 * h; }
      } else if (sh.mode === 'follow') {
        sh.x = pv.x + (ball.x - pv.x) * f; sh.y = pv.y + (ball.y - pv.y) * f; sh.z = pv.z + (ball.z - pv.z) * f;
      }
      if (sh.mode === 'follow' && ball) {
        // Colada: o lado do tecido onde a bola está vale para este passo.
        sh.side = g.inside(sh.x - ox, sh.y, sh.z) ? 1 : -1;
      }
      const use = ball && sh.mode !== 'ghost' && g.near(sh.x - ox, sh.y, sh.z);
      g.cloth.step(h, iters, COMPLIANCE, DAMP, wind, use ? collide : null);
      if (switchFree && sh.mode === 'follow') {
        // Velocidade de entrada no gol, se houver (a da bola desenhada já foi freada).
        this.loose(this.entry || ball, s, sh.side < 0);
        switchFree = false;
      }
    }

    function collide(x, w, hh) {
      const free = sh.mode === 'free', c = SPH;
      c[0] = sh.x - ox; c[1] = sh.y; c[2] = sh.z;
      g.cloth.sphere(c, free ? R_FREE : R_FOLLOW, free ? BALL_W : 0, sh.side);
      if (!c[6]) return;
      if (free) {
        // A esfera recua o que o tecido a empurrou (PBD: vira velocidade).
        sh.x += c[3]; sh.y += c[4]; sh.z += c[5];
        sh.vx += c[3] / hh; sh.vy += c[4] / hh; sh.vz += c[5] / hh;
      } else if (Math.hypot(ball.vx, ball.vy, ball.vz) > 3) {
        // Bateu com velocidade: a partir daqui a sombra segue sozinha.
        switchFree = true;
      }
    }
  }
}
