// O que fica atrás das telas de quadra: a pintura do lugar e os bonecos. Está tudo aqui para o
// cenário 3D (src/render/quadras) entrar no lugar da pintura mexendo num arquivo só.
import { temaDaHora } from '../../palco.js';
import { captain } from '../../cast.js';
import { doll } from '../craque/carta.js';
import { teamById } from '../../../data/teams.js';
import { rivalDe } from './regras.js';
import { camisas } from '../../../app/quadra.js';
import { lugarDe } from '../../../data/campos.js';
import { horaDaArte } from './arte/lugares.js';

export const horaCerta = (lugar, hora) => horaDaArte(hora || lugarDe(lugar).horas[0]);
export const temaDoLugar = (lugar, hora) => temaDaHora(horaCerta(lugar, hora));
export const clubeDe = (g) => g.clube || teamById(g.time);

// As camisas dos dois lados, já sem se confundirem (a mesma conta que a partida faz).
export function uniformes(S) {
  const [a, b] = S.gente, B = S.juntos || !b ? { T: rivalDe(S), uniforme: 'auto' } : { T: clubeDe(b), uniforme: b.uniforme };
  return camisas({ T: clubeDe(a), uniforme: a.uniforme }, B);
}

// O boneco de alguém: o personagem dele ou, sem personagem, o capitão do time.
export function boneco(g, at, kit = null) {
  const T = clubeDe(g), more = { ...at, ...(kit ? { kit } : {}) };
  return g.craque ? { ...doll(g.craque), ...(kit ? {} : { kit: (teamById(g.craque.club) || T).kit }), ...more } : captain(T, more);
}

// Dois de pé, da cintura para cima, com o gol entre eles. fora: a que distância do meio cada um
// fica, em fração da largura da tela, seja qual for a proporção; sobe: quanto da altura eles sobem.
export function dupla(lugar, hora, pares, fora = 0.204, sobe = 0) {
  const zoom = 0.85, asp = window.innerWidth / window.innerHeight, x = (1.422 * fora * asp) / zoom, models = pares.map((m, i) => m && { ...m, x: i ? x : -x, z: 0, yaw: i ? -0.5 : 0.5 }).filter(Boolean);
  // Com os dois, a câmera recua até caberem (a conta da vista 'dois'). Sozinho, ele fica do mesmo
  // tamanho e no mesmo ponto: quando o outro chega, ninguém pula.
  const recua = models.length > 1 ? 1 : Math.max(1, (0.95 + 2 * x) / (asp * 0.92) / 1.42);
  return {
    print: { kind: 'quadra', id: lugar, hora: horaCerta(lugar, hora), sobe: 0.2 }, models,
    view: 'dois', side: models.length > 1 ? 0 : (pares[0] ? -fora : fora) / recua, zoom: zoom / recua, up: sobe - 0.03,
  };
}
