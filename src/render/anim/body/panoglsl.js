// Sombreadores do tecido (pano.js): cada ponto da grade é um pixel. Um desenho por
// passo, com um retângulo instanciado por peça de roupa de cada boneco.
//
// Entradas de cada retângulo: aPeca = canto (x, y), colunas (em volta, fechada) e linhas
// (da presa à solta); aTempo = linha do boneco em tPose, duração do passo, razão entre este
// passo e o do quadro anterior, começo (1 = parte com a velocidade do corpo, 2 = da pose).

import { PECAS } from './pecas.js';

// Ossos que vestem alguma roupa, na ordem em que vão em tPose (4 pontos cada). Depois deles,
// as cápsulas das coxas (agora e no quadro anterior), o "para cima" do corpo (w: quanto ele está
// abrigado do vento, como no banco do kart) e a velocidade dele.
export const OSSOS = ['body', 'waist', 'lomb', 'meio', 'spine', 'clavL', 'clavR', 'dltL', 'dltR', 'shL', 'shR', 'elhL', 'elhR', 'elL', 'elR', 'haL', 'haR',
  'hiphL', 'hiphR', 'hipL', 'hipR', 'knhL', 'knhR', 'knL', 'knR'];
export const CAP = OSSOS.length * 4, CIMA = CAP + 8, LARGO = CAP + 12;

export const VERT = /* glsl */`
precision highp float; precision highp int;
layout(location = 0) in vec2 position; layout(location = 1) in vec4 aPeca; layout(location = 2) in vec4 aTempo;
uniform vec2 uTam; uniform vec4 uMargem;
flat out ivec4 vPeca; flat out vec4 vTempo;
void main() {
  vPeca = ivec4(aPeca); vTempo = aTempo;
  vec2 p = (aPeca.xy + uMargem.xy + position * (aPeca.zw + uMargem.zw)) / uTam;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BASE = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
flat in ivec4 vPeca; flat in vec4 vTempo;
ivec2 L; // coluna e linha dentro da peça
int volta(int u) { return (u + vPeca.z) % vPeca.z; } // (só com inteiros: em algumas placas 48.0 / 48.0 dá 0,99999)
void aqui() { L = ivec2(gl_FragCoord.xy) - vPeca.xy; L = ivec2(volta(L.x), clamp(L.y, 0, vPeca.w - 1)); }
ivec2 em(int du, int dv) { return vPeca.xy + ivec2(volta(L.x + du), L.y + dv); }
vec4 le(sampler2D t, ivec2 c) { return texelFetch(t, c, 0); }
`;

// Onde o ponto estaria se a roupa fosse presa ao corpo (pele do esqueleto), e a normal.
export const ALVO = BASE + /* glsl */`
uniform sampler2D tRepouso, tNormal, tOsso, tPeso, tPose;
layout(location = 0) out vec4 oT; layout(location = 1) out vec4 oN;
mat4 osso(float i) { int x = int(i) * 4, y = int(vTempo.x); return mat4(le(tPose, ivec2(x, y)), le(tPose, ivec2(x + 1, y)), le(tPose, ivec2(x + 2, y)), le(tPose, ivec2(x + 3, y))); }
void main() {
  aqui(); ivec2 c = em(0, 0);
  vec4 r = le(tRepouso, c), n = le(tNormal, c), i = le(tOsso, c), w = le(tPeso, c);
  mat4 M = osso(i.x) * w.x;
  if (w.y > 0.0) M += osso(i.y) * w.y;
  if (w.z > 0.0) M += osso(i.z) * w.z;
  if (w.w > 0.0) M += osso(i.w) * w.w;
  oT = vec4((M * vec4(r.xyz, 1.0)).xyz, r.w); // w: quanto pode se afastar do alvo
  oN = vec4(normalize(mat3(M) * n.xyz), n.w); // w: quanto pode entrar para o corpo
}`;

export const COPIA = BASE + /* glsl */`
uniform sampler2D tDe; layout(location = 0) out vec4 o;
void main() { aqui(); o = le(tDe, em(0, 0)); }`;

// Um passo de movimento: inércia, freio em relação ao corpo, ar e peso.
export const INTEGRA = BASE + /* glsl */`
uniform sampler2D tX, tX0, tT0, tT1, tN1, tPose;
uniform vec2 uParte; uniform vec3 uVento; uniform vec4 uAr; uniform float uPeso, uCola, uTempo, uPrimeiro; uniform vec2 uCalma; // uCalma: quanto sobra, por passo, do movimento miúdo; até que velocidade ele é miúdo (m/s)
// uAr: freio por segundo, ar de frente (por metro), ar de lado (por segundo), quanto do ar passa para trás do corpo
layout(location = 0) out vec4 o;
void main() {
  aqui(); ivec2 c = em(0, 0);
  vec4 T0 = le(tT0, c), T1 = le(tT1, c), N1 = le(tN1, c);
  vec3 T = mix(T0.xyz, T1.xyz, uParte.y), dB = (T1.xyz - T0.xyz) * (uParte.y - uParte.x);
  if (T1.w <= 0.0) { o = vec4(T, 0.0); return; } // preso ao corpo
  float modo = vTempo.w * uPrimeiro;
  if (modo > 1.5) { o = vec4(T, 1.0); return; }
  float h = vTempo.y; vec4 X = le(tX, c); vec3 x = X.xyz, d = modo > 0.5 ? dB : (x - le(tX0, c).xyz) * mix(1.0, vTempo.z, uPrimeiro);
  vec3 rel = (d - dB) * exp(-uAr.x * h);
  // O empurrão de quem encosta não vira velocidade (o pano quicaria no corpo), e movimento
  // miúdo morre no próprio tecido: parado, nenhum ponto fica tremendo.
  if (X.w > 1.5) rel -= N1.xyz * (0.9 * max(0.0, dot(rel, N1.xyz)));
  rel *= mix(uCalma.x, 1.0, smoothstep(0.0, uCalma.y * h, length(rel)));
  d = dB + rel;
  // Vela: o ar empurra pela normal do pano. É o que cola a camisa no peito e a enche nas costas.
  int up = L.y > 0 ? -1 : 0, dn = L.y < vPeca.w - 1 ? 1 : 0;
  vec3 n = cross(le(tX, em(1, 0)).xyz - le(tX, em(-1, 0)).xyz, le(tX, em(0, dn)).xyz - le(tX, em(0, up)).xyz);
  n /= max(length(n), 1e-9);
  vec3 va = d / h - uVento; if (vTempo.w > 1.5) va += le(tPose, ivec2(${CIMA + 1}, int(vTempo.x))).xyz; // (assentando na pose: com o ar da corrida)
  va = mix(va, rel / h, le(tPose, ivec2(${CIMA}, int(vTempo.x))).w);
  float sv = length(va);
  // Ar mexido em volta de quem corre: é o tremular da barra.
  vec3 q = x * 9.0 + vec3(0.0, 0.0, vTempo.x * 3.7);
  va -= sv * 0.22 * vec3(sin(q.y * 1.3 + uTempo * 17.0) * sin(q.z + uTempo * 11.0), 0.4 * sin(q.x + uTempo * 13.0), sin(q.x * 0.8 - uTempo * 15.0) * sin(q.y + uTempo * 9.0));
  float vn = dot(va, n), k = dot(va, N1.xyz) > 0.0 ? 1.0 : uAr.w;
  d -= n * (vn * h * min(0.9, (uAr.y * k * abs(vn) + uAr.z) * h));
  d.y -= uPeso * h * h;
  // Pendurado no peito, o pano cai para junto do corpo: a largura que sobra vira prega em pé.
  d -= N1.xyz * (uCola * smoothstep(0.0, 0.05, T1.w) * h * h);
  // Nada anda mais que 4 cm por passo além do corpo (quadro longo, pose que salta).
  vec3 r = d - dB; float l = length(r); if (l > 0.04) d = dB + r * (0.04 / l);
  o = vec4(x + d, 1.0);
}`;

// Uma volta das ligações (Jacobi) e do contato com o corpo.
const { camisa: PCA, pernaL: PEL, pernaR: PER } = PECAS;
export const LIGA = BASE + /* glsl */`
const ivec2 PC = ivec2(${PCA.x}, ${PCA.y}), PL = ivec2(${PEL.x}, ${PEL.y}), PR = ivec2(${PER.x}, ${PER.y}); // cantos da camisa e das pernas do calção no bloco
const int NC = ${PEL.c}, NL = ${PEL.l}, ABA = ${Math.floor(PEL.c * 0.375)}; // colunas e linhas de uma perna; colunas de cada lado da de fora até a costura
const ivec2 VIZ[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
uniform sampler2D tA, tX0, tT0, tT1, tN1, tLado, tPose, tTira;
uniform vec2 uParte; uniform vec4 uRig; // uRig: estica, encolhe, cisalha, dobra
uniform float uPasso, uAtrito; uniform vec3 uReto; // uReto: quão reto o pano quer ficar, em volta e ao comprido (1 = nenhuma dobra); quanto uma linha desce, ao menos, da outra
layout(location = 0) out vec4 o;
vec3 S = vec3(0.0); float Q = 0.0; vec3 P;
void liga(ivec2 c, float l0, float kE, float kC) {
  vec4 q = le(tA, c); vec3 d = q.xyz - P; float l = max(length(d), 1e-6), e = (l - l0) / l, k = e > 0.0 ? kE : kC;
  S += d * (e * k * (q.w > 0.5 ? 0.5 : 1.0)); Q += k;
}
void abre(ivec2 c, float l0, float k) { // só empurra: o pano resiste a dobrar em bico
  vec4 q = le(tA, c); vec3 d = q.xyz - P; float l = max(length(d), 1e-6);
  if (l < l0) { S += d * ((l - l0) / l * k * (q.w > 0.5 ? 0.5 : 1.0)); Q += k; }
}
void main() {
  aqui(); ivec2 c = em(0, 0);
  vec4 a = le(tA, c); P = a.xyz;
  if (a.w < 0.5) { o = a; return; }
  bool up = L.y > 0, dn = L.y < vPeca.w - 1, up2 = L.y > 1, dn2 = L.y < vPeca.w - 2;
  vec4 r0 = le(tLado, c), rl = le(tLado, em(-1, 0));
  liga(em(1, 0), r0.x, uRig.x, uRig.y); liga(em(-1, 0), rl.x, uRig.x, uRig.y);
  abre(em(2, 0), (r0.x + le(tLado, em(1, 0)).x) * uReto.x, uRig.w); abre(em(-2, 0), (rl.x + le(tLado, em(-2, 0)).x) * uReto.x, uRig.w);
  if (dn) { liga(em(0, 1), r0.y, uRig.x, uRig.y); liga(em(1, 1), r0.z, uRig.z, uRig.z * 0.5); liga(em(-1, 1), rl.w, uRig.z, uRig.z * 0.5); }
  if (up) {
    vec4 ru = le(tLado, em(0, -1));
    liga(em(0, -1), ru.y, uRig.x, uRig.y); liga(em(-1, -1), le(tLado, em(-1, -1)).z, uRig.z, uRig.z * 0.5); liga(em(1, -1), ru.w, uRig.z, uRig.z * 0.5);
    if (up2) abre(em(0, -2), (ru.y + le(tLado, em(0, -2)).y) * uReto.y, uRig.w);
  }
  if (dn2) abre(em(0, 2), (r0.y + le(tLado, em(0, 1)).y) * uReto.y, uRig.w);
  // Empurrado pela coxa, o pano faz bojo; não volta por cima de si mesmo.
  {
    vec3 e = normalize(le(tT1, em(0, dn ? 1 : 0)).xyz - le(tT1, em(0, up ? -1 : 0)).xyz);
    if (up) { vec4 q = le(tA, em(0, -1)); float f = le(tLado, em(0, -1)).y * uReto.z - dot(P - q.xyz, e); if (f > 0.0) { S += e * (f * (q.w > 0.5 ? 0.5 : 1.0)); Q += 1.0; } }
    if (dn) { float f = r0.y * uReto.z - dot(le(tA, em(0, 1)).xyz - P, e); if (f > 0.0) { S -= e * (f * 0.5); Q += 1.0; } }
  }
  vec3 p = P + S * (uPasso / max(Q, 1.0));

  vec4 T1 = le(tT1, c), t0 = le(tT0, c), N1 = le(tN1, c), tira = le(tTira, c);
  vec3 T = mix(t0.xyz, T1.xyz, uParte.y), dB = (T1.xyz - t0.xyz) * (uParte.y - uParte.x), nc = vec3(0.0); float toca = 0.0;
  // Tirante: a coluna não pende além do próprio comprimento desde a linha presa.
  if (tira.x > 0.0) {
    ivec2 ct = vPeca.xy + ivec2(L.x, 0); vec3 topo = mix(le(tT0, ct).xyz, le(tT1, ct).xyz, uParte.y), d = p - topo; float l = length(d);
    if (l > tira.x) p = topo + d * (tira.x / l);
  }
  // Coxas (cápsulas que afinam até o joelho): o pano sai por fora, e na coxa levantada, por cima.
  int y = int(vTempo.x); vec3 eixo[2];
  if (tira.y > 0.0) for (int i = 0; i < 2; i++) {
    int x = ${CAP} + i * 2;
    vec4 A = mix(le(tPose, ivec2(x + 4, y)), le(tPose, ivec2(x, y)), uParte.y), B = mix(le(tPose, ivec2(x + 5, y)), le(tPose, ivec2(x + 1, y)), uParte.y);
    vec3 ab = B.xyz - A.xyz; float t = clamp(dot(p - A.xyz, ab) / dot(ab, ab), 0.0, 1.0), R = mix(A.w, B.w, t) + tira.y * mix(0.62, 1.0, smoothstep(0.0, 0.3, t));
    vec3 q = p - A.xyz - ab * t; float l = length(q); eixo[i] = A.xyz + ab * t;
    if (l < R) {
      vec3 n = l > 1e-4 ? q / l : N1.xyz;
      if (tira.z > 0.0) { // camisa: sai pelo seu lado do corpo (a frente, por cima da coxa que sobe), nunca pelo outro
        vec3 u = N1.xyz + 0.5 * le(tPose, ivec2(${CIMA}, y)).xyz; u -= ab * (dot(u, ab) / dot(ab, ab)); float lu = length(u);
        if (lu > 0.15) { u /= lu; float b = dot(n, u); if (b < 0.35) n = normalize(n + u * (0.35 - b) * smoothstep(0.15, 0.5, lu)); }
      }
      p = A.xyz + ab * t + n * R; nc = n; toca = 1.0;
    }
  }
  // Onde as coxas se encostam, as duas pernas do calção param no meio delas, sem se cruzar.
  if (tira.w < 0.0) {
    vec3 e = eixo[1] - eixo[0]; float s = tira.w < -1.5 ? 1.0 : -1.0; e /= max(length(e), 1e-4);
    float f = 0.0015 - s * dot(p - 0.5 * (eixo[0] + eixo[1]), e);
    if (f > 0.0) { p += e * (s * f * (s > 0.0 ? -2.0 - tira.w : -tira.w) * (1.0 - smoothstep(0.02, 0.05, f))); nc = e * s; toca = 1.0; }
  }
  // Camisa por fora do calção: pano contra pano. O ponto do calção que está por baixo muda com a
  // perna que sobe e a cintura que gira: anda pela grade dele, a partir do da pose parada, até o
  // mais perto. Só vale o lado de fora das pernas (de dentro, a camisa seria puxada para o meio).
  if (tira.w > 0.5) {
    int q = int(tira.w) - 1; ivec2 b = ivec2(q % 128, q / 128); bool dir = b.x >= PR.x;
    ivec2 k = b - (dir ? PR : PL), o0 = vPeca.xy - PC + (dir ? PR : PL); int fora = dir ? NC : NC + NC / 2;
    k.x = (k.x - fora + 2 * NC + NC / 2) % NC - NC / 2;
    vec3 d = p - le(tA, o0 + ivec2((k.x + fora) % NC, k.y)).xyz; float perto = dot(d, d);
    for (int s = 4; s > 0; s /= 2) {
      ivec2 m = k;
      for (int i = 0; i < 4; i++) {
        ivec2 z = ivec2(clamp(k.x + VIZ[i].x * s, -ABA, ABA), clamp(k.y + VIZ[i].y * s, 0, NL - 1));
        vec3 e = p - le(tA, o0 + ivec2((z.x + fora) % NC, z.y)).xyz; float r = dot(e, e);
        if (r < perto) { perto = r; d = e; m = z; }
      }
      k = m;
    }
    vec3 n = le(tN1, o0 + ivec2((k.x + fora) % NC, k.y)).xyz; float a1 = dot(d, n), f = 0.008 - a1;
    // (Longe do calção, por cima do cós ou fundo demais, solta aos poucos: de uma vez, o ponto tremeria.)
    // (Assentando, no começo, vale fundo: o calção nasce mais aberto que a camisa.)
    float forca = (1.0 - smoothstep(0.0003, 0.0011, perto - a1 * a1)) * (vTempo.w > 1.5 ? 1.0 - smoothstep(0.16, 0.20, f) : 1.0 - smoothstep(0.045, 0.075, f));
    if (f > 0.0 && forca > 0.0) { p += n * (f * forca); nc = n; toca = 1.0; }
  }
  // Perto do alvo: folga máxima (macia, sem parede) e o corpo por dentro.
  vec3 r = p - T; float l = length(r), m = T1.w;
  if (l > m * 0.6) r *= m * (0.6 + 0.4 * (1.0 - exp(-(l - 0.6 * m) / (0.4 * m)))) / l;
  float b = dot(r, N1.xyz);
  if (b < -N1.w) { r += N1.xyz * (-N1.w - b); nc = N1.xyz; toca = 1.0; }
  p = T + r;
  p.y = max(p.y, 0.032); // (deitado, o pano fica por cima das folhas da grama)
  // Atrito: onde toca, o pano vai com o corpo.
  if (toca > 0.0 && uAtrito > 0.0) { vec3 s = p - le(tX0, c).xyz - dB; s -= nc * dot(s, nc); p -= s * uAtrito; }
  o = vec4(p, 1.0 + toca); // (w: 0 preso, 1 solto, 2 encostado)
}`;

// Resultado para o desenho: quanto cada ponto saiu do alvo e quanto pano sobra ali (é onde
// nascem as pregas finas); quanto a normal mudou e o fundo das dobras (positivo no vale).
// Vai em meia precisão, com filtro.
export const PUBLICA = BASE + /* glsl */`
uniform sampler2D tX, tT1, tN1, tLado;
layout(location = 0) out vec4 oD; layout(location = 1) out vec4 oE;
void main() {
  aqui(); ivec2 c = em(0, 0), l = em(-1, 0), r = em(1, 0), u = em(0, L.y > 0 ? -1 : 0), d = em(0, L.y < vPeca.w - 1 ? 1 : 0);
  vec3 xu = le(tX, r).xyz - le(tX, l).xyz, xv = le(tX, d).xyz - le(tX, u).xyz, tu = le(tT1, r).xyz - le(tT1, l).xyz, tv = le(tT1, d).xyz - le(tT1, u).xyz;
  vec3 nx = normalize(cross(xu, xv) + 1e-9), nt = normalize(cross(tu, tv) + 1e-9), n = le(tN1, c).xyz;
  if (dot(nt, n) < 0.0) { nt = -nt; nx = -nx; }
  vec3 x = le(tX, c).xyz; float ru = le(tLado, c).x + le(tLado, l).x, rv = (L.y > 0 ? le(tLado, u).y : 0.0) + (d == c ? 0.0 : le(tLado, c).y);
  float sobra = clamp(1.0 - min(length(xu) / ru, length(xv) / rv), 0.0, 1.0);
  vec3 m = le(tX, em(-2, 0)).xyz + le(tX, em(2, 0)).xyz - 2.0 * x, q = vec3(0.0);
  if (L.y > 1 && L.y < vPeca.w - 2) q = le(tX, em(0, -2)).xyz + le(tX, em(0, 2)).xyz - 2.0 * x;
  oD = vec4(x - le(tT1, c).xyz, sobra);
  oE = vec4(nx - nt, (dot(m, nx) + dot(q, nx)) / (ru + rv));
}`;

// ---------- no desenho do boneco (sombreador.js) ----------
// A malha segue presa ao esqueleto; quem é pano soma o que a grade andou.
export const PANO_LE = /* glsl */`
vec4 panoLe(highp sampler2D t, vec2 p) { // curva suave por 4 × 4 pontos, em quatro leituras
  vec2 q = p - 0.5, i = floor(q), f = q - i, f2 = f * f, f3 = f2 * f, e = 1.0 - f;
  vec2 w0 = e * e * e / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, g0 = w0 + w1, g1 = 1.0 - g0;
  vec2 h0 = (i - 0.5 + w1 / g0) * uPanoT, h1 = (i + 1.5 + w3 / g1) * uPanoT;
  return (textureLod(t, h0, 0.0) * g0.x + textureLod(t, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y + (textureLod(t, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(t, h1, 0.0) * g1.x) * g1.y;
}
`;
export const PANO_VERT_PARS = /* glsl */`
attribute vec4 pano; // ponto na grade do bloco do boneco; lado do pano vezes quanto ele segue a grade (0 = não é pano); recuo na profundidade
uniform highp sampler2D uPanoD; uniform vec3 uPanoB; uniform vec2 uPanoT; // uPanoB: canto do bloco, ligado
varying vec3 vPano; varying vec2 vSobra; // vSobra: pano que sobra; quanto as pregas finas aparecem (somem junto da linha presa)
` + PANO_LE;
export const PANO_VERT = /* glsl */`
  vPano = vec3(uPanoB.xy + pano.xy, pano.z * uPanoB.z);
  vSobra = vec2(0.0);
  if (vPano.z != 0.0) { vec4 d = panoLe(uPanoD, vPano.xy); transformed += mat3(bindMatrixInverse) * d.xyz * abs(vPano.z); vSobra = vec2(d.w, smoothstep(1.5, 7.0, pano.y)); }
`;
