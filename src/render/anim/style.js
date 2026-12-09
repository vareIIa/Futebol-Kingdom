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
    lean: u(-0.05, 0.035),     // tronco mais curvado (negativo) ou ereto
    crouch: u(-0.012, 0.018),  // quadril mais baixo
    headF: u(-0.06, 0.08),     // cabeça mais à frente
    twist: u(0.8, 1.25),       // giro de ombros a cada passo
    // braços
    swing: u(0.8, 1.2),
    elbow: u(-0.15, 0.2),
    carry: u(-0.03, 0.06),     // braços levados mais à frente
    abd: u(-0.03, 0.06),       // braços mais abertos
    hand: r() < 0.8 ? 1 : -1,  // braço que levanta para pedir a bola (1 = direito)
    // inércia: frequência (rigidez) e amortecimento das molas do tronco e dos braços
    stiff: u(0.85, 1.15),
    damp: u(0.85, 1.15),
    lag: u(0.85, 1.2),         // atraso das partes nos gestos
    // espera: preferência entre as variações
    idleBias: Math.floor(r() * 5),
    // chute (sorteados por último, para não mudar o resto do estilo de ninguém)
    kickAmp: u(0.9, 1.1),      // recuo e continuação maiores ou mais curtos
    kickArm: u(0.85, 1.2),     // braços no contrapeso
    kickLean: u(-0.05, 0.05),  // tronco por cima da bola (negativo) ou mais ereto
  };
}
