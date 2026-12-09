// Times inventados. Nomes, cores e notas são próprios do jogo: nada aqui
// imita clube, escudo ou uniforme real.
//
// kit: camisa, calção, meião e camisa do goleiro (hexadecimal).
// alt: segundo uniforme, usado pelo visitante quando as camisas se confundem.
// ratings: 0 a 100; a simulação decide como cada nota pesa.

export const TEAM_DB = [
  {
    id: 'mare', name: 'Maré Alta', short: 'MAR', formation: '4-3-3',
    kit: { shirt: 0x14a3a0, shorts: 0x0f1e2e, socks: 0x14a3a0, gk: 0xf2c230 },
    alt: { shirt: 0xf2f4f7, shorts: 0x14a3a0, socks: 0xf2f4f7, gk: 0xf2c230 },
    ratings: { attack: 78, midfield: 74, defense: 70, pace: 82 },
  },
  {
    id: 'trovao', name: 'Vale do Trovão', short: 'TRO', formation: '4-4-2',
    kit: { shirt: 0x6a3fc8, shorts: 0xeeeef4, socks: 0x6a3fc8, gk: 0x9be03a },
    alt: { shirt: 0xe9e3d0, shorts: 0x6a3fc8, socks: 0xe9e3d0, gk: 0x9be03a },
    ratings: { attack: 72, midfield: 80, defense: 76, pace: 70 },
  },
  {
    id: 'cactos', name: 'Cactos do Norte', short: 'CAC', formation: '3-5-2',
    kit: { shirt: 0x8fd12e, shorts: 0x1d3a1f, socks: 0x8fd12e, gk: 0xd6408a },
    alt: { shirt: 0x22262e, shorts: 0x8fd12e, socks: 0x22262e, gk: 0xd6408a },
    ratings: { attack: 80, midfield: 70, defense: 64, pace: 86 },
  },
  {
    id: 'farol', name: 'Farol da Barra Nova', short: 'FAR', formation: '4-4-2',
    kit: { shirt: 0xff6b4a, shorts: 0x2a1c1c, socks: 0xf4f1ec, gk: 0x2fb4e8 },
    alt: { shirt: 0x1c2a4a, shorts: 0xff6b4a, socks: 0x1c2a4a, gk: 0x2fb4e8 },
    ratings: { attack: 70, midfield: 72, defense: 82, pace: 68 },
  },
  {
    id: 'geada', name: 'Geada Serrana', short: 'GEA', formation: '4-3-3',
    kit: { shirt: 0x9fd4f2, shorts: 0xf4f6fa, socks: 0x9fd4f2, gk: 0xff7a1a },
    alt: { shirt: 0x2c3e66, shorts: 0x9fd4f2, socks: 0x2c3e66, gk: 0xff7a1a },
    ratings: { attack: 76, midfield: 78, defense: 72, pace: 74 },
  },
  {
    id: 'carvao', name: 'Carvoeiros', short: 'CRV', formation: '3-5-2',
    kit: { shirt: 0x2a2d34, shorts: 0x2a2d34, socks: 0xd8a72b, gk: 0x46d17a },
    alt: { shirt: 0xd8a72b, shorts: 0x2a2d34, socks: 0xd8a72b, gk: 0x46d17a },
    ratings: { attack: 74, midfield: 76, defense: 80, pace: 66 },
  },
  {
    id: 'ipe', name: 'Flor de Ipê', short: 'IPE', formation: '4-3-3',
    kit: { shirt: 0xe0479a, shorts: 0x2b1630, socks: 0xe0479a, gk: 0x3ad1c6 },
    alt: { shirt: 0xf6eef3, shorts: 0xe0479a, socks: 0xf6eef3, gk: 0x3ad1c6 },
    ratings: { attack: 82, midfield: 68, defense: 62, pace: 80 },
  },
  {
    id: 'poente', name: 'Sol Poente', short: 'SOL', formation: '4-4-2',
    kit: { shirt: 0xf2a516, shorts: 0x5a2a12, socks: 0xf2a516, gk: 0x4a6cf0 },
    alt: { shirt: 0x5a2a12, shorts: 0xf2a516, socks: 0x5a2a12, gk: 0x4a6cf0 },
    ratings: { attack: 68, midfield: 74, defense: 78, pace: 72 },
  },
];

export const teamById = (id) => TEAM_DB.find((t) => t.id === id) || null;

// Distância de cor "redmean": barata e mais próxima do olho que a distância RGB pura.
export function colorDistance(a, b) {
  const r1 = (a >> 16) & 255, g1 = (a >> 8) & 255, b1 = a & 255;
  const r2 = (b >> 16) & 255, g2 = (b >> 8) & 255, b2 = b & 255;
  const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const CLASH = 200; // abaixo disso as camisas se confundem de longe

// Uniformes da partida: a casa usa sempre o principal; o visitante troca para o
// segundo se a camisa principal dele se confundir com a da casa (e o segundo
// for de fato mais distante). Devolve { home, away, awayAlt }.
export function matchKits(home, away) {
  const d = colorDistance(home.kit.shirt, away.kit.shirt);
  const useAlt = !!away.alt && d < CLASH && colorDistance(home.kit.shirt, away.alt.shirt) > d;
  return { home: home.kit, away: useAlt ? away.alt : away.kit, awayAlt: useAlt };
}
