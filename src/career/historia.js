// A linha principal da história, em dados. O guia de tom, gente e capítulos está em
// docs/historia.md; quem escolhe a cena e aplica a resposta é cenas.js; os fios que se
// puxam na cidade estão em fios.js.
//
// Cena: { id, cap, abre: true mostra o cartaz do capítulo, titulo, sub, resumo,
//   resumo: texto ou (x) => texto
//   em: gancho em que ela pode entrar sozinha ('semana', 'jogo', 'ano', 'convoca'; no bairro, 'rua') ou lista,
//   quando(x), fx: efeito que não depende da resposta, falas: [...] ou (x) => [...] }
// Linha das falas:
//   { lugar, hora, gente: ['mae', 'eu'], p }   novo enquadramento (gente: até três em cena)
//   ['mae', 'fala'] · ['duda', 'fala', 'do quarto'] · [null, 'narração']
//   { pergunta: [{ t: resposta, fx, entao: [...] }] }   uma por cena; o resto vem depois
// Marcadores e fx: docs/vida.md. Falas de até 120 caracteres.

import { plural } from './text.js';

export const CAPITULOS = [
  { rotulo: 'Prólogo', titulo: 'A peneira', linha: 'Um portão, dois ônibus e uma chuteira emprestada.' },
  { rotulo: 'Capítulo 1', titulo: 'Vaga na pensão', linha: 'Cidade nova, colchão velho e um número nas costas.' },
  { rotulo: 'Capítulo 2', titulo: 'Dezoito', linha: 'Carteira, conta de luz e um certo Menino de Ouro.' },
  { rotulo: 'Capítulo 3', titulo: 'Todo mundo é primo', linha: 'O dinheiro chegou. Veio com parente.' },
  { rotulo: 'Capítulo 4', titulo: 'O teto', linha: 'O dia em que o telefone para de tocar.' },
  { rotulo: 'Capítulo 5', titulo: 'A camisa do país', linha: 'Duas camas, uma janela e um país inteiro embaixo dela.' },
  { rotulo: 'Capítulo 6', titulo: 'Vaga na pensão, de novo', linha: 'Agora é você quem espera na porta.' },
  { rotulo: 'Epílogo', titulo: 'A chave', linha: 'Cinco e pouco da manhã.' },
];
const j = (n) => ({ persona: n });
// Quem começa na rua vive outro prólogo (rua.js): o mural, o terrão e, se der, o teste no clube.
// Depois do contrato, a linha dele conta o que ficou para trás.
export function capitulosDe(c) {
  const B = c.me.base;
  if (!c.me.rua && !B) return CAPITULOS;
  const linha = B ? `Antes do contrato, ${plural(B.apps, 'jogo', 'jogos')} e ${plural(B.goals, 'gol', 'gols')} entre o ginásio, o terrão e a rua${B.copa ? ', com a Copa do Bairro em cima da geladeira' : ''}.` : 'Um mural, três chãos e um homem de boné.';
  return [{ rotulo: 'Prólogo', titulo: 'Terra batida', linha }, ...CAPITULOS.slice(1)];
}

// Como o campinho termina, pelos dois caminhos que ele mais andou (ordem alfabética).
const FINAL = {
  'casa raiz': ['O campinho é do bairro. Ao lado, a oficina da sua mãe costura as redes. Quem abre o portão é você.', 'Todo dia. Antes do sol.'],
  'raiz suor': ['O campinho virou escola de futebol. Você apita, corrige e recolhe as bolas.', 'Boletim antes da bola. A regra é da sua mãe.'],
  'raiz vitrine': ['Puseram o seu nome no portão, em letra de um metro. Você mandou trocar.', 'Agora está escrito NONATO. Ele fingiu que não viu.'],
  'casa suor': ['O diploma está na parede da sala, ao lado da camisa com o número por dentro.', 'Sua mãe tira o pó dos dois na mesma ordem.'],
  'casa vitrine': ['A marca da sua mãe veste metade da Liga. A Duda manda em tudo, em maiúsculas.', 'O primeiro uniforme de cada ano é o do campinho. De graça.'],
  'suor vitrine': ['O seu nome está em todo lugar: no estádio, no ônibus, na caneca que fala.', 'Só não estava aqui. Por isso você voltou.'],
};

export const PRINCIPAL = [
  // ---------- prólogo pela rua ----------
  { id: 'falta', cap: 0, abre: true, em: 'rua', titulo: 'Falta um', sub: 'Rua de Cima, fim de tarde', resumo: 'Faltava um para o futsal, e o mural da padaria estava cheio. O Binho não perguntou se você queria.', falas: [
    { lugar: 'padaria', hora: 'tarde', gente: ['binho', 'eu'] },
    [null, 'O Binho vira a esquina correndo de chinelo. No Bairro Novo, isso é sirene.'],
    ['binho', 'Falta um! Futsal, no colégio! O Jonas torceu o pé!'],
    ['eu', 'Jogando?'],
    ['binho', 'Dançando. Não pergunta.'],
    [null, 'No muro da padaria, cartaz em cima de cartaz: quadra, terrão, pelada, treino e entrega de feira.'],
    ['binho', 'Tem jogo para a semana inteira. E tem gente de clube que passa por aqui.'],
    ['eu', 'Para ver jogo?'],
    ['binho', 'Para comprar pão. Mas olha.'],
    { pergunta: [
      { t: '“Eu jogo onde tiver bola”', fx: { fama: 2, bond: { binho: 5 }, ...j({ boleiro: 1 }) }, entao: [['binho', 'Era essa a resposta. A outra era “sim”.']] },
      { t: '“E alguém paga por isso?”', fx: { cash: 30, ...j({ trabalhador: 1 }) }, entao: [['binho', 'A dona Neide da feira paga por entrega. Em dinheiro e em mexerica.'], [null, 'Ela adiantou trinta reais. A mexerica veio sem pedir.']] },
      { t: 'Avisar a mãe antes', fx: { bond: { mae: 5 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Vai. Mas joelho ralado eu não costuro.', 'da janela']] }] }] },

  { id: 'sobrou', cap: 0, em: 'rua', quando: (x) => x.me.rua.fama >= 15, titulo: 'A camisa que sobrou', sub: 'Terrão do Poeira, domingo', resumo: 'Seu Nonato distribuiu as camisas dos Unidos. Sobrou uma no fundo do saco, e ela era sua.', falas: [
    { lugar: 'terrao', hora: 'manha', gente: ['nonato', 'eu'] },
    [null, 'Antes do sol esquentar, seu Nonato tira as camisas dos Unidos de um saco de batata.'],
    ['nonato', 'Cinco. Oito. Nove. A três está com o cunhado do Toninho, que não devolve.'],
    [null, 'Cada um pega a sua. No fundo do saco sobra uma. Ninguém olha para ela.'],
    ['eu', 'Essa é de quem?'],
    ['nonato', 'Do último que jogou bem com ela. Faz seis anos.'],
    ['nonato', 'É a {num}. Titular não pede camisa. Titular lava.'],
    { pergunta: [
      { t: 'Lavar em casa, à mão', fx: { bond: { mae: 5, nonato: 3 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Isso aqui não é barro. É documento.', 'no tanque'], [null, 'Saíram três águas marrons e um grilo.']] },
      { t: 'Vestir na hora, com terra e tudo', fx: { fama: 2, morale: 4, ...j({ boleiro: 1 }) }, entao: [['nonato', 'Cuidado. Ela puxa para a esquerda.'], ['eu', 'A camisa?'], ['nonato', 'A camisa.']] },
      { t: 'Perguntar quem era o dono', fx: { bond: { nonato: 6 }, attr: { composure: 0.3 } }, entao: [['nonato', 'Um que hoje tem oficina, dois filhos e o joelho bom.'], ['nonato', 'Também é um jeito de ganhar.']] }] }] },

  { id: 'ourinho', cap: 0, em: 'rua', quando: (x) => x.me.rua.semana >= 4 && x.me.rua.fichas.futsal.j >= 3 && !!x.joia, titulo: 'O Menino de Ouro na quadra', sub: 'Ginásio do Colégio', resumo: '{joia}, o Menino de Ouro, foi inaugurar o placar do ginásio e ficou olhando a bola.', falas: [
    { lugar: 'ginasio', hora: 'noite', gente: ['binho', 'eu'] },
    [null, 'Entra no ginásio um menino de tênis branco. Branco mesmo. De perto também.'],
    ['binho', 'É {joia}! O Menino de Ouro {do clubeJoia}! Veio inaugurar o placar novo!'],
    ['eu', 'O placar é um pano.'],
    ['binho', 'Um pano novo.'],
    { lugar: 'ginasio', hora: 'noite', gente: ['joia', 'eu'] },
    [null, 'Tiram a foto. Dizem que já pode ir, e ele não vai: ficou olhando a bola.'],
    ['joia', 'Vocês jogam aqui? Com essa parede tão perto?'],
    ['eu', 'A parede joga com a gente.'],
    { pergunta: [
      { t: '“Fica. Falta um”', fx: { fama: 3, bond: { joia: 6 }, ...j({ boleiro: 1 }) }, entao: [[null, 'Cinco minutos de bola. Ele riu uma vez e olhou em volta, para ver se alguém tinha visto.'], ['joia', 'Tem um carro me esperando.']] },
      { t: 'Passar a bola por baixo das pernas dele', fx: { fama: 5, bond: { joia: 2 }, ...j({ provocador: 2 }) }, entao: [[null, 'O ginásio veio abaixo. O placar de pano também.'], ['joia', 'Anotado.']] },
      { t: 'Pedir para ver o tênis', fx: { bond: { joia: 5 }, attr: { composure: 0.3 }, ...j({ humilde: 1 }) }, entao: [['joia', 'É do patrocinador. Aperta.'], [null, 'Pela cara dele, ninguém tinha perguntado antes.']] }] }] },

  { id: 'bone', cap: 0, em: 'rua', quando: (x) => x.me.rua.fama >= 45, titulo: 'O homem do boné', sub: 'Beira do terrão', resumo: 'O homem do boné trabalha {pelo coracao}. Vem num dia marcado, procura uma coisa e anota, ou não.', falas: [
    { lugar: 'terrao', hora: 'tarde', gente: ['nonato', 'eu'] },
    [null, 'Tem um homem novo na beira do campo. Boné gasto, caderno pequeno e nenhuma opinião.'],
    ['eu', 'Quem é?'],
    ['nonato', 'Trabalha {pelo coracao}. Falaram para ele de um menino.'],
    ['eu', 'Que menino?'],
    [null, 'Seu Nonato olha para você como se olha para um portão aberto.'],
    ['nonato', 'Ele vem num dia marcado, procura uma coisa só e escreve. Ou não escreve.'],
    ['nonato', 'Três linhas no caderno, e toca um telefone.'],
    { lugar: 'terrao', hora: 'tarde', gente: ['olheiro', 'eu'] },
    { pergunta: [
      { t: 'Ir cumprimentar', fx: { attr: { composure: 0.4 }, ...j({ humilde: 1 }) }, entao: [['olheiro', 'Bom dia.'], [null, 'São quatro da tarde. Ele não perguntou o seu nome: já estava escrito na capa.']] },
      { t: 'Fazer uma graça com a bola', fx: { fama: 3, morale: 2, ...j({ provocador: 1 }) }, entao: [[null, 'Doze toques, um giro e um balde virado. Ele anotou o balde.']] },
      { t: 'Continuar treinando', fx: { energy: -4, bond: { nonato: 5 }, attr: { stamina: 0.4 }, ...j({ trabalhador: 1 }) }, entao: [['nonato', 'Ele já foi embora.'], ['eu', 'Eu sei.'], ['nonato', 'Então amanhã, às cinco.']] }] }] },

  { id: 'final_bairro', cap: 0, em: 'rua', quando: (x) => x.me.rua.copa === 3, titulo: 'Final no terrão', sub: 'Véspera', resumo: 'O bairro pintou a rua para a final da Copa. Seu Nonato não quis olhar para a taça.', falas: [
    { lugar: 'padaria', hora: 'noite', gente: ['binho', 'eu', 'nonato'] },
    [null, 'Sábado à noite. A Rua de Cima está cheia de bandeirinha, e nem é junho.'],
    ['binho', 'Entraram dezesseis. Sobrou a gente e o Canela de Ferro. O nome não é fantasia.'],
    ['binho', 'A taça está na padaria. Pode tirar foto. Só não pode comer em volta.'],
    [null, 'Seu Nonato passa com um balde de cal, na direção do terrão. Nem vira o rosto.'],
    ['eu', 'O senhor não quer ver a taça?'],
    ['nonato', 'Já vi uma de perto.'],
    [null, 'Ele está mancando. O Binho jura que é só em véspera de final.'],
    { pergunta: [
      { t: 'Ajudar a marcar o campo', fx: { energy: -3, bond: { nonato: 9 }, ...j({ humilde: 1, trabalhador: 1 }) }, entao: [[null, 'Linha reta em terra é questão de fé. Terminaram à meia-noite.'], ['nonato', 'Amanhã, pisa nela com respeito.']] },
      { t: 'Tirar foto com a taça', fx: { fama: 3, bond: { binho: 5 }, ...j({ provocador: 1 }) }, entao: [['binho', 'Mais alto! Mais! Agora devolve, que o padeiro está olhando.']] },
      { t: 'Ir dormir cedo', fx: { energy: 8, ...j({ trabalhador: 1 }) }, entao: [['duda', 'NOVE HORAS? QUEM É VOCÊ E CADÊ O MEU IRMÃO?', 'do outro quarto']] }] }] },

  { id: 'cartao', cap: 0, titulo: 'O cartão riscado', sub: 'Portão do terrão', resumo: 'Um empresário de cartão riscado trouxe a proposta de um clube pequeno. É para já.', falas: [
    { lugar: 'terrao', hora: 'tarde', gente: ['agente', 'eu'] },
    [null, 'Um homem de paletó espera no portão do terrão. O sapato dele era preto até hoje cedo.'],
    ['agente', '{agent}, empresário. Vi o seu jogo inteiro. Quase inteiro: ventou poeira.'],
    ['agente', 'O telefone riscado é o velho. É o de cima.'],
    ['agente', 'Tenho um clube. Pequeno, honesto, paga todo dia dez. Às vezes, do mês certo.'],
    ['eu', 'E o homem do boné?'],
    ['agente', 'Pode ligar amanhã. Pode não ligar nunca. Eu vim hoje.'],
    { pergunta: [
      { t: 'Levar a proposta para a mãe ler', fx: { bond: { mae: 6 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Tem letra miúda aqui. Me dá os óculos de costura.', 'em casa']] },
      { t: 'Perguntar quanto ele ganha com isso', fx: { attr: { composure: 0.4 }, ...j({ provocador: 1 }) }, entao: [['agente', 'Dez por cento. Se você crescer, eu cresço. Bem menos, mas cresço.']] },
      { t: 'Perguntar ao seu Nonato', fx: { bond: { nonato: 6 }, ...j({ boleiro: 1 }) }, entao: [['nonato', 'Eu não sei de clube. Sei de portão.'], ['nonato', 'O daqui não fecha.']] }] }] },

  { id: 'telefone', cap: 0, titulo: 'O telefone da padaria', sub: 'Domingo, fim de tarde', resumo: 'O homem do boné ligou para a padaria: teste {no coracao}, segunda, às nove. O Binho vai junto.', falas: [
    { lugar: 'padaria', hora: 'tarde', gente: ['binho', 'eu'] },
    [null, 'A padaria tem um telefone de parede que só toca para encomenda de bolo. Ele toca.'],
    [null, 'O padeiro atende, escuta e estica o fio até a calçada, na sua direção.'],
    ['binho', 'Se for engano, pergunta se ele quer bolo!'],
    ['olheiro', 'O caderno encheu. Teste {no coracao}, segunda, nove horas. Campo de grama.', 'no telefone'],
    ['olheiro', 'A sua chuteira é de terra. Grama pede outra.', 'no telefone'],
    ['olheiro', 'E falta um para fechar os coletes. Conhece alguém?', 'no telefone'],
    [null, 'Você olha para o Binho. Ele está tentando ler os seus lábios.'],
    { pergunta: [
      { t: '“Conheço. Ele vai comigo”', fx: { bond: { binho: 8 }, ...j({ humilde: 1 }) }, entao: [['binho', 'Ele quem? Eu? EU?'], [null, 'O bolo de aniversário de alguém foi atropelado na comemoração.']] },
      { t: '“Que ônibus eu pego?”', fx: { attr: { composure: 0.3 }, ...j({ trabalhador: 1 }) }, entao: [['olheiro', 'Dois. Leva lanche. Leva também esse que está pulando do seu lado.', 'no telefone']] },
      { t: 'Ficar mudo', fx: { morale: 4 }, entao: [['olheiro', 'Vou entender como sim. E traz o que está gritando aí perto.', 'no telefone']] }] }] },

  // ---------- prólogo: o dia da peneira, ou do teste no clube ----------
  { id: 'cafe', cap: 0, abre: true, titulo: '5h40', sub: 'Dia {daProva}', resumo: 'A mãe já sabia {daProva}. Costurou o número também por dentro da camisa.', falas: [
    { lugar: 'quarto', hora: 'madrugada', gente: ['mae', 'eu'] },
    [null, 'Bairro Novo, 5h40. Você sai na ponta dos pés, mochila nas costas. A luz da cozinha acende.'],
    ['mae', 'Vai sair sem café?'],
    ['eu', 'Vou só na padaria, mãe.'],
    ['mae', 'De mochila, chuteira e cara de quem vai pedir alguém em casamento.'],
    ['duda', 'É {PROVA}, MÃE! TODO MUNDO SABE!', 'do outro quarto'],
    ['mae', 'Eu sei desde terça. Quem você acha que costurou a camisa?'],
    [null, 'Ela vira a camisa do avesso. O número está lá também, com linha da cor do pano.'],
    ['mae', 'Por fora é para eles. Por dentro é para você.'],
    { pergunta: [
      { t: 'Abraçar sem falar nada', fx: { bond: { mae: 6 }, morale: 4, ...j({ humilde: 1 }) }, entao: [['mae', 'Larga, que amassa a camisa.'], ['mae', 'Mais um pouquinho. Depois eu passo.']] },
      { t: 'Prometer que termina a escola', fx: { bond: { mae: 4 }, flag: 'diploma', ...j({ trabalhador: 1 }) }, entao: [['mae', 'Vou cobrar. Com prego na parede e tudo.'], [null, 'O prego já está lá. Faz dois anos.']] },
      { t: '“O ônibus não espera, mãe”', fx: { bond: { duda: 4 }, morale: 2, ...j({ provocador: 1 }) }, entao: [['mae', 'Espera, sim. Eu já falei com o motorista.'], ['duda', 'TRAZ PÃO!', 'do outro quarto']] }] }] },

  { id: 'portao', cap: 0, titulo: 'O portão', sub: 'Campinho do Bairro Novo', resumo: 'Seu Nonato abriu o portão antes da hora e emprestou a chuteira dele: dois números acima do seu.', falas: (x) => [
    { lugar: 'portao', hora: 'madrugada', gente: ['nonato', 'eu'] },
    [null, 'O caminho do ponto passa pelo campinho. O portão devia estar trancado. Não está.'],
    ['nonato', 'Está adiantado.'],
    ['eu', 'O senhor também.'],
    ['nonato', 'Eu moro aqui. Você também, só que ainda não reparou.'],
    [null, x.me.rua ? 'Ele olha para a sua chuteira de terra. Ela não tem uma trava que preste para grama.' : 'Ele olha para o seu tênis. O tênis olha de volta, por três buracos.'],
    ['nonato', 'Quarenta e dois. Joguei uma final com ela. Perdi.'],
    ['eu', 'Eu calço quarenta, seu Nonato.'],
    ['nonato', 'Jornal na ponta. Página de esporte, que dá sorte.'],
    [null, 'No pescoço dele, num barbante, a chave do portão. Ninguém nunca viu seu Nonato sem ela.'],
    ['nonato', 'É emprestada. Devolve quando não precisar mais.'],
    { pergunta: [
      { t: '“Devolvo hoje mesmo”', fx: { bond: { nonato: 5 }, ...j({ humilde: 1 }) }, entao: [['nonato', 'Tomara que não.']] },
      { t: '“E se eu não passar?”', fx: { bond: { nonato: 6 }, attr: { composure: 0.5 } }, entao: [['nonato', 'O portão abre às cinco. Com peneira ou sem peneira.']] },
      { t: '“Por que o senhor perdeu?”', fx: { bond: { nonato: 4 }, flag: 'final', ...j({ boleiro: 1 }) }, entao: [[null, 'Ele demora. Um galo canta. Outro galo discorda.'], ['nonato', 'Essa eu conto no dia em que você jogar uma.']] }] }] },

  { id: 'onibus', cap: 0, titulo: 'Dois ônibus e um pastel', sub: 'Linha 312, sentido centro', resumo: 'O Binho foi junto {naProva}. No segundo ônibus, falaram do que acontece se passar um só.', falas: [
    { lugar: 'onibus', hora: 'manha', gente: ['binho', 'eu'] },
    [null, 'Duas conduções, uma baldeação e um pastel para dois. O Binho segura a sacola como se fosse taça.'],
    ['binho', 'Dormi duas horas. Sonhei que eu fazia três gols e você dava os passes.'],
    ['eu', 'No meu sonho era o contrário.'],
    ['binho', 'Então um de nós dois está dormindo errado.'],
    [null, 'O ônibus freia. O pastel, não.'],
    ['binho', 'Peguei! Viu? É sinal.'],
    ['eu', 'Sinal de quê?'],
    ['binho', 'De que hoje eu não perco nada que venha voando.'],
    [null, 'Ele parte o pastel no meio. As metades nunca são iguais. Ele fica olhando para elas.'],
    ['binho', 'Fala sério agora. E se passar um só?'],
    { pergunta: [
      { t: '“Quem passar puxa o outro”', fx: { flag: 'pacto', bond: { binho: 8 }, ...j({ boleiro: 1 }) }, entao: [['binho', 'Fechado. Com testemunha.'], [null, 'A testemunha é uma senhora com uma couve no colo. Ela confirma com a cabeça.']] },
      { t: '“Vamos passar os dois”', fx: { bond: { binho: 4 }, morale: 4 }, entao: [['binho', 'É isso. E, se não der, a culpa foi do pastel.']] },
      { t: '“Cada um joga o seu”', fx: { bond: { binho: -6 }, attr: { composure: 0.5 }, ...j({ trabalhador: 1 }) }, entao: [[null, 'Ele olha pela janela por três pontos inteiros.'], ['binho', 'Justo. Então me dá a metade maior.']] }] }] },

  { id: 'numero', cap: 0, titulo: 'Chamaram um número', sub: 'Depois {daProva}', resumo: (x) => (x.me.tryout.club && x.me.tryout.level < 2 ? 'O homem do boné foi embora sem chamar ninguém. O homem do cartão ficou.' : 'Chamaram o seu número. O do Binho, não.'), falas: (x) => [
    { lugar: 'arquibancada', hora: 'tarde', gente: ['agente', 'eu'] },
    [null, (x.me.tryout.club ? ['O homem do boné só chama um número: o do ônibus de vocês, que já vai sair.', '“Volto no meio do ano.” E o único número que ele chama é o do ônibus de vocês.', 'O homem do boné chama um número só. É o seu.', 'O homem do boné nem abre o caderno. Só aponta.']
      : ['O homem do boné chama os números. Pula o seu. Volta a folha. Chama o seu.', 'O homem do boné chama cinco números. O quarto é o seu.', 'O homem do boné chama um número antes de abrir a lista. É o seu.', 'O homem do boné nem abre a lista. Só aponta.'])[x.me.tryout.level]],
    ...(x.viu('cartao') ? [['agente', 'De novo eu. Desta vez não ventou: vi o jogo inteiro.'], ['eu', 'O senhor vai a todo jogo?'], ['agente', 'A todo jogo seu. Dez por cento do tempo.']]
      : [['agente', '{agent}, empresário. Vi o seu jogo inteiro. Quase inteiro: tinha um poste.'], ['agente', 'O telefone riscado é o velho. É o de cima.'], ['eu', 'O senhor trabalha para quem?'], ['agente', 'Para você. Dez por cento do tempo.']]),
    { lugar: 'arquibancada', hora: 'tarde', gente: ['binho', 'eu'] },
    ...(x.me.tryout.club ? [[null, 'Lá em cima, o Binho ainda está de colete, com o quarenta e sete de papel no peito.'], ['binho', 'O homem do cartão não olhou para o meu lado.'], ['eu', 'Vai ver tinha um poste.'], ['binho', 'Eu estava de laranja no meio de um campo verde. Viu certo.']]
      : [[null, 'Lá em cima, o Binho ainda espera. O homem do boné já dobrou a folha.'], ['binho', 'Meu número ele não chamou.'], ['eu', 'Vai ver ele leu errado.'], ['binho', 'Quarenta e sete não parece com nada. Leu certo.']]),
    { pergunta: [
      x.me.flags.pacto ? { t: '“O combinado continua valendo”', fx: { bond: { binho: 7 }, ...j({ humilde: 1 }) }, entao: [['binho', 'Não fala isso com essa cara de pastel frio.'], [null, 'Ele dobra o número de papel e guarda no bolso. Você finge que não viu.']] }
        : { t: '“Eu puxo você. Prometo”', fx: { flag: 'pacto', bond: { binho: 7 }, ...j({ humilde: 1 }) }, entao: [['binho', 'Promessa em dia {deProva} não vale. Mas eu anotei.'], [null, 'Ele dobra o número de papel e guarda no bolso. Você finge que não viu.']] },
      { t: 'Sentar ao lado dele', fx: { bond: { binho: 6 }, morale: -2 }, entao: [[null, 'Ninguém fala nada. Passam dois ônibus que serviam.'], ['binho', 'Vai lá. O homem do cartão já olhou o relógio três vezes.']] },
      { t: '“Ano que vem você passa”', fx: { bond: { binho: 1 }, morale: 2, ...j({ trabalhador: 1 }) }, entao: [['binho', 'Ano que vem eu tenho dezoito anos e uma conta de luz.'], ['binho', 'Vai, craque. Alguém tem de contar essa história direito.']] }] }] },

  // ---------- capítulo 1 ----------
  { id: 'pensao', cap: 1, abre: true, titulo: 'Vaga na pensão', sub: '{cidade}', resumo: '{capitao}, o capitão, esperava na porta da pensão com três regras e um colchão que range.', fx: { casa: 'pensao' }, falas: (x) => [
    { lugar: 'rodoviaria', hora: 'tarde', gente: ['eu'], p: { cidade: '{cidade}' } },
    [null, `{cidade}. Uma mala, uma sacola de marmita e ${x.viu('portao') ? 'a chuteira de outro homem' : 'terra do Bairro Novo em tudo'}.`],
    ['mae', 'Chegou? Já comeu? A de hoje é a azul. A vermelha é só para emergência.', 'no telefone'],
    { lugar: 'pensao', hora: 'noite', gente: ['capitao', 'eu'] },
    ['capitao', '{capitao}. Capitão. Você é o do quarto dos fundos.'],
    ['capitao', 'Três regras. Café às seis. Banho curto. Ninguém liga para a mãe depois das dez.'],
    ['eu', 'Por causa do barulho?'],
    ['capitao', 'Por causa do choro.'],
    [null, 'O colchão range em dó menor. Do outro lado da parede, alguém também não dorme.'],
    { pergunta: [
      { t: 'Perguntar do primeiro dia dele', fx: { squad: 3, bond: { capitao: 6 }, ...j({ humilde: 1 }) }, entao: [['capitao', 'Enjoei no ônibus do clube. Em cima do massagista.'], ['capitao', 'Se contar para alguém, treina descalço.']] },
      { t: '“Eu vim para ser titular”', fx: { morale: 3, trust: 1, ...j({ provocador: 1 }) }, entao: [['capitao', 'Ninguém vem para o banco, garoto.'], ['capitao', 'O banco é que vem buscar a gente.']] },
      { t: 'Perguntar a hora do treino', fx: { trust: 2, bond: { capitao: 3 }, ...j({ trabalhador: 1 }) }, entao: [['capitao', 'Oito.'], ['capitao', 'Eu chego às seis. Se for coincidência, eu não comento.']] }] }] },

  { id: 'salario', cap: 1, em: 'semana', quando: (x) => x.viu('pensao') && x.desde('pensao') >= 1 && x.cel.id === 'tijolao', titulo: 'Primeiro salário', sub: 'Dia 5, 9h01', resumo: 'Caiu o primeiro salário. A tela do Tijolão apagou de vez, e a Duda decretou: celular novo.', falas: [
    { lugar: 'pensao', hora: 'manha', gente: ['eu'] },
    [null, 'Caiu o primeiro salário. Você confere três vezes. O número não muda, e é seu.'],
    ['duda', 'JÁ CAIU? A mãe disse para guardar metade. Eu cuido da outra metade.', 'no telefone'],
    [null, 'A tela do Tijolão pisca, apaga e não volta. Só sobrou a voz.'],
    ['duda', 'Alô? ALÔ? Você desligou na minha cara?', 'no telefone'],
    ['eu', 'Foi o telefone.'],
    ['duda', 'Tem um na galeria com a tela trincada. TRINCADO É CHARME.', 'no telefone'],
    { pergunta: [
      { t: 'Mandar metade para a mãe', fx: { wage: -0.12, bond: { mae: 9 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Recebi. Guardei. Quando você precisar, está aqui.', 'no telefone'], [null, 'Ela nunca disse onde é “aqui”. Você tem três palpites.']] },
      { t: 'Comprar o trincado agora (R$ 380)', fx: { cash: -380, ganha: ['celular', 'trincado'], bond: { duda: 6 } }, entao: [['duda', 'AGORA SIM. A sua conta eu já criei. Depois a gente fala disso.', 'no telefone']] },
      { t: 'Guardar tudo', fx: { morale: -1, attr: { composure: 0.3 }, ...j({ trabalhador: 1 }) }, entao: [['duda', 'Você é a pessoa mais chata que eu admiro.', 'no telefone']] }] }] },

  { id: 'errado', cap: 1, em: 'jogo', quando: (x) => x.oficial && x.last.minutes > 0 && !x.last.goals && !x.viu('certo'), titulo: 'O nome errado', sub: 'Estreia', resumo: 'Na sua estreia, Marlene Couto narrou o jogo inteiro chamando você de {errado}.', falas: [
    { lugar: 'vestiario', hora: 'noite', gente: ['capitao', 'eu'] },
    [null, 'Primeiro jogo que vale. No vestiário, o rádio do seu Dirceu reprisa os lances.'],
    ['marlene', 'E atenção, minha gente, para a estreia do menino {errado}!', 'no rádio'],
    ['marlene', '{errado} pega, {errado} passa, {errado} tropeça no cadarço! Mas com personalidade!', 'no rádio'],
    ['eu', 'Quem é {errado}?'],
    ['capitao', 'Você. Até segunda ordem.'],
    { pergunta: [
      { t: 'Ligar para a rádio e corrigir', fx: { fans: 2, fol: 2, ...j({ provocador: 1 }) }, entao: [['marlene', 'Meu filho, nome a gente conquista! Faz um gol, que eu decoro!', 'no rádio']] },
      { t: 'Deixar para lá e treinar', fx: { trust: 2, ...j({ trabalhador: 1 }) }, entao: [['capitao', 'Isso. Nome se escreve com o pé.']] },
      { t: 'Adotar o apelido', fx: { squad: 3, morale: 3, ...j({ boleiro: 1 }) }, entao: [[null, 'No dia seguinte, a etiqueta do seu armário diz {errado}. Fica lá um mês.']] }] }] },

  { id: 'certo', cap: 1, em: 'jogo', quando: (x) => x.oficial && x.last.goals > 0, titulo: 'O nome certo', sub: 'Primeiro gol', resumo: 'Primeiro gol. Marlene acertou o seu nome, gritando, e segurou a última sílaba até faltar ar.', fx: { fans: 2, fol: 6, bond: { marlene: 10 } }, falas: (x) => [
    { lugar: 'tunel', hora: 'noite', gente: ['eu'] },
    [null, 'O estádio ainda grita. O rádio do porteiro grita mais alto.'],
    ['marlene', x.viu('errado') ? 'GOOOL! É DELE! É DO MENINO! É DO...' : 'GOOOL! É DELE! É DO {ERRADO}!', 'no rádio'],
    [null, 'Silêncio. Dá para ouvir ela virando o papel.'],
    ['marlene', '{EU}! {eu}, minha gente! Podem escrever, que eu já escrevi!', 'no rádio'],
    ['duda', 'ELA ACERTOU ELA ACERTOU ELA ACERTOU', 'no telefone'],
    ['mae', 'Eu não chorei. Foi a cebola.', 'no telefone'],
    ['eu', 'Está cozinhando a essa hora, mãe?'],
    ['mae', 'Agora vou ter de cozinhar.', 'no telefone'],
    [null, 'Um repórter alcança você no túnel: “Para quem foi o gol?”'],
    { pergunta: [
      { t: '“Para a minha mãe”', fx: { bond: { mae: 9 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Então vem buscar a marmita dele.', 'no telefone']] },
      { t: '“Para o Binho”', fx: { bond: { binho: 9 }, ...j({ boleiro: 1 }) }, entao: [['binho', 'Eu estava de costas, comprando pastel. Faz outro.', 'no telefone']] },
      { t: '“Para quem duvidou”', fx: { fans: 3, fol: 5, morale: 3, ...j({ provocador: 2 }) }, entao: [[null, 'A frase rodou a cidade antes de você tirar a chuteira.']] }] }] },

  // ---------- capítulo 2 ----------
  { id: 'dezoito', cap: 2, abre: true, em: 'semana', quando: (x) => x.age >= 18 && x.c.week >= 2, titulo: 'Dezoito', sub: 'Aniversário', resumo: 'Dezoito anos. O bolo veio de ônibus, no colo do Binho, e chegou com formato de ônibus.', falas: (x) => [
    { lugar: x.L.home === 'pensao' ? 'pensao' : 'rua', hora: 'tarde', gente: ['binho', 'eu'] },
    [null, 'O bolo veio de ônibus, no colo do Binho. Saiu redondo e chegou com formato de ônibus.'],
    ['binho', 'Faz um pedido. Já adianto que o meu é carona.'],
    ['mae', x.L.licence ? 'Dezoito e já com carteira. Agora eu rezo com mais detalhe.' : 'Dezoito não é carteira. Carteira é com baliza.', 'no telefone'],
    ['duda', 'PEDE UM CARRO COM TETO SOLAR', 'no telefone'],
    ['binho', x.L.licence ? 'Você tem a carteira, eu tenho o destino. Está faltando pouca coisa.' : 'Tem uma autoescola do lado da Assombro Motores. Chama Ponto Morto. Eu confio.'],
    { pergunta: [
      { t: 'Fazer a matrícula (R$ 2.900)', fx: { cash: -2900, flag: 'aulas', bond: { binho: 4 } }, se: (y) => !y.L.licence, entao: [['binho', 'Eu vou em toda aula. No banco de trás. De capacete.'], [null, 'As aulas estão pagas. A prova prática espera você na Assombro Motores.']] },
      { t: '“A primeira volta é com a minha mãe”', fx: { bond: { mae: 5 }, ...j({ humilde: 1 }) }, se: (y) => y.L.licence, entao: [['mae', 'Eu levo a marmita e uma almofada. Você leva a calma.', 'no telefone']] },
      { t: '“Carro pode esperar”', fx: { trust: 1, ...j({ trabalhador: 1 }) }, entao: [['binho', 'Respeito. Mas o bolo não pode. Está desmontando.']] },
      { t: 'Comprar uma bicicleta (R$ 900)', fx: { cash: -900, ganha: ['carro', 'magrela'], bond: { binho: 5 }, ...j({ humilde: 1 }) }, se: (y) => !('magrela' in y.L.cars), entao: [['binho', 'Tem garupa?'], ['eu', 'Tem.'], ['binho', 'Então é carro.']] }] }] },

  { id: 'carteira', cap: 2, titulo: 'Ponto Morto', sub: 'Prova prática', resumo: 'Vinte aulas na Ponto Morto. O instrutor envelheceu três anos. Faltava a baliza.', jogo: 'baliza', falas: [
    { lugar: 'rua', hora: 'manha', gente: ['binho', 'eu'] },
    [null, 'Autoescola Ponto Morto. O carro da prova tem dois volantes e um bilhete no painel: “Calma”.'],
    ['instrutor', 'Pode ligar quando quiser. Eu é que não queria.'],
    ['binho', 'Mão firme, cabeça erguida, e não olha para o cone. O cone sente.'],
    ['instrutor', 'Quem é esse aí atrás?'],
    ['eu', 'A torcida.'],
    [null, 'Baliza. Quatro cones, um meio-fio e a sua dignidade.'],
    { pergunta: [
      { t: 'Ir devagar, como no livro', fx: { attr: { composure: 0.4 }, ...j({ trabalhador: 1 }) }, entao: [[null, 'Uma senhora já trouxe cadeira para assistir.'], ['instrutor', 'Devagar é bom. Eu tenho até o almoço.']] },
      { t: 'Entrar de uma vez', fx: { morale: 4, ...j({ provocador: 1 }) }, entao: [[null, 'O motor roncou. O instrutor segurou na porta.'], ['instrutor', 'Cinto. Por favor. O meu também.']] },
      { t: 'Pedir ao Binho para narrar', fx: { bond: { binho: 5 }, ...j({ boleiro: 1 }) }, entao: [['binho', 'Ele ajeita o banco, olha o retrovisor, encara o cone... e o cone desvia o olhar!'], ['instrutor', 'Se ele narrar até o fim, eu reprovo os dois.']] }] }] },

  // ---------- capítulo 3 ----------
  { id: 'primos', cap: 3, abre: true, em: 'semana', quando: (x) => x.age >= 18 && x.c.week >= 3 && (x.me.cash >= 250e3 || x.p.wage >= 60e3), titulo: 'Todo mundo é primo', sub: 'Almoço de domingo', resumo: 'O dinheiro apareceu no jornal. No domingo, apareceram sete primos novos.', falas: [
    { lugar: 'sala', hora: 'tarde', gente: ['mae', 'eu'] },
    [null, 'Seu salário saiu no jornal na sexta. No domingo, chegaram sete primos novos.'],
    ['mae', 'Três eu conheço. Dois eu desconfio. Os outros vieram pelo cheiro.'],
    ['duda', 'TEM UM NA SALA COM UM JACARÉ', 'da cozinha'],
    ['eu', 'Um jacaré?'],
    ['duda', 'EMPALHADO. ELE DIZ QUE É INVESTIMENTO', 'da cozinha'],
    ['agente', 'Dois convites, três sociedades e um padrinho de casamento. Quer que eu filtre?', 'no telefone'],
    { pergunta: [
      { t: 'Ajudar quem está precisando', fx: { wage: -0.5, bond: { mae: 6 }, fans: 3, ...j({ humilde: 2 }) }, entao: [['mae', 'Eu separo os que precisam dos que só querem. Dá para ver na sola do sapato.'], [null, 'Sobraram dois. Um deles devolveu o dinheiro em oito meses. Ninguém acreditou.']] },
      { t: 'Fazer um almoço para todos e só', fx: { cash: -1500, morale: 5, bond: { duda: 4 }, ...j({ boleiro: 1 }) }, entao: [[null, 'Quarenta e duas pessoas. O jacaré ficou na cabeceira.']] },
      { t: 'Passar tudo para {agent}', fx: { agent: 2, ...j({ trabalhador: 1 }), bond: { mae: -2 } }, entao: [['agente', 'Família é o cliente mais difícil. Não assina, não paga e traz sobremesa.', 'no telefone']] }] }] },

  { id: 'mala', cap: null, em: 'semana', quando: (x) => x.mudou, titulo: 'Mala pronta', sub: 'Clube novo', resumo: 'Clube novo, cidade nova. No portão do antigo, um menino segurava o seu nome num cartaz.', falas: [
    { lugar: 'rodoviaria', hora: 'manha', gente: ['agente', 'eu'], p: { cidade: '{cidade}' } },
    [null, '{cidade}. A mala agora é nova. O frio na barriga é o mesmo da outra vez.'],
    ['agente', 'Contrato assinado, clube avisado, torcida dividida. Dia perfeito.'],
    ['eu', 'Dividida como?'],
    ['agente', 'Metade triste, metade furiosa. É o mesmo sentimento.'],
    [null, 'Antes de sair da outra cidade, você viu um menino no portão. Cartaz de cartolina, seu nome certo.'],
    { pergunta: [
      { t: 'Você desceu e deu a camisa', fx: { morale: 3, fans: 2, ...j({ humilde: 1 }) }, entao: [[null, 'Nele, a camisa virou vestido. A mãe mandou foto: ele dormiu assim.']] },
      { t: 'Você acenou de longe', fx: { energy: 3 }, entao: [[null, 'Ele acenou de volta com o cartaz inteiro. Você ficou com vontade de ter descido.']] },
      { t: 'Você não quis olhar', fx: { attr: { composure: 0.4 }, morale: -2, ...j({ trabalhador: 1 }) }, entao: [['agente', 'Frio. Gostei. Quer dizer, não gostei. Você entendeu.']] }] }] },

  { id: 'taca', cap: null, em: 'ano', quando: (x) => x.me.titles.length > 0, titulo: 'Taça na mesa', sub: 'Primeiro título', resumo: 'A primeira taça passou uma noite na sala da sua mãe, com uma toalhinha embaixo.', falas: [
    { lugar: 'sala', hora: 'noite', gente: ['mae', 'eu'] },
    [null, 'O clube emprestou a taça por uma noite. Ela está na mesa da sua mãe, em cima de uma toalhinha.'],
    ['mae', 'Bonita. Como é que lava?'],
    ['eu', 'Não lava, mãe.'],
    ['mae', 'Tudo lava.'],
    ['duda', 'DÁ PARA FAZER PUDIM NELA?', 'do quarto'],
    [null, 'Dá. Sai com o formato das alças.'],
    { pergunta: [
      { t: 'Levar a taça ao campinho', fx: { bond: { nonato: 9 }, fans: 2, ...j({ boleiro: 1 }) }, entao: [[null, 'Seu Nonato limpa a base com a manga, onde tinha marca de dedo.'], [null, '“Agora sim”, ele diz, e devolve. Foi o discurso inteiro.']] },
      { t: 'Deixar com ela até de manhã', fx: { bond: { mae: 9 }, ...j({ humilde: 1 }) }, entao: [['mae', 'Fica entre o filtro e a televisão. É lugar de honra.'], [null, 'De manhã, a taça brilhava. Ela lavou.']] },
      { t: 'Dormir abraçado com ela', fx: { morale: 7, fol: 4, ...j({ provocador: 1 }) }, entao: [[null, 'Fria, dura e cheia de ponta. A melhor noite de sono da sua vida.']] }] }] },

  // ---------- capítulo 4 ----------
  { id: 'queda', cap: 4, abre: true, em: 'ano', quando: (x) => x.caiu, titulo: 'Queda', sub: 'Última rodada', resumo: 'O time caiu. No vestiário, {capitao} ficou até apagarem a luz.', falas: [
    { lugar: 'vestiario', hora: 'noite', gente: ['capitao', 'eu'] },
    [null, 'O time caiu. Ninguém tira a chuteira, porque tirar é admitir que acabou.'],
    ['capitao', 'Já caí três vezes. Uma foi de bicicleta.'],
    ['eu', 'E como levanta?'],
    ['capitao', 'Segunda-feira. Seis horas.'],
    ['agente', 'O telefone está tocando. Atendo ou você quer ficar triste mais um pouco?', 'no telefone'],
    { pergunta: [
      { t: '“Eu fico e subo com eles”', fx: { fans: 6, trust: 4, bond: { capitao: 8 }, flag: 'fico', ...j({ humilde: 2 }) }, entao: [['capitao', 'Vou fingir que não ouvi.'], ['capitao', 'Ouvi.']] },
      { t: '“Atende”', fx: { agent: 2, trust: -3, fans: -3, ...j({ provocador: 1 }) }, entao: [['agente', 'Alô? Ele está arrasado, coitado. Quanto?', 'no telefone']] },
      { t: 'Não responder', fx: { attr: { composure: 0.5 }, morale: -2, bond: { capitao: 4 } }, entao: [[null, 'A luz apaga sozinha às onze. Vocês dois ainda estão lá.']] }] }] },

  { id: 'maca', cap: 4, abre: true, em: ['jogo', 'semana'], quando: (x) => x.p.inj && x.p.inj.weeks >= 4, titulo: 'A maca', sub: 'Departamento médico', resumo: 'Lesão longa. O telefone parou de tocar. Quem ligou assim mesmo foi {perto}.', falas: (x) => [
    { lugar: 'clinica', hora: 'tarde', gente: ['eu'] },
    [null, '{lesao}. O raio-X aceso na parede parece o mapa de uma cidade onde você não quer morar.'],
    ['medica', 'São {semanas} semanas. Ninguém encurta isso com força de vontade. Todo mundo tenta.', 'com o exame na mão'],
    ['eu', 'E se eu tentar?'],
    ['medica', 'Aí são {mais}.', 'com o exame na mão'],
    [null, 'O telefone tocava toda hora. Agora está quieto. Dois dias. Três. Então toca.'],
    x.perto === 'mae' ? ['mae', 'Já estou no ônibus. Não discute. Levei a panela.', 'no telefone'] : x.perto === 'binho' ? ['binho', 'Estou levando o pastel e o jogo de botão. E a minha mãe, que quer ver o raio-X.', 'no telefone']
      : x.perto === 'nonato' ? ['nonato', 'Joelho é portão. Emperra, range, e um dia abre.', 'do orelhão'] : ['duda', 'NÃO LÊ OS COMENTÁRIOS. Eu li. Já resolvi com todos eles.', 'no telefone'],
    { pergunta: [
      { t: 'Fazer tudo o que a doutora mandar', fx: { cura: 1, ...j({ trabalhador: 2 }) }, entao: [[null, 'Gelo, elástico, bicicleta, gelo. Você decorou o teto: tem cento e doze furinhos.'], ['medica', 'Uma semana a menos. Não conte para ninguém que foi disciplina.', 'com o exame na mão']] },
      { t: 'Receber visita todo dia', fx: { squad: 3, morale: 7, bond: { binho: 3, mae: 3 }, ...j({ boleiro: 1 }) }, entao: [[null, 'O elenco assinou a sua tala. {mate} desenhou um cavalo. Era para ser você.']] },
      { t: 'Fechar a porta e pensar', fx: { attr: { composure: 0.6, vision: 0.4 }, morale: -3 }, entao: [[null, 'Você viu quarenta jogos na televisão. No trigésimo, começou a ver o que o técnico via.']] }] }] },

  // ---------- capítulo 5 ----------
  { id: 'pais', cap: 5, abre: true, em: 'convoca', titulo: 'A camisa do país', sub: 'Concentração da seleção', resumo: 'Primeira convocação. Você dividiu o quarto com {colega}, que também não dormiu.', fx: { bond: { mae: 3, duda: 3 } }, falas: (x) => [
    { lugar: 'hotel', hora: 'noite', gente: ['colega', 'eu'] },
    [null, 'Duas camas, uma janela e {colega}, que já escolheu a da janela.'],
    ['colega', 'Você ronca?'],
    ['eu', 'Não.'],
    ['colega', 'Todo mundo diz isso.'],
    [null, 'Três da manhã. Ninguém ronca, porque ninguém dorme.'],
    ...(x.quarto ? [['colega', 'Meu pai escolheu o meu número antes de eu nascer. E o seu?'], ['eu', 'Minha mãe costurou. Por dentro também.'], ['colega', 'Por dentro. Que luxo.']]
      : [['colega', 'Primeira vez?'], ['eu', 'Dá para perceber?'], ['colega', 'Você dobrou a toalha do hotel. Duas vezes.']]),
    { pergunta: [
      { t: 'Mostrar o número por dentro da camisa', fx: { morale: 4, bond: { joia: x.quarto ? 10 : 0 }, ...j({ humilde: 1 }) }, entao: [[null, 'Ele passa o dedo na costura e devolve com cuidado, como quem devolve um copo cheio.']] },
      { t: '“Por que você não dorme?”', fx: { attr: { composure: 0.5 }, bond: { joia: x.quarto ? 7 : 0 } }, entao: [['colega', x.quarto ? 'Porque amanhã todo mundo vai ver se eu valho o sobrenome.' : 'Porque toda vez pode ser a última. Você descobre isso lá pela quinta.']] },
      { t: 'Apagar a luz', fx: { energy: 5, trust: 1, ...j({ trabalhador: 1 }) }, entao: [['colega', x.quarto ? 'Boa noite, Peneira.' : 'Boa noite, novato.']] }] },
    ['duda', 'VOCÊ TÁ NA LISTA. A MÃE TÁ PASSANDO A SUA CAMISA PELO TELEFONE', 'por mensagem']] },

  // ---------- capítulo 6 ----------
  { id: 'garoto', cap: 6, abre: true, em: 'semana', quando: (x) => x.age >= 30 && x.c.week >= 2 && x.garoto, titulo: 'O garoto da chuteira', sub: 'Porta da pensão', resumo: 'Dona Ivone pediu um favor: receber {garoto}, o menino novo, na porta da pensão.', falas: [
    { lugar: 'pensao', hora: 'noite', gente: ['eu', 'garoto'] },
    [null, 'Dona Ivone pediu um favor: alguém precisa receber o menino novo na porta.'],
    ['garoto', 'Boa noite. É aqui a vaga?'],
    [null, 'Uma mala, uma sacola de marmita e uma chuteira grande demais, com jornal na ponta.'],
    ['eu', 'Três regras. Café às seis. Banho curto. Ninguém liga para a mãe depois das dez.'],
    ['garoto', 'Por causa do barulho?'],
    ['eu', 'Por causa do choro.'],
    { pergunta: [
      { t: 'Contar do seu primeiro dia', fx: { squad: 4, morale: 4, ...j({ humilde: 1 }) }, entao: [['garoto', 'O senhor também não dormiu?'], ['eu', 'Senhor, não. E não.']] },
      { t: '“Eu chego às seis”', fx: { trust: 3, ...j({ trabalhador: 1 }) }, entao: [['garoto', 'Da manhã?'], ['eu', 'Se for coincidência, eu não comento.']] },
      { t: 'Dar uma chuteira do número dele', fx: { cash: -800, bond: { nonato: 6 }, ...j({ boleiro: 1 }) }, entao: [[null, 'Ele calça a nova e guarda o jornal da velha. Página de esporte. Dá sorte.']] }] },
    [null, 'Lá dentro, um colchão range em dó menor. Você sabe qual.']] },

  // ---------- epílogo ----------
  { id: 'chave', cap: 7, abre: true, titulo: 'A chave', sub: 'Campinho do Bairro Novo', resumo: 'Seu Nonato tirou a chave do pescoço e colocou na sua mão.', fx: { ganha: ['roupa', 'chave'] }, falas: (x) => [
    { lugar: 'portao', hora: 'madrugada', gente: ['nonato', 'eu'] },
    [null, 'Cinco e pouco da manhã. O portão está encostado.'],
    ['nonato', 'Está adiantado.'],
    ['eu', 'O senhor também.'],
    ['nonato', 'Veio devolver a chuteira?'],
    [null, 'Quarenta e dois. O jornal na ponta ainda é daquele ano.'],
    ['nonato', 'Aquela final eu joguei com o joelho estourado. Não contei para ninguém.'],
    ['eu', 'O senhor se arrepende?'],
    ['nonato', 'De ter jogado, nunca. De não ter contado, todo dia.'],
    [null, 'Ele tira o barbante do pescoço. A chave é mais leve do que parecia.'],
    ['nonato', 'Portão fechado não forma ninguém.'],
    ...FINAL[x.finais].map((t) => [null, t]),
    [null, 'Do outro lado da rua, uma criança espera. O tênis dela tem três buracos.'],
    { pergunta: [
      { t: 'Abrir o portão', entao: [[null, 'O portão range em dó menor.'], ['eu', 'Está adiantada.']] },
      { t: 'Dar a chave para ela abrir', entao: [[null, 'Ela gira para o lado errado, depois para o certo. O portão range em dó menor.'], ['nonato', 'Essa aprendeu mais rápido que você.']] },
      { t: 'Emprestar a chuteira', entao: [['eu', 'Jornal na ponta. Página de esporte.'], [null, 'Fica grande. Era para ficar.']] }] }] },
];
