// Onde cada peça de roupa fica no bloco de um boneco nas texturas do tecido (pano.js), em
// pontos: canto, colunas em volta (c, fechada) e linhas da parte presa à barra (l). Em volta
// de cada uma sobra a margem que a leitura com filtro usa.
export const PECAS = {
  camisa: { x: 1, y: 1, c: 48, l: 34 },
  mangaL: { x: 52, y: 1, c: 24, l: 13 }, mangaR: { x: 83, y: 1, c: 24, l: 13 },
  pernaL: { x: 52, y: 16, c: 28, l: 19 }, pernaR: { x: 83, y: 16, c: 28, l: 19 },
};
export const LISTA = Object.values(PECAS);
export const BLOCO = [113, 36];

// Atributo pano de um vértice da malha: o ponto dele na grade (u em volta, linha j) e o lado
// do pano (1 = de fora, -1 = avesso, 0 = não é tecido solto). Acima da linha presa vale ela
// (não anda): a passagem não aparece.
export const noPano = (P, u, j, lado = 1) => [P.x + u * P.c + 0.5, P.y + Math.max(0, Math.min(j, P.l - 1)) + 0.5, lado];
