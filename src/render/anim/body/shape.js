// Malha do jogador: uma geometria só, presa ao esqueleto (SkinnedMesh).
// Cada parte é um tubo de anéis (seções elípticas) ao longo de um osso, montado
// na pose de repouso do esqueleto (em pé, braços caídos), em metros, no
// referencial da raiz: x para a frente, y para cima, z para a direita.
//
// Sem frestas: tronco e cabeça são superfícies fechadas; braço, perna,
// pescoço, mangas e calção começam DENTRO de outra superfície e terminam em
// barra com avesso (a barra dobra para dentro), então nenhum ângulo mostra o vazio.
// Nas juntas o peso passa por um osso auxiliar que gira uma fração do ângulo
// (joelho, cotovelo, ombro, quadril, tornozelo, cintura, pescoço): a dobra não
// achata nem quebra. Camisa, mangas e calção têm peso: aqui eles nascem presos ao corpo e
// a placa de vídeo os solta (pano.js); sem o cálculo (nível baixo) seguem só os ossos.
//
// Uma peça por arquivo: camisa.js, braco.js, calcao.js (e a calça), perna.js (pele e
// meião); geo.js tem o que todas usam. A chuteira é outra malha (calcado.js). A cabeça
// (cabeca.js, com head.js, hair.js e face.js) é de cada jogador; o corpo repete entre os
// de mesmo porte e uniforme. São peças prontas (bodySteps, buildHeadPart) coladas numa
// geometria só por jogador (joinParts).
//
// Cada vértice leva também bodyFx = (classe, oclusão, pele, rugosidade):
//   classe 1 = camisa (a barra sobe por cima da coxa levantada), 2/3 = perna
//   esquerda/direita do calção (sai de dentro da outra coxa), 4/5 = panturrilha
//   esquerda/direita (encosta na própria coxa no joelho muito dobrado). O
//   empurrão é feito no sombreador de vértices (index.js), depois da pele.
//   oclusão: escurece dobras e cantos (axila, virilha, sob o queixo), o que dá
//   volume ao boneco também de longe.
//   pele: 1 = pele, 0 = tecido, -1 = nenhum dos dois (couro, cabelo).
// e, na malha de perto, headP: o que face.js desenha nele (w = 0: nada, é da
// textura; x é então a distância até a costura da manga).
import { R } from './atlas.js';
import { ARM_Z, BIND_A, BONES, FTIP_D, Geo, CABECA, JUNTA_Z, KNUCKLE_D, OMBRO_Y, WRIST_D, altura, baixa, joinParts, smooth } from './geo.js';
import { LONG, LONG_GOL, SLEEVE, TORSO, corteTorso, estreita, manga, shoulder, torso } from './camisa.js';
import { braco, lado } from './braco.js';
import { BARRA_CALCAO, calca, calcao } from './calcao.js';
import { pernas } from './perna.js';
import { buildHeadPart, headTemplate, shapeHead, shapeSteps, templateSteps } from './cabeca.js';
import { HEAD_Y } from './head.js';
import { BAIXO, CIMA, RUA, mangaPuxada, puxa } from './roupa/moldes.js';
import { detalhes } from './roupa/cima.js';
import { calcaRua } from './roupa/baixo.js';
import { miudezas } from './roupa/miudezas.js';

export { ARM_Z, BIND_A, BONES, FTIP_D, CABECA, JUNTA_Z, KNUCKLE_D, OMBRO_Y, TORSO, baixa, WRIST_D, buildHeadPart, headTemplate, joinParts, shapeHead, shapeSteps, templateSteps };

// Medidas de um porte, comuns às peças: quantos lados (K), altura do tronco (Y) e
// larguras de tronco, braço, perna e pescoço. Com roupa de rua (L.rua, roupa/moldes.js), cima e
// baixo são o corte dela e at, o lugar de cada peça na textura.
export function medidas(L) {
  const lod = L.lod | 0, hs = L.hs || 1, W = L.W || 1, b = L.b || 0, wT = 1 + (W - 1), wX = 1 + (W - 1) * 0.6, wA = 1 + 0.08 * b, wL = 1 + 0.045 * b, wN = 1 + 0.10 * b;
  const cima = L.rua ? CIMA[L.rua.cima] : null, baixo = L.rua ? BAIXO[L.rua.baixo] : null, longS = cima ? !!cima.longa : L.gk || L.long || L.suit, enc = cima ? puxa(L.rua) : 1, T = cima ? estreita(cima.T) : corteTorso(b);
  return {
    L, lod, hs, W, b, T, wT, wX, wA, wL, wN, longS, cima, baixo, at: L.rua ? RUA : R, comprida: baixo ? !!baixo.longa : !!L.suit, puxa: enc,
    K: (far, fine) => (lod ? far : L.fine ? fine : Math.round(fine * 0.74)),
    Y: altura(hs).Y, YC: 1.03 + (HEAD_Y - 1.03) * hs, // (YC: o centro da cabeça)
    SH: shoulder(hs, wX, wT, wA, cima ? cima.manga : L.gk ? LONG_GOL : longS ? LONG : SLEEVE, !lod, b, T, cima ? mangaPuxada(cima.manga, enc) : undefined),
  };
}

// Corpo do pescoço para baixo. L: { lod, fine (vitrine: malha mais fechada), hs (altura do tronco), W (largura do
// tronco), b (porte, -1 magro a 1 forte: braço, perna, pescoço e trapézio), gk,
// long (manga longa), low (meia baixa), wrist, tape ('pulso' | 'dedos'), gloves
// (luva de frio), suit (agasalho), semMao (as mãos vêm de luva.js), rua (roupa de rua: moldes.js, forma) }. Sai aos pedaços, para caber na folga dos quadros.
export function* bodySteps(L) {
  const g = new Geo(), C = medidas(L);
  // Pele dentro da roupa, da peça que começa no vértice n0: recua na profundidade e afina para
  // o eixo, senão uma sobra de milímetros fura o pano. dentro(p, eixo) => 0 a 1.
  const cobre = (n0, afina, dentro) => {
    const e = [0, 0, 0];
    for (let i = n0; i < g.P.length / 3; i++) {
      const p = g.P.slice(i * 3, i * 3 + 3), q = dentro(p, e); if (q <= 0) continue;
      g.PN[i * 4 + 3] = Math.max(g.PN[i * 4 + 3], 0.02 * q);
      if (afina) for (let c = 0; c < 3; c++) g.P[i * 3 + c] = e[c] + (p[c] - e[c]) * (1 - afina * q);
    }
  };
  yield* torso(g, C); yield;
  for (const s of [-1, 1]) {
    const A = lado(C, s); manga(g, C, s, A); const n0 = g.P.length / 3; braco(g, C, s, A);
    if (!L.gk) cobre(n0, 0.14, (p, e) => { const d = C.SH.eixo(p, s, e); return smooth(A.len - 0.004, A.len - 0.03, d); });
    yield;
  }
  yield* calcao(g, C);
  if (L.suit) yield* calca(g, C);
  if (L.rua) { yield* detalhes(g, C); if (C.comprida) yield* calcaRua(g, C); miudezas(g, C); }
  const n0 = g.P.length / 3, ate = C.baixo ? C.baixo.barra - (C.comprida ? 0.03 : 0) : L.suit ? 0.84 : BARRA_CALCAO; yield* pernas(g, C);
  yield; cobre(n0, 0, (p) => smooth(ate + 0.004, ate - 0.02, 0.93 - p[1])); yield;
  return g.part();
}
