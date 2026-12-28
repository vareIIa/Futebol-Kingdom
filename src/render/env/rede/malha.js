// Malha da rede: onde ficam os nós, que fios os ligam e onde ela é amarrada.
//
// Favo de hexágonos em pé (dois fios verticais, quatro inclinados), guardado como uma
// parede de tijolos: linhas de nós em zigue-zague, ligadas uma sim, uma não à linha de
// baixo. Duas peças: o teto (do travessão à barra de trás) e uma cinta que desce até o
// chão, da trave ao fundo e à outra trave, sem emenda nas quinas. A última linha do teto é
// a primeira da cinta; nas laterais as duas são costuradas ao longo do tubo.
//
// Medidas do gol, iguais para os dois lados: d = quanto o ponto está atrás da linha do
// gol, y = altura, z = lado. O desenho espelha o gol da esquerda. O tamanho dele (G) vem do
// campo (data/campos.js): medidas(campo).

export const POSTE = 0.06;             // raio da trave e do travessão (igual à simulação)
export const TUBO = 0.022;             // raio dos suportes de trás
export const CHAO = 0.012;             // altura do fio deitado na grama
// HL: linha do gol · GHW, GH: a boca · Z, D: centro das traves e dos suportes · volta: o que há atrás.
export const medidas = (c) => ({ HL: c.halfLength, GHW: c.goalHalfWidth, GH: c.goalHeight, Z: c.goalHalfWidth + POSTE, D: c.goalDepth, volta: c.volta });

const PRESA = POSTE + 0.006;           // a rede prende atrás da trave, não no centro dela
const MASSA = 0.55;                    // kg por metro quadrado de rede
const ESTICA = 0.955;                  // fio do teto mais curto: amarrado esticado, a barriga fica rasa
const BARRA = 9;                       // peso dos nós da barra de baixo (vezes um nó comum)
export const TETO = 0, FUNDO = 1, LADO_A = 2, LADO_B = 3;

// a: lado do hexágono (m). Devolve listas prontas para o cálculo (cloth.js) e o desenho.
export function montaMalha(a, { GH, Z, D }) {
  const ACIMA = GH + TUBO; // passa por cima dos tubos de trás
  const sx = a * Math.sqrt(3) / 2, sy = 1.5 * a, multiplo = (v, m) => Math.round(v / m) * m;
  // Pano um pouco maior que o vão: é a folga que faz a rede pender entre as amarras.
  const Kb = multiplo(2 * Z * 1.025 / sx, 4), Ks = multiplo((D + TUBO - PRESA) * 1.03 / sx, 2), Kt = Kb + 2 * Ks;
  // (O teto é curto: quem dá a barriga dele é a folga de lado, que alonga os hexágonos.)
  const Rt = multiplo((D + TUBO - PRESA) * 0.97 / sy, 2), desce = sy * 0.985, Rv = Math.ceil((GH + 0.1) / desce);
  const nTeto = Rt * (Kb + 1), n = nTeto + (Rv + 1) * (Kt + 1);
  const x = new Float32Array(n * 3), w = new Float32Array(n), cod = new Float32Array(n), barra = new Uint8Array(n);
  const F = [];      // fios: nó, nó, comprimento, grossura do cordão (0 comum, 1 borda, 2 barra)
  const amarras = []; // [d, y, z, tubo] para desenhar as presilhas
  // Nó da linha r (0 no travessão) e coluna k (0 e Kb nas quinas; fora disso, laterais).
  const no = (r, k) => (r < Rt ? r * (Kb + 1) + k : nTeto + (r - Rt) * (Kt + 1) + k + Ks);
  const bico = (r, k) => ((r + k) & 1) === 1; // nó ligado ao de cima (os outros, ao de baixo)
  const m = MASSA * (3 * Math.sqrt(3) / 4) * a * a;
  const poe = (i, p, solto, painel, mob) => {
    x[i * 3] = p[0]; x[i * 3 + 1] = p[1]; x[i * 3 + 2] = p[2];
    w[i] = solto ? 1 / m : 0; cod[i] = painel + (solto ? 0.9 * Math.min(1, Math.max(0, mob)) : 0);
  };
  const aCada4 = (r, k) => bico(r, k) && ((k - ((r & 1) ? 0 : 1)) & 3) === 0;

  for (let r = 0; r < Rt; r++) for (let k = 0; k <= Kb; k++) {
    const u = k / Kb, v = r / Rt, borda = k === 0 || k === Kb;
    const preso = r === 0 ? borda || aCada4(r, k) : borda && (r & 1) === 0;
    const d = PRESA + (D + TUBO - PRESA) * v, meia = Z + TUBO * v, y = GH + 0.02 + (ACIMA - GH - 0.02) * v;
    poe(no(r, k), [d + (preso ? 0 : bico(r, k) ? -a / 4 : a / 4), y - (preso ? 0 : 0.12 * Math.sin(Math.PI * v) * Math.min(1, 4 * u, 4 - 4 * u)), (2 * u - 1) * meia],
      !preso, TETO, Math.sin(Math.PI * v) * Math.min(1, 6 * u, 6 - 6 * u));
    if (preso) amarras.push([r === 0 ? 0 : d, r === 0 ? GH : GH, r === 0 ? (2 * u - 1) * meia : Math.sign(u - 0.5) * Z, r === 0 ? 'travessao' : 'teto']);
  }
  for (let q = 0; q <= Rv; q++) for (let c = 0; c <= Kt; c++) {
    const r = Rt + q, k = c - Ks, lado = k < 0 ? -1 : k > Kb ? 1 : 0;
    const l = lado < 0 ? c / Ks : lado > 0 ? (Kt - c) / Ks : 1; // laterais: 0 na trave, 1 na quina
    let d = PRESA + (D + TUBO - PRESA) * l, z = lado ? lado * (Z + TUBO * l) : (2 * k / Kb - 1) * (Z + TUBO), y = ACIMA - q * desce;
    const canto = k === 0 || k === Kb, trave = c === 0 || c === Kt;
    const preso = y > 0.05 && (canto || trave ? (q & 1) === 0 : q === 0 && aCada4(r, k));
    if (!preso) y += bico(r, k) ? a / 4 : -a / 4;
    if (y < CHAO) { // sobra de pano: deita na grama para fora do gol
      const e = CHAO - y; y = CHAO;
      if (!lado) d += e; if (lado || canto) z += e * (lado || Math.sign(k - 1));
    }
    const meio = lado ? Math.sin(Math.PI * Math.min(l, 1)) : Math.min(1, k * sx / 1.1, (Kb - k) * sx / 1.1);
    poe(no(r, k), [d, y, z], !preso, lado < 0 ? LADO_A : lado > 0 ? LADO_B : FUNDO, meio * Math.sin(Math.PI * Math.min(1, Math.max(0, y / GH))));
    if (q === Rv) { barra[no(r, k)] = 1; if (!preso) w[no(r, k)] /= BARRA; }
    if (preso) amarras.push([trave ? 0 : d - (canto || !lado ? TUBO : 0), trave || canto ? y : GH, trave ? Math.sign(z) * Z : canto || lado ? Math.sign(z) * Z : z, trave ? 'trave' : canto ? 'montante' : lado ? 'teto' : 'barra']);
  }

  const R = Rt + Rv;
  for (let r = 0; r <= R; r++) {
    const k0 = r < Rt ? 0 : -Ks, k1 = r < Rt ? Kb : Kb + Ks, l = r < Rt ? a * ESTICA : a;
    for (let k = k0; k <= k1; k++) {
      if (k < k1) F.push([no(r, k), no(r, k + 1), l, r === R ? 2 : 0]);
      if (r < R && !bico(r, k)) F.push([no(r, k), no(r + 1, k), l, r >= Rt && (k === k0 || k === k1) ? 1 : 0]);
      // Cordão da borda: junto da trave e, pelos bicos, ao longo do travessão.
      if (r >= Rt && r < R && (k === k0 || k === k1) && bico(r, k)) F.push([no(r, k), no(r + 1, k), 2 * a, 1]);
      if (r === 0 && k > 0 && k + 2 < k1 && bico(r, k)) F.push([no(r, k), no(r, k + 2), 2 * sx, 1]);
    }
  }
  // Costura do teto com as laterais, ao longo dos tubos.
  for (let r = 1; r < Rt; r += 2) for (const e of [0, 1]) {
    const c = Math.round(Ks * r / Rt);
    F.push([no(r, e ? Kb : 0), no(Rt, e ? Kb + Ks - c : c - Ks), 0.055, 0]);
  }

  const nf = F.length, ij = new Uint16Array(nf * 2), comp = new Float32Array(nf), grosso = new Uint8Array(nf);
  const viz = new Int32Array(n * 6).fill(-1), g = new Uint8Array(n);
  // Fios seguidos dividem um nó, e o processador teria de esperar a conta de um para fazer
  // a do outro: a lista sai intercalada em quatro trechos distantes.
  const c = Math.ceil(nf / 4), ordem = F.map((_, f) => [Math.floor(f / c), f % c, f]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  ordem.forEach(([, , de], f) => {
    const [i, j, L, e] = F[de];
    ij[f * 2] = i; ij[f * 2 + 1] = j; comp[f] = L; grosso[f] = e;
    viz[i * 6 + g[i]++] = f; viz[j * 6 + g[j]++] = f;
  });
  return { a, n, nf, x, w, cod, barra, ij, comp, grosso, viz, amarras };
}
