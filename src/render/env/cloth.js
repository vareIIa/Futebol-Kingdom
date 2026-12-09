// Tecido por partículas (XPBD em passos pequenos), feito para a rede do gol.
// Cada partícula guarda posição, velocidade explícita e massa inversa (zero =
// presa na armação). As ligações são "cordas": só resistem a esticar, nunca a
// encolher, e é isso que deixa a rede frouxa e com barriga.
//
// Velocidade explícita (em vez de Verlet puro) porque o passo varia: com
// v = (x_novo - x_velho) / h o passo pode mudar de um quadro para outro sem
// injetar energia. A complacência do XPBD deixa a rigidez independente do
// número de passos.

export class Cloth {
  constructor() {
    this.n = 0;
    this._p = []; this._w = []; this._uv = []; this._c = []; this._tri = []; this._out = []; this._po = []; this._nb = [];
  }

  // Monta um painel (grade nu × nv) a partir de f(i, j) → { p:[x,y,z], pin:bool }.
  // uvScale: metros por célula nos dois sentidos (a textura da malha usa metros).
  // slack: folga das cordas (fração do comprimento em repouso).
  // out: normal "para fora" do painel (lado de fora da caixa da rede).
  panel(nu, nv, f, du, dv, slack, out) {
    const start = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const r = f(i, j);
      this._p.push(r.p[0], r.p[1], r.p[2]);
      this._w.push(r.pin ? 0 : 1);
      this._uv.push(i * du, j * dv);
      this._po.push(...out);
      this.n++;
    }
    const at = (i, j) => start + j * (nu + 1) + i;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      // Vizinhos na grade (esquerda, direita, baixo, cima) para a normal rápida.
      this._nb.push(at(Math.max(i - 1, 0), j), at(Math.min(i + 1, nu), j), at(i, Math.max(j - 1, 0)), at(i, Math.min(j + 1, nv)));
      if (i < nu) this._c.push(at(i, j), at(i + 1, j), du * (1 + slack));
      if (j < nv) this._c.push(at(i, j), at(i, j + 1), dv * (1 + slack));
      if (i < nu && j < nv) {
        this._tri.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
        this._out.push(...out, ...out);
      }
    }
  }

  // Fecha a montagem: arrays tipados, prontos para o laço quente.
  finish(particleMass) {
    const n = this.n;
    this.x = new Float32Array(this._p);       // posição (é também o atributo de desenho)
    this.rest = new Float32Array(this._p);    // posição inicial (pinos e reinício)
    this.v = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.w = new Float32Array(n);
    for (let i = 0; i < n; i++) this.w[i] = this._w[i] / particleMass;
    this.uv = new Float32Array(this._uv);
    const nc = this._c.length / 3;
    this.ci = new Uint16Array(nc * 2);
    this.cr = new Float32Array(nc);
    for (let k = 0; k < nc; k++) {
      this.ci[k * 2] = this._c[k * 3]; this.ci[k * 2 + 1] = this._c[k * 3 + 1]; this.cr[k] = this._c[k * 3 + 2];
    }
    this.tri = this._tri;
    this.ti = new Uint16Array(this._tri);
    this.tout = new Int8Array(this._out);
    this.near = new Uint8Array(n);
    this.pout = new Float32Array(this._po);
    this.nb = new Uint16Array(this._nb);
    this.nc = nc;
    // Mobilidade 0..1 (zero nos pinos, máxima longe deles): quanto cada nó
    // balança no vento com a rede dormindo. Suavização simples pelas cordas.
    const mob = new Float32Array(n), acc = new Float32Array(n), deg = new Float32Array(n);
    for (let k = 0; k < nc; k++) { deg[this.ci[k * 2]]++; deg[this.ci[k * 2 + 1]]++; }
    for (let it = 0; it < 80; it++) {
      acc.fill(0);
      for (let k = 0; k < nc; k++) { const i = this.ci[k * 2], j = this.ci[k * 2 + 1]; acc[i] += mob[j]; acc[j] += mob[i]; }
      for (let i = 0; i < n; i++) mob[i] = this.w[i] === 0 ? 0 : acc[i] / deg[i] + 0.05;
    }
    let mx = 0;
    for (let i = 0; i < n; i++) mx = Math.max(mx, mob[i]);
    for (let i = 0; i < n; i++) mob[i] /= mx || 1;
    this.mob = mob;
    this._p = this._w = this._uv = this._c = this._tri = this._out = this._po = this._nb = null;
  }

  // Normais pelos vizinhos da grade (diferenças centrais): ~20x mais barato
  // que computeVertexNormals e no mesmo sentido do enrolamento dos triângulos.
  normals(out) {
    const x = this.x, nb = this.nb, n = this.n;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const l = nb[i * 4] * 3, r = nb[i * 4 + 1] * 3, d = nb[i * 4 + 2] * 3, u = nb[i * 4 + 3] * 3;
      const ax = x[r] - x[l], ay = x[r + 1] - x[l + 1], az = x[r + 2] - x[l + 2];
      const bx = x[u] - x[d], by = x[u + 1] - x[d + 1], bz = x[u + 2] - x[d + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const s = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      out[k] = nx * s; out[k + 1] = ny * s; out[k + 2] = nz * s;
    }
  }

  // Esfera contra a superfície (triângulos), de um lado só: side = +1 mantém a
  // esfera do lado de dentro da caixa, -1 do lado de fora. Testar triângulos (e
  // não só os nós) impede a bola de abrir caminho entre os fios; o lado fixo
  // impede que ela "atravesse" quando o tecido estica.
  // c = [x, y, z, ...]: centro (local). wb: massa inversa da esfera (0 = empurra
  // sem ceder). Devolve a correção da esfera em c[3..5] e o contato em c[6].
  sphere(c, R, wb, side) {
    const x = this.x, w = this.w, nr = this.near, n = this.n;
    const cx = c[0], cy = c[1], cz = c[2], M = R + 0.35, M2 = M * M;
    let any = false;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const dx = x[k] - cx, dy = x[k + 1] - cy, dz = x[k + 2] - cz;
      const f = dx * dx + dy * dy + dz * dz < M2 ? 1 : 0;
      nr[i] = f; if (f) any = true;
    }
    c[3] = c[4] = c[5] = 0; c[6] = 0;
    if (!any) return;
    const ti = this.ti, to = this.tout, nt = ti.length / 3;
    let px = cx, py = cy, pz = cz;
    for (let t = 0; t < nt; t++) {
      const a = ti[t * 3], b = ti[t * 3 + 1], d = ti[t * 3 + 2];
      if (!(nr[a] | nr[b] | nr[d])) continue;
      const ka = a * 3, kb = b * 3, kd = d * 3;
      const ax = x[ka], ay = x[ka + 1], az = x[ka + 2];
      const e1x = x[kb] - ax, e1y = x[kb + 1] - ay, e1z = x[kb + 2] - az;
      const e2x = x[kd] - ax, e2y = x[kd + 1] - ay, e2z = x[kd + 2] - az;
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-9) continue;
      // Normal orientada para fora da caixa e depois para o lado proibido.
      const o = (nx * to[t * 3] + ny * to[t * 3 + 1] + nz * to[t * 3 + 2]) < 0 ? -1 : 1;
      const sg = o * side / nl;
      nx *= sg; ny *= sg; nz *= sg;
      // Distância com sinal (positiva = já do lado proibido).
      const qx = px - ax, qy = py - ay, qz = pz - az;
      const sd = qx * nx + qy * ny + qz * nz;
      const C = sd + R;
      if (C <= 0 || sd > 0.45) continue; // longe, ou do outro lado demais para ser este
      // Baricêntricas da projeção no plano.
      const d00 = e1x * e1x + e1y * e1y + e1z * e1z, d01 = e1x * e2x + e1y * e2y + e1z * e2z, d11 = e2x * e2x + e2y * e2y + e2z * e2z;
      const d20 = qx * e1x + qy * e1y + qz * e1z, d21 = qx * e2x + qy * e2y + qz * e2z;
      const den = d00 * d11 - d01 * d01;
      if (den < 1e-12) continue;
      const v = (d11 * d20 - d01 * d21) / den, u = (d00 * d21 - d01 * d20) / den, s0 = 1 - u - v;
      const m = -0.08; // pequena sobra nas bordas: sem frestas entre triângulos
      if (s0 < m || u < m || v < m) continue;
      const b0 = Math.max(0, s0), b1 = Math.max(0, v), b2 = Math.max(0, u);
      const wa = w[a] * b0, wbv = w[b] * b1, wd = w[d] * b2;
      const den2 = wb + wa * b0 + wbv * b1 + wd * b2;
      if (den2 < 1e-9) continue;
      const lam = C / den2;
      // Tecido sai para o lado proibido; a esfera recua.
      x[ka] += nx * lam * wa; x[ka + 1] += ny * lam * wa; x[ka + 2] += nz * lam * wa;
      x[kb] += nx * lam * wbv; x[kb + 1] += ny * lam * wbv; x[kb + 2] += nz * lam * wbv;
      x[kd] += nx * lam * wd; x[kd + 1] += ny * lam * wd; x[kd + 2] += nz * lam * wd;
      px -= nx * lam * wb; py -= ny * lam * wb; pz -= nz * lam * wb;
      c[6] = 1;
    }
    c[3] = px - cx; c[4] = py - cy; c[5] = pz - cz;
  }

  reset() {
    this.x.set(this.rest);
    this.v.fill(0);
  }

  // Um passo: integra (gravidade + vento + amortecimento), resolve as cordas e
  // o chão, e recupera a velocidade. collide(x, w, h) resolve contatos externos
  // (a bola) entre as cordas e o fim do passo.
  step(h, iters, compliance, damping, wind, collide) {
    const n = this.n, x = this.x, v = this.v, p = this.prev, w = this.w;
    const damp = Math.exp(-damping * h), g = 9.81 * h;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
      if (w[i] === 0) continue;
      let vx = v[k] * damp, vy = (v[k + 1] - g) * damp, vz = v[k + 2] * damp;
      if (wind) { vx += wind[0] * h; vz += wind[2] * h; vy += wind[1] * h; }
      v[k] = vx; v[k + 1] = vy; v[k + 2] = vz;
      x[k] += vx * h; x[k + 1] += vy * h; x[k + 2] += vz * h;
    }
    const ci = this.ci, cr = this.cr, nc = this.nc;
    const a = compliance / (h * h);
    for (let it = 0; it < iters; it++) {
      // Alterna o sentido da varredura: o erro não escorre só para um lado.
      const fwd = (it & 1) === 0;
      for (let q = 0; q < nc; q++) {
        const c = fwd ? q : nc - 1 - q;
        const i = ci[c * 2], j = ci[c * 2 + 1];
        const wi = w[i], wj = w[j], ws = wi + wj;
        if (ws === 0) continue;
        const ki = i * 3, kj = j * 3;
        const dx = x[kj] - x[ki], dy = x[kj + 1] - x[ki + 1], dz = x[kj + 2] - x[ki + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        const r = cr[c];
        if (d2 <= r * r) continue; // corda frouxa: não empurra
        const d = Math.sqrt(d2);
        const s = (d - r) / ((ws + a) * d);
        x[ki] += dx * s * wi; x[ki + 1] += dy * s * wi; x[ki + 2] += dz * s * wi;
        x[kj] -= dx * s * wj; x[kj + 1] -= dy * s * wj; x[kj + 2] -= dz * s * wj;
      }
    }
    if (collide) collide(x, w, h);
    // Chão (com atrito) e velocidade nova; limite de velocidade como seguro
    // contra qualquer estouro numérico.
    const inv = 1 / h, VMAX = 30;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (w[i] === 0) continue;
      if (x[k + 1] < 0.012) {
        x[k + 1] = 0.012;
        x[k] = p[k] + (x[k] - p[k]) * 0.5; x[k + 2] = p[k + 2] + (x[k + 2] - p[k + 2]) * 0.5;
      }
      let vx = (x[k] - p[k]) * inv, vy = (x[k + 1] - p[k + 1]) * inv, vz = (x[k + 2] - p[k + 2]) * inv;
      const s2 = vx * vx + vy * vy + vz * vz;
      if (s2 > VMAX * VMAX) { const f = VMAX / Math.sqrt(s2); vx *= f; vy *= f; vz *= f; }
      v[k] = vx; v[k + 1] = vy; v[k + 2] = vz;
    }
  }

  // Maior velocidade ao quadrado (para saber se dá para dormir).
  maxSpeed2() {
    const v = this.v;
    let m = 0;
    for (let k = 0; k < v.length; k += 3) {
      const s = v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2];
      if (s > m) m = s;
    }
    return m;
  }

  // Algum número inválido? (verificação barata por amostragem + soma)
  bad() {
    let s = 0;
    const x = this.x;
    for (let k = 0; k < x.length; k += 7) s += x[k];
    return !Number.isFinite(s);
  }
}
