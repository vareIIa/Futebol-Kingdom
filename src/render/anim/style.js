// Estilo de cada jogador, sorteado uma vez por uma semente tirada do id: o jeito
// de correr (joelho alto ou passada rasteira, pés mais abertos), a postura (mais
// curvado ou ereto, quadril mais baixo) e os braços (balanço largo ou curto,
// cotovelo mais ou menos dobrado), mais o "peso" do corpo na camada de inércia.
// Valores neutros = 1 (multiplicadores) ou 0 (deslocamentos). A variação é
// pequena de propósito: dá para reconhecer o jogador sem parecer defeito.

function rng(seed) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

const WALKS = [
  { roll: 1, lean: 0, nod: 0, arms: 1, abd: 0, el: 0 },              // normal
  { roll: 2.2, lean: 0.03, nod: 0.04, arms: 1.25, abd: 0.06, el: 0.05 }, // gingado, peito aberto
  { roll: 0.3, lean: 0.02, nod: 0.02, arms: 0.45, abd: 0.02, el: 0.12 }, // ereto, braços quietos
  { roll: 1.3, lean: -0.07, nod: -0.1, arms: 0.8, abd: -0.02, el: -0.06 }, // largado, cabeça baixa
  { roll: 0.8, lean: -0.02, nod: 0.03, arms: 1.5, abd: 0.0, el: 0.1 }, // apressado, braço largo
];

export function makeStyle(id) {
  const r = rng(Math.imul(id + 1, 2654435761));
  const u = (a, b) => a + (b - a) * r();
  return {
    // passada
    lift: u(0.82, 1.18),       // altura do pé no balanço
    heel: u(0.8, 1.2),         // calcanhar subindo atrás (correndo)
    duty: u(-0.025, 0.025),    // fração do ciclo com o pé no chão
    width: u(-0.012, 0.018),   // pés mais abertos
    toeOut: u(0.02, 0.14),     // ponta do pé para fora
    bounce: u(0.8, 1.25),      // sobe e desce do quadril correndo
    // postura
    lean: u(-0.075, 0.05),     // tronco mais curvado (negativo) ou ereto
    crouch: u(-0.012, 0.018),  // quadril mais baixo
    headF: u(-0.08, 0.1),      // cabeça mais à frente
    twist: u(0.72, 1.35),      // giro de ombros a cada passo
    // braços
    swing: u(0.76, 1.26),
    elbow: u(-0.24, 0.26),
    carry: u(-0.07, 0.09),     // braços levados mais à frente
    abd: u(-0.04, 0.1),        // braços mais abertos
    hand: r() < 0.8 ? 1 : -1,  // braço que levanta para pedir a bola (1 = direito)
    // inércia: frequência (rigidez) e amortecimento das molas do tronco e dos braços
    stiff: u(0.8, 1.2),
    damp: u(0.85, 1.15),
    lag: u(0.85, 1.2),         // atraso das partes nos gestos
    // espera: preferência entre as variações
    idleBias: Math.floor(r() * 11),
    // chute (sorteados por último, para não mudar o resto do estilo de ninguém)
    kickAmp: u(0.9, 1.1),      // recuo e continuação maiores ou mais curtos
    kickArm: u(0.85, 1.2),     // braços no contrapeso
    kickLean: u(-0.05, 0.05),  // tronco por cima da bola (negativo) ou mais ereto
    // (sorteados depois do chute, pelo mesmo motivo)
    armIn: u(-0.05, 0.07),     // correndo, antebraços cruzando para dentro (positivo) ou soltos para fora
    sway: u(0.7, 1.35),        // ombros balançando de lado a cada passo
    chin: u(-0.05, 0.09),      // no pique, queixo mais baixo (positivo) ou erguido
    lean2: u(0.8, 1.25),       // quanto o corpo deita para dentro da curva
    idleHand: r(),             // mão das esperas
    // jeito de andar: ginga dos ombros, tronco, cabeça, balanço e abertura dos braços (offball.js)
    walk: WALKS[Math.floor(r() * WALKS.length)],
    pump: u(0.85, 1.2),        // energia dos gestos da comemoração
    asy: u(-0.14, 0.14),       // um braço balança mais que o outro (positivo = o direito)
  };
}
