// Escolhas do jogador: a partida rápida (times, lado, uniforme, formação) e as
// opções do jogo. Ficam salvas e valem na hora; quem aplica cada uma é main.js.
import { TEAM_DB, teamById, matchKits, colorDistance } from '../data/teams.js';
import { FORMATIONS } from '../sim/squad.js';
import { store } from '../core/store.js';
import { clubSquad } from '../career/index.js';

export const FORMATION_NAMES = Object.keys(FORMATIONS);

// Cada opção: aba, nome, valores [valor, rótulo, o que muda].
export const OPTIONS = [
  { key: 'difficulty', tab: 'jogo', label: 'Dificuldade', values: [
    ['easy', 'Fácil', 'O adversário demora a reagir e erra mais passes.'],
    ['normal', 'Normal', 'Adversário equilibrado, do nível do time dele.'],
    ['hard', 'Difícil', 'Marca de perto, decide rápido e não perdoa erro na saída.']] },
  { key: 'duration', tab: 'jogo', label: 'Duração da partida', values: [
    [180, '3 minutos', 'Tempo real dos dois tempos somados.'], [360, '6 minutos', 'Tempo real dos dois tempos somados.'], [600, '10 minutos', 'Tempo real dos dois tempos somados.'], [900, '15 minutos', 'Tempo real dos dois tempos somados.']] },
  { key: 'view', tab: 'jogo', label: 'Câmera', values: [
    ['auto', 'Automática', 'De transmissão; na carreira de jogador, perto de você.'], ['tv', 'Transmissão', 'De lado, acompanha a bola pelo campo todo.'],
    ['perto', 'No jogador', 'De lado e fechada em quem você controla.'], ['jogador', 'Atrás do jogador', 'Pelas costas de quem você controla, virada para o ataque.']] },
  { key: 'camera', tab: 'jogo', label: 'Distância da câmera', values: [
    ['perto', 'Perto', 'Os dribles aparecem melhor.'], ['padrao', 'Média', 'Um equilíbrio entre campo e detalhe.'], ['longe', 'Longe', 'Mostra mais campo: bom para jogar pelos lados.']] },
  { key: 'autoSwitch', tab: 'jogo', label: 'Troca automática de jogador', values: [
    [true, 'Ligada', 'Ao perder a bola, você passa sozinho ao marcador mais bem colocado.'], [false, 'Desligada', 'Você só troca de jogador quando apertar o botão.']] },
  { key: 'comemora', tab: 'jogo', label: 'Comemoração do gol', values: [
    [true, 'Ligada', 'Quem marcou é seu, e cada botão é um gesto (veja em Controles). Só jogando sozinho.'], [false, 'Desligada', 'Gol feito, o jogo segue direto.']] },
  { key: 'radar', tab: 'jogo', label: 'Radar do campo', values: [
    [true, 'Ligado', 'Mostra os 22 jogadores e a bola embaixo da tela.'], [false, 'Desligado', 'Deixa a parte de baixo da tela livre.']] },
  { key: 'rumble', tab: 'jogo', label: 'Vibração do controle', values: [
    [true, 'Ligada', 'O controle treme de leve no corte, na freada, no chute, no bote e no gol.'], [false, 'Desligada', 'O controle não vibra.']] },
  { key: 'quality', tab: 'imagem', label: 'Qualidade gráfica', values: [
    ['low', 'Baixa', 'Sem efeitos de luz. Para computadores mais simples.'], ['medium', 'Média', 'Efeitos de luz com imagem um pouco menos nítida.'], ['high', 'Alta', 'Imagem mais nítida e sombras detalhadas.']] },
  { key: 'time', tab: 'imagem', label: 'Horário das partidas', values: [
    ['day', 'Tarde', 'Sol alto.'], ['dusk', 'Fim de tarde', 'Sol baixo e refletores acendendo.'], ['night', 'Noite', 'Só os refletores.']] },
];
export const optionOf = (key) => OPTIONS.find((o) => o.key === key);
export const optionLabel = (S, key) => { const o = optionOf(key), v = o.values.find(([x]) => x === S[key]) || o.values[0]; return v[1]; };

export const DEFAULT_SETUP = {
  home: TEAM_DB[0].id, away: TEAM_DB[4].id, side: 0,
  homeKit: 'auto', awayKit: 'auto', homeForm: '', awayForm: '', // 'auto' e '' = o do time
  duration: 360, difficulty: 'normal', time: 'dusk', quality: 'high',
  view: 'auto', camera: 'padrao', autoSwitch: true, comemora: true, radar: true, rumble: true,
  craque: 'nao', // o personagem criado: não joga, joga no time ou é o único controlado
};
export const CRAQUE_MODES = ['nao', 'time', 'solo'];

const STORE = 'futebol.setup.v1';
// Versão das escolhas guardadas. O valor de fábrica é gravado junto com o que a pessoa escolheu: quando
// ele muda, o que foi salvo antes não conta. 2: a comemoração do gol passou a vir ligada.
const VERSAO = 2, MUDOU = { comemora: 2 };

// Valor estranho (versão antiga, time removido) volta ao padrão.
export function loadSetup() {
  const s = store.get(STORE, {}), out = { ...DEFAULT_SETUP };
  for (const k of ['home', 'away']) {
    if (teamById(s[k])) out[k] = s[k];
    if (['auto', 'kit', 'alt'].includes(s[`${k}Kit`])) out[`${k}Kit`] = s[`${k}Kit`];
    if (FORMATION_NAMES.includes(s[`${k}Form`])) out[`${k}Form`] = s[`${k}Form`];
  }
  if (s.side === 0 || s.side === 1) out.side = s.side;
  if (CRAQUE_MODES.includes(s.craque)) out.craque = s.craque;
  for (const o of OPTIONS) if ((s.v || 1) >= (MUDOU[o.key] || 0) && o.values.some(([v]) => v === s[o.key])) out[o.key] = s[o.key];
  return out;
}
export const storeSetup = (setup) => store.set(STORE, { ...setup, v: VERSAO });

export const step = (list, cur, dir) => { const i = Math.max(0, list.indexOf(cur)); return list[(i + dir + list.length) % list.length]; };

// Os dois times como vão a campo: uniforme e formação escolhidos, com o elenco que o
// clube tem na carreira. clash: as camisas se confundem (só acontece se o jogador insistir).
export function quickTeams(S) {
  const home = teamById(S.home), away = teamById(S.away);
  const pickH = S.homeKit === 'alt' && home.alt ? home.alt : home.kit;
  const auto = matchKits({ ...home, kit: pickH }, away);
  const pickA = S.awayKit === 'auto' ? auto.away : S.awayKit === 'alt' && away.alt ? away.alt : away.kit;
  const full = (T, kit, formation) => ({ ...T, kit, formation, ...clubSquad(T.id, { formation }) });
  return {
    home: full(home, pickH, S.homeForm || home.formation),
    away: full(away, pickA, S.awayForm || away.formation),
    clash: colorDistance(pickH.shirt, pickA.shirt) < 130,
  };
}

// Descrição da partida para a sessão. O time do jogador é sempre o 0 da simulação:
// de visitante, a ordem troca e só a tela continua com a casa à esquerda.
export function quickSpec(S) {
  const { home, away } = quickTeams(S), visitor = S.side === 1;
  return {
    teams: visitor ? [away, home] : [home, away], order: visitor ? [1, 0] : [0, 1],
    difficulty: S.difficulty, duration: S.duration, time: S.time, comemora: S.comemora,
  };
}
