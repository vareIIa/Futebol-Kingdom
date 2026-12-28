// Frases curtas que várias telas de quadra repetem: hora, regra e o tamanho do jogo.
import { modoDe, lugarDe } from '../../../data/campos.js';

export const HORAS = { manha: 'de manhã', tarde: 'fim de tarde', noite: 'de noite' };
const ESTADIO = { dusk: 'tarde', day: 'manha', night: 'noite' };
export const horaDe = (h) => HORAS[ESTADIO[h] || h];

const minutos = (s) => { const m = s / 60; return `${String(m).replace('.', ',')} ${m === 1 ? 'minuto' : 'minutos'}`; };
// "Primeiro a 7" · "4 minutos" · "Primeiro a 5 ou 4 minutos"
export const fimDe = ({ gols, tempo }) => [gols && `Primeiro a ${gols}`, tempo && minutos(tempo)].filter(Boolean).join(' ou ') || 'Sem fim marcado';
export const NIVEIS = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' };

// O que muda de um jogo para o outro, em três pedaços: "5x5 · com goleiro · lateral".
export function jeito(modo) {
  const m = modoDe(modo);
  return [m.goleiro ? 'com goleiro' : 'sem goleiro', m.borda === 'parede' ? 'com parede' : 'a bola sai'];
}
// O que cabe embaixo do nome no cartaz.
export const RESUMO = { futsal: 'quadra inteira', gaiola: 'a bola não para', golzinho: 'gol pequeno', dupla: 'você e mais um', mano: 'só um passa' };
export const ondeE = (lugar, hora) => `${lugarDe(lugar).nome}, ${horaDe(hora)}`;
// "de Bravo", "da Tita" não dá para adivinhar: o nome vai sempre depois de um substantivo.
export const lista = (nomes) => (nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`);

// Os mesmos textos da ficha de um jogador (carreira/entrada.js).
export const COMECO = [
  ['rua', 'Pela rua', 'Futsal e várzea no bairro, até o olheiro encher o caderno.'],
  ['peneira', 'Direto na peneira', 'Um jogo de teste e as propostas no mesmo dia.'],
];
export const NOVA = { rua: ['Time do Bairro Novo', 'Assinar e ir para a rua'], peneira: ['Peneira aberta do Bairro Novo', 'Assinar e ir à peneira'] };
// Onde uma carreira guardada parou.
export const quando = (g) => (g.parou ? 'Carreira encerrada' : !g.clubId ? g.onde || 'No bairro' : g.semana ? `${g.ano}, semana ${g.semana}` : 'Dia de peneira');
