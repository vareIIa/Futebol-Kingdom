// Torcida instanciada.
import * as THREE from 'three';
import { TEAMS } from '../../config.js';
import { HL, HW, STAND, CORNERS, rng, tagEnv } from './common.js';

const NEUTRAL = [0xe9e9e9, 0x2b2f38, 0x6b7280, 0xb9c2cc, 0x8a5a3c, 0x3a4a6a];
const SKINS = [0xf1c7a3, 0xd9a47a, 0xb07a52, 0x7a4f33];

// Torcida: duas malhas instanciadas (corpo e cabeça) para milhares de torcedores.
// O balanço e os pulos são feitos no shader de vértice, sem tocar nas matrizes
// a cada quadro (mexer em 10 mil matrizes por quadro custaria caro na CPU).
export class Crowd {
  constructor(scene) {
    const R = rng(42);
    const spots = []; // [x, y, z, rotY, fan]
    const seatRow = (len, rows, place) => {
      for (let r = 0; r < rows; r++) {
        const n = Math.floor(len / STAND.seat);
        for (let i = 0; i < n; i++) {
          if (R() < 0.12) continue; // lugares vazios
          const u = -len / 2 + (i + 0.5) * STAND.seat + (R() - 0.5) * 0.12;
          place(u, r, R);
        }
      }
    };
    const y0 = (r) => STAND.baseH + (r + 0.6) * STAND.rowRise + 0.12;
    const d0 = (r) => (r + 0.5) * STAND.rowDepth;
    const sideLen = HL * 2 + 22, endLen = HW * 2 + 12;
    // Nas laterais as torcidas se misturam no meio (nada de corte reto na metade).
    const sideFan = (u) => (R() < 1 / (1 + Math.exp(-u / 12)) ? 1 : 0);
    // Lateral do fundo (z negativo) e a do lado da câmera (z positivo).
    seatRow(sideLen, STAND.rowsFar, (u, r) => spots.push([u, y0(r), -HW - STAND.gapSide - d0(r), 0, sideFan(u)]));
    seatRow(sideLen, STAND.rowsNear, (u, r) => spots.push([u, y0(r), HW + STAND.gapSide + d0(r), Math.PI, sideFan(u)]));
    // Atrás dos gols: cada ponta é de uma torcida.
    for (const s of [-1, 1]) {
      seatRow(endLen, STAND.rowsEnd, (u, r) => spots.push([s * (HL + STAND.gapEnd + d0(r)), y0(r), u, s < 0 ? Math.PI / 2 : -Math.PI / 2, s < 0 ? 0 : 1]));
    }
    // Cantos: sorteios de outro gerador, para não mudar quem já estava sentado.
    const main = spots.length;
    const R3 = rng(44);
    for (const c of CORNERS) {
      const ox = c.sx / Math.SQRT2, oz = c.sz / Math.SQRT2; // para fora, na diagonal
      const tx = c.sx / Math.SQRT2, tz = -c.sz / Math.SQRT2; // ao longo da fileira
      for (let r = 0; r < c.rows; r++) {
        const d = d0(r), w = d + 0.4; // só a parte do canto que aparece (|u| <= d)
        const n = Math.floor((2 * w) / STAND.seat);
        for (let i = 0; i < n; i++) {
          if (R3() < 0.12) continue;
          const u = -w + (i + 0.5) * STAND.seat + (R3() - 0.5) * 0.12;
          spots.push([c.x + ox * d + tx * u, y0(r), c.z + oz * d + tz * u, c.ry, c.sx < 0 ? 0 : 1]);
        }
      }
    }
    this.count = spots.length;
    const RR = (i) => (i < main ? R : R3);

    const body = new THREE.BoxGeometry(0.44, 0.62, 0.26);
    body.translate(0, 0.31, 0);
    const head = new THREE.IcosahedronGeometry(0.12, 0);
    head.translate(0, 0.76, 0);
    const phase = new Float32Array(this.count), fan = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) { phase[i] = RR(i)(); fan[i] = spots[i][4]; }
    for (const g of [body, head]) {
      g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
      g.setAttribute('aFan', new THREE.InstancedBufferAttribute(fan, 1));
    }
    this.uniforms = { uTime: { value: 0 }, uExcite: { value: 0.2 }, uJump0: { value: 0 }, uJump1: { value: 0 } };
    const mk = (geo) => {
      const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.uniforms);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>
            attribute float aPhase; attribute float aFan;
            uniform float uTime, uExcite, uJump0, uJump1;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float ph = aPhase * 6.2832;
            // Balanço de quem acompanha o jogo, mais forte com a empolgação.
            float sway = sin(uTime * (1.6 + aPhase) + ph) * (0.02 + 0.06 * uExcite);
            // Pulos da torcida do time que marcou.
            float jump = mix(uJump0, uJump1, aFan) * abs(sin(uTime * (7.0 + 2.0 * aPhase) + ph)) * 0.38;
            transformed.y += sway + jump;
            transformed.x += sin(uTime * 1.1 + ph * 2.0) * 0.03 * uExcite;`);
      };
      return m;
    };
    this.body = tagEnv(new THREE.InstancedMesh(body, mk(), this.count));
    this.head = tagEnv(new THREE.InstancedMesh(head, mk(), this.count));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    const Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    // Sorteios guardados por torcedor: setTeams repinta sem mudar quem é quem.
    this.fan = fan;
    this.pick = new Float32Array(this.count);   // < 0.62: veste a camisa do time
    this.neutral = new Uint8Array(this.count);
    this.shade = new Float32Array(this.count);  // variação de claro/escuro
    const R2 = rng(43);
    this.alt = new Float32Array(this.count);     // parte usa a segunda cor (calção)
    for (let i = 0; i < this.count; i++) {
      const R = RR(i);
      const [x, y, z, ry] = spots[i];
      P.set(x, y, z); Q.setFromAxisAngle(Y, ry + (R() - 0.5) * 0.4);
      S.set(0.9 + R() * 0.25, 0.85 + R() * 0.3, 1);
      M.compose(P, Q, S);
      this.body.setMatrixAt(i, M); this.head.setMatrixAt(i, M);
      // Mesma ordem de sorteios de antes: o estádio sai idêntico.
      this.pick[i] = R();
      if (this.pick[i] >= 0.62) this.neutral[i] = Math.floor(R() * NEUTRAL.length);
      this.shade[i] = (R() - 0.5) * 0.12;
      this.head.setColorAt(i, C.setHex(SKINS[Math.floor(R() * SKINS.length)]));
      this.alt[i] = R2();
    }
    this.paint([TEAMS[0].shirt, TEAMS[1].shirt], null);
    for (const m of [this.body, this.head]) {
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
      m.frustumCulled = false; // a caixa de limites do instanciamento não conhece os pulos
      scene.add(m);
    }
    this.jump = [0, 0];
  }

  // Maioria com a camisa do time daquela parte do estádio; o resto variado.
  // second: segunda cor de cada time (calção), usada por uma parte da torcida.
  paint(main, second) {
    const C = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      const f = this.fan[i];
      let c;
      if (this.pick[i] < 0.62) c = second && this.alt[i] < 0.22 ? second[f] : main[f];
      else c = NEUTRAL[this.neutral[i]];
      C.setHex(c).offsetHSL(0, 0, this.shade[i]);
      this.body.setColorAt(i, C);
    }
    this.body.instanceColor.needsUpdate = true;
  }

  // Cores conforme os times da partida: kit = { shirt, shorts, socks, gk }.
  // A torcida 0 fica na ponta x < 0 e na metade x < 0 das laterais.
  setTeams(kitA, kitB) {
    if (!kitA || !kitB) return;
    this.paint([kitA.shirt, kitB.shirt], [kitA.shorts ?? kitA.shirt, kitB.shorts ?? kitB.shirt]);
  }

  // Escurece a torcida (noite: a luz dos refletores mira o campo, não as arquibancadas).
  setShade(s) { this.body.material.color.setScalar(s); this.head.material.color.setScalar(s); }

  // excite 0..1 (pressão perto do gol); celebrate(team) dispara a festa.
  celebrate(team, seconds = 6) { this.jump[team] = seconds; }

  update(dt, excite) {
    const u = this.uniforms;
    u.uTime.value += dt;
    u.uExcite.value += (excite - u.uExcite.value) * (1 - Math.exp(-2 * dt));
    for (const t of [0, 1]) {
      this.jump[t] = Math.max(0, this.jump[t] - dt);
      const target = Math.min(1, this.jump[t] / 1.5);
      const key = t ? 'uJump1' : 'uJump0';
      u[key].value += (target - u[key].value) * (1 - Math.exp(-6 * dt));
    }
  }
}
