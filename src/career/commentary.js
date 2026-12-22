// Lances em português para a simulação ao vivo. Marcadores: {a} quem finaliza,
// {b} quem deu o passe, {g} goleiro, {z} marcador, {t} time do lance, {u} o outro, {e} o
// lugar ("no Coreto").
import { fill } from './text.js';

const T = {
  inicio: ['Bola rolando {e}.', 'Começa o jogo! {o t} {t:dá|dão} a saída.', 'Apita o árbitro, e a primeira bola já vai para a lateral. Nervosismo normal.', 'Está valendo. A torcida ainda procura lugar e o jogo já começou.'],
  clima: [
    'Jogo truncado no meio. Ninguém acerta três passes seguidos.', '{o t} {t:troca|trocam} passes de um lado para o outro e não {t:acha|acham} espaço.', 'A arquibancada pede raça. Os jogadores pedem calma.',
    '{a} tenta o lançamento e manda direto para a pista de atletismo.', '{z} corta de carrinho e levanta como se tivesse feito gol.', 'Bola prensada na lateral, e os dois times pedem arremesso.',
    '{o t} {t:aperta|apertam} a saída de bola e {t:recupera|recuperam} no campo de ataque.', 'O técnico {do u} já rasgou metade da prancheta.', '{a} domina, gira e perde. O banco reclama baixinho.', 'Falta no meio-campo. Todo mundo explica para o juiz ao mesmo tempo.',
    '{o u} se {u:fecha|fecham} com dez atrás da bola.', '{a} pede a bola há uns cinco minutos. Alguém avise os colegas.', 'Bola longa {do t}, a zaga afasta de qualquer jeito.', 'O ritmo cai. O calor também joga.',
    'Escanteio para {o t}. A zaga sobe e tira de cabeça.', '{a} dribla um, dribla dois e resolve driblar a linha de fundo.', 'Jogo aberto: ataque de um lado, contra-ataque do outro.', '{z} chega firme em {a}. Limpo, segundo {z}.',
  ],
  gol: [
    'GOL {do t}! {a} recebe de {b}, ajeita e bate no canto. {g} só acompanha.', 'GOL {do t}! {b} cruza na medida e {a} completa de primeira.', 'GOL {do t}! {a} tabela com {b}, entra na área e toca na saída do goleiro.',
    'GOL {do t}! {b} enxerga o que ninguém viu, e {a} aparece livre para marcar.', 'GOL {do t}! {a} ganha de {z} no corpo e solta a bomba.', 'GOL {do t}! {b} rouba no meio, {a} dispara e não perdoa.',
    'GOL {do t}! Que passe de {b}! {a} domina no peito e fuzila.', 'GOL {do t}! {a} corta para dentro, deixa {z} sentado e coloca no ângulo.', 'GOL {do t}! Bate-rebate na área, sobra para {a}, e a rede balança.',
  ],
  golSolo: [
    'GOL {do t}! {a} arrisca de longe, a bola desvia e engana {g}.', 'GOL {do t}! {a} pega o rebote e empurra para dentro.', 'GOL {do t}! {a} carrega desde o meio, ninguém chega, e ele chuta no canto.',
    'GOL {do t}! Cobrança de falta de {a}. {g} nem saiu na foto.', 'GOL {do t}! {z} erra a saída de bola, e {a} agradece.', 'GOL {do t}! {a} limpa a marcação sozinho e bate cruzado.',
  ],
  golCabeca: ['GOL {do t}! Escanteio de {b}, {a} sobe mais que todo mundo e testa firme.', 'GOL {do t}! {b} levanta na área, {a} desvia de cabeça no segundo pau.', 'GOL {do t}! {a} ganha de {z} pelo alto e manda no chão, como manda o manual.'],
  penalti: ['Pênalti para {o t}! {z} derruba {a} na área.', 'Pênalti! A bola bate no braço de {z}, e o árbitro aponta a marca.'],
  penGol: ['GOL {do t}! {a} desloca {g} na cobrança.', 'GOL {do t}! {a} bate no meio, com a frieza de quem paga boleto.', 'GOL {do t}! {a} enche o pé. {g} acertou o canto e errou a velocidade.'],
  penPerde: ['{g} pega o pênalti de {a}! O estádio vem abaixo.', '{a} manda o pênalti por cima. A bola foi vista saindo do bairro.', '{a} bate na trave! O goleiro abraça a trave e agradece.'],
  contra: ['Gol contra! {z} tenta cortar e manda para a própria rede. {o t} {t:agradece|agradecem}.', 'Que fase: {z} desvia contra, e {o t} {t:comemora|comemoram}.'],
  defesa: [
    '{a} bate firme, e {g} espalma para escanteio.', 'Que defesa de {g}! {a} já saía para comemorar.', '{a} cabeceia, {g} busca no canto.', '{g} fecha o ângulo e salva no pé de {a}.', 'Chute de {a} no meio do gol. {g} encaixa e respira.',
    '{b} deixa {a} na cara do gol. {g} cresce e defende.', '{a} tenta de cobertura, e {g} volta a tempo.', '{g} faz a defesa em dois tempos depois do chute de {a}.', '{a} solta uma pancada. {g} tira com a ponta dos dedos.',
  ],
  fora: [
    '{a} chuta por cima.', '{a} finaliza para fora, com perigo.', '{a} tenta colocar e tira tinta da trave.', 'De frente para o gol, {a} pega mal na bola.', '{a} bate cruzado, e ninguém aparece para completar.', '{a} arrisca de longe. Tiro de meta.',
    '{z} trava {a} na hora do chute.', '{a} cabeceia para fora depois do cruzamento de {b}.', '{a} demora, e {z} chega para bloquear.', '{a} enche o pé e acorda quem estava na última fila.', '{a} se enrola com a bola na pequena área. Inacreditável.',
  ],
  trave: ['Na trave! {a} venceu o goleiro e perdeu para o poste.', '{a} acerta o travessão. O barulho deu para ouvir do estacionamento.', 'No pé da trave! {g} ficou olhando, {a} ficou de joelhos.'],
  amarelo: ['Amarelo para {a}, que chegou atrasado.', '{a} segura a camisa do adversário e leva amarelo.', '{a} reclama tanto que o árbitro resolve o assunto com um cartão.', 'Falta dura de {a}. Amarelo.', '{a} mata o contra-ataque e aceita o amarelo sem discutir.'],
  vermelho: ['Vermelho para {a}! {o t} {t:fica|ficam} com um a menos.', '{a} perde a cabeça e vai para o chuveiro mais cedo.', 'Entrada de {a} por trás. O árbitro não pensa duas vezes: rua.'],
  segundo: ['Segundo amarelo de {a}. Está expulso.', '{a} esqueceu que já tinha cartão. O árbitro, não.'],
  lesao: ['{a} põe a mão na coxa e pede para sair.', '{a} cai sozinho, e a maca entra correndo.', '{a} tenta continuar, mancando, e não consegue.', 'Dividida feia. {a} fica no chão e vai precisar sair.'],
  troca: ['{t:Muda|Mudam} {o t}: sai {b}, entra {a}.', '{a} no lugar de {b}. {t:É|São} {o t} buscando outra cara.', 'Substituição {do t}: {b} deixa o campo, {a} entra correndo.'],
  intervalo: ['Fim do primeiro tempo.', 'Intervalo. Água, bronca e volta.', 'O árbitro apita e manda todo mundo para o vestiário.'],
  fim: ['Fim de jogo!', 'Acabou! O árbitro ergue os braços.', 'Apito final.'],
  penaltis: ['Empate no tempo normal: a vaga vai para os pênaltis.', 'Vamos para os pênaltis. Tem gente rezando nos dois bancos.'],
};

// Escolhe um texto do tipo sem repetir os últimos usados na partida.
export function say(S, type, v) {
  const list = T[type], used = (S.said[type] ||= []);
  let k = Math.floor(S.tr() * list.length);
  for (let i = 0; i < list.length && used.includes(k); i++) k = (k + 1) % list.length;
  used.push(k);
  if (used.length > Math.max(1, Math.floor(list.length * 0.6))) used.shift();
  return fill(list[k], v);
}
