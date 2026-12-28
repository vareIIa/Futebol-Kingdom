// Corpos dentro do gol: goleiro ou jogador que cai ou corre contra a rede empurra os nós.
// Cada boneco vira poucas cápsulas nas juntas dele; só os que estão junto do pano contam.
// O empurrão é de um lado só: a rede cede, o boneco (que é da simulação) não.
const MAX = 4, CAPS = 11, NUM = 7; // corpos, cápsulas por corpo, números por cápsula
const ALCANCE = 1.25;              // do quadril ao que o corpo alcança (m)

export class Corpos {
  constructor(G) {
    this.G = G;
    this.lista = Array.from({ length: MAX }, () => ({ v: null, c: new Float32Array(CAPS * NUM), a: new Float32Array(CAPS * NUM), nos: new Uint16Array(900), n: 0 }));
    this.n = 0;
    this.lado = new Map(); // boneco → 1 dentro do gol, -1 fora, 0 atravessou a rede
  }

  // Junta os bonecos perto da rede do gol do lado s.
  reune(views, s) {
    const { HL, Z, D } = this.G; let n = 0;
    if (views) for (let i = 0; i < views.length && n < MAX; i++) {
      const v = views[i], p = v.root.position, d = p.x * s - HL;
      if (d < -0.7 || d > D + ALCANCE || Math.abs(p.z) > Z + ALCANCE || v.off || !v.root.visible || !this.conta(v, s)) continue;
      const q = this.lista[n++], novo = q.v !== v, t = q.a;
      q.v = v; q.a = q.c; q.c = t;
      this.capsulas(v, q.c, s);
      if (novo) q.a.set(q.c);
    }
    for (let i = n; i < this.n; i++) this.lista[i].v = null;
    return this.n = n;
  }

  // A simulação não conhece a rede: quem passa para o outro lado do pano deixa de
  // empurrar até se afastar dela (arrastá-la para sempre seria pior).
  conta(v, s) {
    const { HL, Z, D } = this.G, e = v.body.matrixWorld.elements, g = Math.min(D - (e[12] * s - HL), Z - Math.abs(e[14])), lado = g > 0 ? 1 : -1, era = this.lado.get(v);
    if (era === undefined || Math.abs(g) > ALCANCE) this.lado.set(v, lado);
    else if (era !== lado && Math.abs(g) > 0.4) this.lado.set(v, 0);
    return Math.abs(g) <= ALCANCE && this.lado.get(v) !== 0;
  }

  capsulas(v, c, s) {
    const { HL } = this.G; let k = 0;
    const poe = (A, ax, ay, az, B, bx, by, bz, r) => {
      const a = A.matrixWorld.elements, b = B.matrixWorld.elements;
      c[k] = (a[0] * ax + a[4] * ay + a[8] * az + a[12]) * s - HL; c[k + 1] = a[1] * ax + a[5] * ay + a[9] * az + a[13]; c[k + 2] = a[2] * ax + a[6] * ay + a[10] * az + a[14];
      c[k + 3] = (b[0] * bx + b[4] * by + b[8] * bz + b[12]) * s - HL; c[k + 4] = b[1] * bx + b[5] * by + b[9] * bz + b[13]; c[k + 5] = b[2] * bx + b[6] * by + b[10] * bz + b[14];
      c[k + 6] = r; k += NUM;
    };
    poe(v.body, 0, 0, 0, v.spine, 0, 0.42, 0, 0.17);
    poe(v.head, 0, 0.06, 0, v.head, 0, 0.12, 0, 0.13);
    poe(v.armL.shoulder, 0, 0, 0, v.armR.shoulder, 0, 0, 0, 0.09);
    for (const L of [v.legL, v.legR]) { poe(L.hip, 0, 0, 0, L.knee, 0, 0, 0, 0.085); poe(L.knee, 0, 0, 0, L.ankle, 0.08, 0, 0, 0.065); }
    for (const A of [v.armL, v.armR]) { poe(A.shoulder, 0, 0, 0, A.elbow, 0, 0, 0, 0.06); poe(A.elbow, 0, 0, 0, A.elbow, 0.04, -0.3, 0, 0.055); }
  }

  // Nós ao alcance de cada corpo neste quadro. Devolve se algum já encosta.
  nosPerto(P) {
    const { x, w, n } = P;
    let toca = false;
    for (let q = 0; q < this.n; q++) {
      const C = this.lista[q], cx = C.c[0], cy = C.c[1], cz = C.c[2];
      let m = 0;
      for (let i = 0, k = 0; i < n && m < C.nos.length; i++, k += 3) {
        const dx = x[k] - cx; if (dx > ALCANCE || dx < -ALCANCE) continue;
        const dz = x[k + 2] - cz; if (dz > ALCANCE || dz < -ALCANCE) continue;
        const dy = x[k + 1] - cy;
        if (w[i] === 0 || dx * dx + dy * dy + dz * dz > ALCANCE * ALCANCE) continue;
        C.nos[m++] = i;
      }
      C.n = m;
      if (!toca) toca = this.empurra(P, 1, q, 0.012) > 0;
    }
    return toca;
  }

  // f: ponto do quadro (0 início, 1 fim) deste passo. folga > 0: só confere, sem mexer.
  empurra(P, f, so = -1, folga = 0) {
    const x = P.x;
    let toques = 0;
    for (let q = so < 0 ? 0 : so; q < (so < 0 ? this.n : so + 1); q++) {
      const { a, c, nos, n } = this.lista[q];
      for (let j = 0; j < CAPS * NUM; j += NUM) {
        const r = c[j + 6]; if (!(r > 0)) break;
        const ax = a[j] + (c[j] - a[j]) * f, ay = a[j + 1] + (c[j + 1] - a[j + 1]) * f, az = a[j + 2] + (c[j + 2] - a[j + 2]) * f;
        const ux = a[j + 3] + (c[j + 3] - a[j + 3]) * f - ax, uy = a[j + 4] + (c[j + 4] - a[j + 4]) * f - ay, uz = a[j + 5] + (c[j + 5] - a[j + 5]) * f - az;
        const inv = 1 / (ux * ux + uy * uy + uz * uz + 1e-9), R = r + 0.01 - folga, R2 = R * R;
        for (let t = 0; t < n; t++) {
          const k = nos[t] * 3, px = x[k] - ax, py = x[k + 1] - ay, pz = x[k + 2] - az;
          let e = (px * ux + py * uy + pz * uz) * inv; e = e < 0 ? 0 : e > 1 ? 1 : e;
          const dx = px - ux * e, dy = py - uy * e, dz = pz - uz * e, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= R2) continue;
          toques++;
          if (folga > 0) return toques;
          const d = Math.sqrt(d2) || 1e-6, s = (R - d) / d;
          x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s;
        }
      }
    }
    return toques;
  }
}
