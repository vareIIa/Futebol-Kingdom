// A carteirinha do personagem e o boneco dele na vitrine, a partir do mesmo objeto.
// Campo ainda não escolhido fica em branco (linha pontilhada): é o que a criação vai
// preenchendo.
import { carteirinha } from '../../kit.js';
import { teamById } from '../../../data/teams.js';
import { shirtName, fullName, positionOf, styleOf } from '../../../data/craques.js';

export const meters = (h) => `${h.toFixed(2).replace('.', ',')} m`;
export const footName = (f) => (f === 'L' ? 'Canhoto' : f === 'R' ? 'Destro' : '');

// photo: quem aparece na foto, se ainda não for o de agora (a foto nova está a caminho).
export const portrait = (c) => ({ look: c.look, number: c.number || 10, kit: (teamById(c.club) || {}).kit });
export function carta(c, { photo = portrait(c), w = 30, seal, cls = '' } = {}) {
  const team = teamById(c.club), coach = c.kind === 'tecnico', P = positionOf(c.pos), S = styleOf(c.pos, c.style);
  return carteirinha({
    player: photo, team, title: coach ? 'Técnico' : 'Atleta',
    name: shirtName(c), number: coach ? null : c.number, sign: fullName(c) || true, seal, w, cls,
    record: c.createdAt ? String(100000 + (c.createdAt % 899999)).replace(/(\d{3})$/, '.$1') : '',
    fields: coach ? [['Nome', fullName(c)], ['Altura', c.height ? meters(c.height) : ''], ['Função', 'Técnico'], ['Categoria', 'Profissional']]
      : [['Posição', P ? P.label : ''], ['Pé', footName(c.foot)], ['Estilo', S ? S.label : ''], ['Altura', c.height ? meters(c.height) : '']],
  });
}

// Boneco para showcase.show().
export function doll(c, { look = c.look, club = c.club, pose = 'espera', number = c.number, ...more } = {}) {
  const team = teamById(club);
  return { look, kit: team ? team.kit : undefined, number: number || 10, name: shirtName(c), height: c.height || 1.8, foot: c.foot || 'R', celebration: c.celebration || undefined, pose, ...more };
}
