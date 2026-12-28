// Os fios da história: sequências de visitas a alguém, uma por caminho (docs/historia.md,
// seções 4 e 6), mais a do Binho. Mesma forma de cena de historia.js, e ainda:
//   fio, passo   a ordem dentro do fio · lugar: em que ponto da cidade ela espera
//   espera       semanas desde o passo anterior (ou desde a chegada ao clube, no primeiro)
//   chama        [quem, recado] que chega no celular quando a cena fica disponível
// Ir até lá gasta uma folga. Nenhuma expira.
const j = (n) => ({ persona: n });

// Rótulo, cor do jeito que cada caminho soma e a pergunta que ele faz.
export const FIOS = {
  raiz: { nome: 'Raiz', titulo: 'A chave', com: 'nonato', soma: 'boleiro', pergunta: 'De quem é o lugar que fez você?' },
  vitrine: { nome: 'Vitrine', titulo: '312 seguidores', com: 'duda', soma: 'provocador', pergunta: 'Quanto de você é seu?' },
  suor: { nome: 'Suor', titulo: 'Seis da manhã', com: 'capitao', soma: 'trabalhador', pergunta: 'Até onde o corpo leva?' },
  casa: { nome: 'Casa', titulo: 'O ponto certo', com: 'mae', soma: 'humilde', pergunta: 'Quem cuida de quem cuidou?' },
  socio: { nome: 'Sócio', titulo: 'Quarenta e sete', com: 'binho', soma: null, pergunta: 'O que se deve a quem veio junto?' },
};

export const CENAS_DOS_FIOS = [
  // ---------- raiz: seu Nonato ----------
  { id: 'rede', fio: 'raiz', passo: 1, lugar: 'bairro', espera: 4, chama: ['nonato', 'Aqui é o Nonato. A rede furou. Não é pedido. É notícia.'], titulo: 'Rede furada', sub: 'Campinho do Bairro Novo', resumo: 'A rede do campinho furou. Seu Nonato não pediu nada, do jeito dele.', falas: [
    { lugar: 'campinho', hora: 'tarde', gente: ['nonato', 'eu'] },
    ['nonato', 'A rede furou.'],
    ['eu', 'Estou vendo, seu Nonato.'],
    ['nonato', 'Não estou pedindo.'],
    [null, 'Ele não está pedindo há vinte minutos.'],
    ['nonato', 'Gol sem rede vira discussão. Já teve casamento que acabou por isso.'],
    ['eu', 'Por causa de um gol?'],
    ['nonato', 'Foi gol. Eu estava lá.'],
    { pergunta: [
      { t: 'Comprar uma rede nova (R$ 900)', fx: { cash: -900, bond: { nonato: 10 }, fans: 1, ...j({ boleiro: 2 }) }, entao: [[null, 'Ele estende a rede no chão e confere nó por nó. São quatrocentos e doze.'], ['nonato', 'Falta um. Mas serve.']] },
      { t: 'Costurar a velha com ele', fx: { energy: -4, bond: { nonato: 12 }, morale: 3, ...j({ humilde: 1, boleiro: 1 }) }, entao: [[null, 'Duas horas de barbante. O seu nó é feio e não solta.'], ['nonato', 'Nó feio é o que segura.']] },
      { t: '“Mês que vem eu vejo isso”', fx: { bond: { nonato: -4 }, energy: 2 }, entao: [['nonato', 'Mês que vem também tem gol.']] }] }] },
  { id: 'placa', fio: 'raiz', passo: 2, lugar: 'bairro', espera: 9, chama: ['nonato', 'Puseram uma placa. Vem ler comigo. Eu li, mas posso ter lido errado.'], titulo: 'A placa', sub: 'Aviso da prefeitura', resumo: 'A prefeitura pendurou uma placa no campinho: FUTURO ESTACIONAMENTO.', falas: [
    { lugar: 'campinho', hora: 'tarde', gente: ['nonato', 'eu', 'binho'], p: { placa: true } },
    [null, 'FUTURO ESTACIONAMENTO. Quarenta vagas. A placa é maior do que o gol.'],
    ['nonato', 'Quarenta vagas. Aqui cabem vinte e dois. Com reserva, trinta.'],
    ['binho', 'Dá para sumir com essa placa de noite. Estou só pensando alto.'],
    ['nonato', 'Placa que some volta com guarda.'],
    [null, 'Um menino usa a placa de trave. Está dois a um.'],
    { pergunta: [
      { t: 'Gravar um vídeo ali mesmo', fx: { fans: 3, fol: 7, bond: { nonato: 4, binho: 3 }, flag: 'video', ...j({ provocador: 1, boleiro: 1 }) }, entao: [['binho', 'Grava de novo, sem o cachorro. Não. Grava só com o cachorro.'], [null, 'Oitenta mil pessoas agora sabem o nome do cachorro.']] },
      { t: 'Ir à prefeitura', fx: { energy: -4, bond: { nonato: 7 }, attr: { composure: 0.4 }, ...j({ trabalhador: 1, boleiro: 1 }) }, entao: [[null, 'Quatro guichês, duas senhas e um cafezinho. Você saiu com um protocolo do tamanho da placa.'], ['nonato', 'Protocolo serve de rede?']] },
      { t: 'Entrar no jogo dos meninos', fx: { energy: -4, morale: 6, bond: { nonato: 6 }, ...j({ boleiro: 2 }) }, entao: [[null, 'Regra nova: quem acerta o E de ESTACIONAMENTO escolhe o próximo time.']] }] }] },
  { id: 'estrelas', fio: 'raiz', passo: 3, lugar: 'bairro', espera: 8, chama: ['binho', 'a prefeitura vem ver se alguém usa o campinho. a gente precisa de MUITA gente usando o campinho'], titulo: 'Jogo das estrelas', sub: 'Bairro Novo, domingo', resumo: 'O fiscal veio ver se alguém usava o campinho. O bairro inteiro estava usando.', fx: { flag: 'campinho', fans: 2 }, falas: [
    { lugar: 'campinho', hora: 'manha', gente: ['binho', 'eu', 'nonato'] },
    [null, 'O fiscal trouxe uma prancheta. O bairro trouxe a cadeira, a avó e o bolo.'],
    ['binho', 'Público oficial: trezentos. Público segundo o moço do pastel: seiscentos.'],
    ['nonato', 'Nunca vi esse portão pequeno.'],
    [null, 'Faltam dois para completar um time. Todo mundo olha para você.'],
    { pergunta: [
      { t: 'Trazer o elenco do clube', fx: { fans: 5, fol: 6, squad: 2, trust: -2, energy: -5, ...j({ boleiro: 1, provocador: 1 }) }, entao: [[null, '{mate} foi de goleiro e tomou seis de um menino de nove anos. Pediu a camisa dele.']] },
      { t: 'Jogar no time dos meninos', fx: { bond: { nonato: 10 }, morale: 6, energy: -6, ...j({ boleiro: 2 }) }, entao: [[null, 'Perderam de sete a cinco. Na prancheta, o fiscal escreveu: “uso intenso”.']] },
      { t: 'Pagar uma arquibancada (R$ 8 mil)', fx: { cash: -8000, fans: 4, bond: { nonato: 8 }, ...j({ humilde: 2, boleiro: 1 }) }, entao: [[null, 'Três degraus, cem lugares e farpa de brinde. Agora não cabe carro nem se quisessem.']] }] },
    [null, 'Na segunda-feira, a placa ganhou um adesivo: SUSPENSO.'],
    ['nonato', 'Deixa aí. Serve de trave.']] },

  // ---------- vitrine: Duda e o Menino de Ouro ----------
  { id: 'conta', fio: 'vitrine', passo: 1, lugar: 'casa', espera: 5, quando: (x) => x.cel.alcance > 0, chama: ['duda', 'PRECISO TE CONTAR UMA COISA. Senta. SENTOU?'], titulo: 'A conta oficial', sub: 'Áudio de quatro minutos', resumo: 'Você já tinha uma conta oficial. A Duda respondia por ela fazia oito meses.', falas: (x) => [
    { lugar: x.L.home === 'fundos' ? 'quarto' : 'pensao', hora: 'noite', gente: ['eu'] },
    ['duda', 'Sabe a sua conta oficial na Resenha?', 'por áudio'],
    ['eu', 'Eu não tenho conta oficial.'],
    ['duda', 'Tem. Faz oito meses. São {fol} seguidores e um fã-clube em outra cidade.', 'por áudio'],
    ['eu', 'E quem responde as pessoas?'],
    ['duda', 'Você. Você é MUITO simpático, sabia?', 'por áudio'],
    [null, 'Você lê oito meses de você. Por escrito, você é mais engraçado.'],
    { pergunta: [
      { t: 'Deixar a Duda no comando', fx: { bond: { duda: 11 }, fol: 6, flag: 'dudaCuida', ...j({ humilde: 1, provocador: 1 }) }, entao: [['duda', 'SÉRIO? Tá. Regra um: você não escreve NADA sem eu ver antes.', 'por áudio']] },
      { t: 'Assumir a conta', fx: { bond: { duda: -2 }, fol: 9, ...j({ provocador: 2 }) }, entao: [['duda', 'A senha é o dia em que você chorou no filme do cachorro.', 'por áudio'], [null, 'Você acertou de primeira.']] },
      { t: 'Mandar apagar tudo', fx: { fol: -4, attr: { composure: 0.4 }, ...j({ trabalhador: 1 }) }, entao: [['duda', 'Apaguei.', 'por áudio'], ['duda', 'MENTIRA. Escondi. Quando você quiser, está aqui.', 'por áudio']] }] }] },
  { id: 'farinha', fio: 'vitrine', passo: 2, lugar: 'escritorio', espera: 8, quando: (x) => !!x.joia, chama: ['agente', 'Sessão de fotos dos jovens do campeonato. Você e {joia}, lado a lado. Camisa passada.'], titulo: 'Peneira é para farinha', sub: 'Sessão de fotos', resumo: '{joia}, o Menino de Ouro, cutucou você na sessão de fotos. Peneira, segundo ele, é para farinha.', falas: (x) => [
    { lugar: 'estudio', hora: 'tarde', gente: ['joia', 'eu'] },
    [null, '{joia}, o Menino de Ouro {do clubeJoia}. Ele já sabe onde fica a marca no chão.'],
    ['joia', x.viu('ourinho') ? 'Você é o do ginásio. Da peneira.' : 'Você é o da peneira.'],
    ['eu', 'Sou.'],
    ['joia', 'Curioso. Achei que peneira fosse para farinha.'],
    [null, 'O fotógrafo pede um sorriso. Os dois sorriem. Nenhum dos dois para a câmera.'],
    ['joia', '{golsJoia} neste ano. E você? Só para eu anotar certo.'],
    { pergunta: [
      { t: '“{golsEu}. Pergunta de novo em dezembro”', fx: { morale: 3, fol: 6, bond: { joia: 3 }, ...j({ provocador: 2 }) }, entao: [['joia', 'Vou pôr na agenda.'], [null, 'Ele pôs mesmo. Você viu.']] },
      { t: '“Farinha fica. O resto passa”', fx: { attr: { composure: 0.5 }, bond: { joia: 7 }, ...j({ humilde: 1, provocador: 1 }) }, entao: [[null, 'Ele demora um segundo a mais para responder.'], ['joia', 'Essa foi boa. Não espalha.']] },
      { t: 'Propor trocar de camisa na foto', fx: { fans: 3, fol: 5, bond: { joia: 8 }, ...j({ boleiro: 1 }) }, entao: [[null, 'Foi essa que saiu no jornal: um com o nome do outro. Ele guardou a sua. Não devolveu.']] }] }] },
  { id: 'marca', fio: 'vitrine', passo: 3, lugar: 'escritorio', espera: 9, quando: (x) => x.L.fol >= 12000, chama: ['agente', '{o sponsor} quer uma linha com o seu nome. Vem antes que eles descubram como se escreve.'], titulo: 'Marca própria', sub: 'Doze páginas para assinar', resumo: 'Boné, camiseta e uma caneca que fala. Faltava decidir quem manda no que leva o seu nome.', falas: [
    { lugar: 'escritorio', hora: 'tarde', gente: ['agente', 'eu'] },
    ['agente', 'Boné, camiseta e uma caneca que fala.'],
    ['eu', 'Fala o quê?'],
    ['agente', '“Bom dia, craque.” Em três idiomas. Um deles eles inventaram.'],
    ['duda', 'PERGUNTA QUEM DESENHA', 'no viva-voz'],
    ['agente', 'Você só assina. O resto é com eles.'],
    [null, 'São doze páginas. O seu nome aparece quarenta vezes. Numa delas, está escrito errado.'],
    { pergunta: [
      { t: 'Assinar como está', fx: { wage: 3, fol: 7, agent: 1, ...j({ provocador: 2 }) }, entao: [[null, 'A caneca vende mais do que a camisa. E não para de falar.']] },
      { t: 'Só se a Duda aprovar tudo', fx: { wage: 1.6, fol: 5, bond: { duda: 11 }, ...j({ humilde: 1, provocador: 1 }) }, entao: [['duda', 'REPROVADO. REPROVADO. REPROVADO. A caneca pode ficar.', 'no viva-voz']] },
      { t: 'Só se a mãe costurar', fx: { wage: 0.8, bond: { mae: 11 }, fans: 3, flag: 'maeCostura', ...j({ humilde: 2 }) }, entao: [['agente', 'Quantas ela faz por dia?'], ['eu', 'Boas? Quatro.'], ['agente', 'Edição limitada. Adorei. Vou sofrer, mas adorei.']] }] }] },

  // ---------- suor: o capitão ----------
  { id: 'seis', fio: 'suor', passo: 1, lugar: 'ct', espera: 3, chama: ['capitao', '6h. Portão dos fundos. Não é convocação.'], titulo: 'O portão do CT', sub: 'Seis da manhã', resumo: '{capitao} já corria quando você chegou. Correram vinte minutos sem uma palavra.', falas: [
    { lugar: 'ct', hora: 'madrugada', gente: ['capitao', 'eu'] },
    [null, 'Seis da manhã. O portão dos fundos está aberto, e já tem marca de chuteira no orvalho.'],
    ['capitao', 'Coincidência?'],
    ['eu', 'Coincidência.'],
    ['capitao', 'Então corre.'],
    [null, 'Vinte minutos sem uma palavra. É a conversa mais longa que vocês já tiveram.'],
    ['capitao', '{idade} anos. O joelho direito prevê chuva. O esquerdo, derrota.'],
    { pergunta: [
      { t: '“Por que você ainda vem?”', fx: { trust: 2, bond: { capitao: 9 }, attr: { composure: 0.4 }, ...j({ trabalhador: 2 }) }, entao: [['capitao', 'Porque no dia em que eu não vier, alguém vai reparar.'], ['capitao', 'E vai ter razão.']] },
      { t: 'Apostar uma corrida', fx: { attr: { stamina: 0.5 }, energy: -5, bond: { capitao: 5 }, ...j({ trabalhador: 1, provocador: 1 }) }, entao: [[null, 'Ele ganha. Não comemora. É pior.']] },
      { t: 'Levar café para os dois amanhã', fx: { squad: 2, bond: { capitao: 8 }, ...j({ humilde: 1, trabalhador: 1 }) }, entao: [['capitao', 'Sem açúcar.'], [null, 'É o mais perto de “obrigado” que existe na língua dele.']] }] }] },
  { id: 'prova', fio: 'suor', passo: 2, lugar: 'casa', espera: 7, quando: (x) => x.age <= 23, chama: ['mae', 'A prova do supletivo é quinta. Eu sei porque a Duda sabe. Beijo, sua mãe.'], titulo: 'A prova de matemática', sub: 'Quinta-feira, 19h', resumo: 'Treino físico às três, prova de matemática às sete. As pernas não quiseram opinar.', falas: (x) => [
    { lugar: x.L.home === 'fundos' ? 'quarto' : 'pensao', hora: 'noite', gente: ['eu'] },
    [null, 'Quinta-feira, três da tarde: treino físico. Quinta-feira, sete da noite: matemática.'],
    [null, 'Questão um: um ônibus sai às 5h40. Questão dois: a sua perna esquerda não responde.'],
    ['duda', 'Regra de três é igual a escanteio: olha para onde a bola VAI ESTAR', 'no telefone'],
    ['mae', 'O que está na cabeça ninguém tira. O que está na perna, tiram toda quarta e domingo.', 'no telefone'],
    { pergunta: [
      { t: 'Fazer a prova cansado mesmo', fx: { energy: -6, attr: { vision: 0.5, composure: 0.3 }, bond: { mae: 9 }, flag: 'estuda', ...j({ trabalhador: 2 }) }, entao: [[null, 'Sete e meio. A Duda pediu a prova para emoldurar. A sua mãe já tinha comprado a moldura.']] },
      { t: 'Pedir para remarcar', fx: { bond: { mae: -2 }, trust: 1, ...j({ humilde: 1 }) }, entao: [['mae', 'Remarcado. Anotei no calendário. De caneta.', 'no telefone']] },
      { t: 'Faltar e dormir', fx: { energy: 9, bond: { mae: -7 }, morale: -2 }, entao: [[null, 'Ela não brigou. Mandou uma foto da parede, com o prego já no lugar.']] }] }] },
  { id: 'intervalo', fio: 'suor', passo: 3, lugar: 'ct', espera: 9, quando: (x) => x.age >= 19 && x.me.trust >= 58, chama: ['tecnico', 'Preciso de você no vestiário. Não é bronca. Se fosse bronca, eu ligava.'], titulo: 'Quem fala no intervalo', sub: 'Jogo-treino', resumo: 'Dois a zero para eles. {coach} abriu a boca, fechou a boca e olhou para você.', falas: [
    { lugar: 'vestiario', hora: 'tarde', gente: ['coach', 'eu', 'capitao'] },
    [null, 'Intervalo. Dois a zero para eles. {coach} abre a boca, fecha a boca e larga a prancheta.'],
    ['coach', 'Hoje eu não falo nada. Alguém fala?'],
    [null, 'Vinte pares de olhos no chão. Um ventilador que range. {capitao} olha para você e espera.'],
    { pergunta: [
      { t: '“Quem está inteiro corre por quem não está”', fx: { squad: 5, trust: 3, ...j({ trabalhador: 2 }) }, entao: [['capitao', 'Ouviram. Cadarço e campo.'], [null, 'Três a dois. Ele não falou mais nada até o ônibus. Lá, sentou do seu lado.']] },
      { t: 'Contar a do Nonato e a rede', fx: { squad: 4, morale: 4, bond: { nonato: 3 }, ...j({ humilde: 1, trabalhador: 1 }) }, entao: [[null, 'Alguém ri. Depois outro. No segundo tempo, ninguém discutiu gol nenhum.'], ['coach', 'Quem é Nonato?']] },
      { t: '“Quem quiser perder, perde sozinho”', fx: { trust: 3, squad: -2, attr: { composure: 0.5 }, ...j({ provocador: 1, trabalhador: 1 }) }, entao: [[null, 'Silêncio. Três a dois. Ninguém agradeceu, e ninguém esqueceu.']] }] }] },

  // ---------- casa: Dona Nair ----------
  { id: 'goteira', fio: 'casa', passo: 1, lugar: 'bairro', espera: 4, chama: ['duda', 'A mãe mandou NÃO te contar. Então estou contando: TEM GOTEIRA EM CIMA DA MÁQUINA'], titulo: 'Goteira', sub: 'Sala da sua mãe', resumo: 'Três baldes na sala. Sua mãe disse que era decoração.', falas: [
    { lugar: 'sala', hora: 'tarde', gente: ['mae', 'eu'], p: { goteira: true } },
    [null, 'Três baldes na sala. O maior tem um vaso de flor do lado, para disfarçar.'],
    ['mae', 'É só quando chove.'],
    ['eu', 'E quando chove, mãe?'],
    ['mae', 'De março a março.'],
    ['duda', 'EU DISSE QUE ELE IA REPARAR NOS BALDES', 'do quarto'],
    { pergunta: [
      { t: 'Pagar o telhado (R$ 3.200)', fx: { cash: -3200, bond: { mae: 10 }, ...j({ humilde: 2 }) }, entao: [['mae', 'Vou anotar. Um dia eu pago.'], ['eu', 'Já pagou, mãe.']] },
      { t: 'Subir e consertar com o Binho', fx: { energy: -6, bond: { mae: 7, binho: 5 }, morale: 3, ...j({ boleiro: 1, humilde: 1 }) }, entao: [[null, 'Vocês taparam quatro buracos e abriram um. Mas o novo é pequeno.']] },
      { t: 'Respeitar o “não precisa”', fx: { bond: { mae: -5 }, attr: { composure: 0.2 } }, entao: [[null, 'Você vai embora de sapato molhado. Ela finge que não viu. Você também.']] }] }] },
  { id: 'maquina', fio: 'casa', passo: 2, lugar: 'bairro', espera: 9, chama: ['mae', 'Vem almoçar domingo. Não é nada. É lasanha. Beijo, sua mãe.'], titulo: 'A máquina vendida', sub: 'Gaveta dos garfos', resumo: 'No fundo da gaveta, um recibo: uma máquina de costura, vendida quando você tinha nove anos.', falas: [
    { lugar: 'sala', hora: 'tarde', gente: ['mae', 'eu'] },
    [null, 'Procurando um garfo, você acha um recibo: VENDIDA, uma máquina de costura. Você tinha nove anos.'],
    ['eu', 'A senhora vendeu a máquina?'],
    ['mae', 'Comprei de volta. Levou dois anos.'],
    ['eu', 'Vendeu por quê?'],
    ['mae', 'Você queria uma chuteira. A primeira. Durou quatro meses, lembra?'],
    [null, 'Da chuteira você lembra. Da máquina ninguém tinha falado.'],
    { pergunta: [
      { t: 'Dar uma máquina nova (R$ 6.800)', fx: { cash: -6800, bond: { mae: 13 }, ...j({ humilde: 2 }) }, entao: [['mae', 'Tem mais botão do que eu tenho paciência.'], [null, 'Onze da noite, e ela ainda está testando os botões.']] },
      { t: 'Lavar a louça em silêncio', fx: { bond: { mae: 9 }, morale: 2, ...j({ humilde: 1 }) }, entao: [['mae', 'Esse prato já estava limpo.'], ['eu', 'Eu sei.']] },
      { t: '“Quanto custou?”', fx: { bond: { mae: 4 }, attr: { composure: 0.5 }, ...j({ trabalhador: 1 }) }, entao: [['mae', 'A máquina ou a chuteira?'], [null, 'Ela não responde nenhuma das duas.']] }] }] },
  { id: 'uniformes', fio: 'casa', passo: 3, lugar: 'bairro', espera: 11, quando: (x) => x.me.cash >= 45000, chama: ['duda', 'A MÃE TEVE UMA IDEIA. Ela não vai te contar. EU NÃO CONTEI NADA'], titulo: 'Dona Nair Uniformes', sub: 'Salão da rua de baixo', resumo: 'A mãe achou um salão vazio e mediu a parede com o antebraço. Cabem seis máquinas.', fx: { flag: 'oficina' }, falas: [
    { lugar: 'oficina', hora: 'manha', gente: ['mae', 'eu'] },
    [null, 'Um salão vazio na rua de baixo. Ela mede a parede com o antebraço.'],
    ['mae', 'Cabem seis máquinas. Oito, se ninguém respirar.'],
    ['mae', 'A rua de cima pediu vinte camisas. A de baixo soube e pediu vinte e uma.'],
    ['eu', 'A senhora está abrindo uma empresa?'],
    ['mae', 'Estou medindo uma parede.'],
    { pergunta: [
      { t: 'Pagar tudo (R$ 40 mil)', fx: { cash: -40000, bond: { mae: 10 }, ...j({ humilde: 2 }) }, entao: [['mae', 'Sócio, não. Cliente. E cliente paga adiantado.']] },
      { t: 'Entrar de sócio (R$ 20 mil)', fx: { cash: -20000, bond: { mae: 14 }, flag: 'socioMae', ...j({ trabalhador: 1, humilde: 1 }) }, entao: [['mae', 'Então senta e prega botão.'], [null, 'Você pregou onze. Ela refez nove.']] },
      { t: 'Arranjar o primeiro cliente grande', fx: { trust: -1, fans: 2, bond: { mae: 9 }, ...j({ provocador: 1, humilde: 1 }) }, entao: [[null, 'O clube pediu trinta coletes. Ela entregou trinta e um. “O outro é para o seu técnico.”']] }] }] },

  // ---------- sócio: Binho ----------
  { id: 'telefonema', fio: 'socio', passo: 1, lugar: 'bairro', espera: 6, chama: ['binho', 'mano, passa na barraca do pastel. é assunto. ASSUNTO assunto'], titulo: 'O telefonema', sub: 'Barraca do pastel', resumo: 'O Binho pediu dois pastéis e não tocou no dele. Era sério.', falas: (x) => [
    { lugar: 'rua', hora: 'tarde', gente: ['binho', 'eu'] },
    [null, 'O Binho pediu dois pastéis e não tocou no dele. É grave.'],
    x.me.flags.pacto ? ['binho', 'Lembra do ônibus? Quem passar puxa o outro.'] : ['binho', 'Não estou cobrando nada. Estou só comentando alto.'],
    ['binho', 'O seu clube precisa de alguém na rouparia. Ou no gramado. Ou para carregar água.'],
    ['binho', 'Eu carrego muita água. Pergunta para qualquer um.'],
    { pergunta: [
      { t: 'Falar com o clube por ele', fx: { trust: -2, bond: { binho: 15 }, flag: 'binhoClube', ...j({ humilde: 2 }) }, entao: [['binho', 'Eu começo segunda?'], ['eu', 'Começou ontem. Você está atrasado.']] },
      { t: 'Pagar um curso para ele (R$ 2.500)', fx: { cash: -2500, bond: { binho: 10 }, flag: 'binhoCurso', ...j({ trabalhador: 1 }) }, entao: [['binho', 'Curso de quê?'], ['eu', 'Do que você quiser.'], ['binho', 'Perigoso. Eu quero muita coisa.']] },
      { t: '“Deixa eu me firmar primeiro”', fx: { bond: { binho: -8 }, trust: 2 }, entao: [['binho', 'Claro. Firma aí.'], [null, 'Ele embrulha o pastel no guardanapo e leva para casa.']] }] }] },
  { id: 'filmes', fio: 'socio', passo: 2, lugar: 'laje', espera: 9, chama: ['binho', 'filmei uma coisa. não é para rir. PODE rir. mas não é para rir'], titulo: 'Binho Filmes', sub: 'Lençol, projetor e onze cadeiras', resumo: 'O Binho projetou um filme num lençol. Era sobre os seus pés, e era bom.', falas: [
    { lugar: 'laje', hora: 'noite', gente: ['binho', 'eu'] },
    [null, 'Um lençol, um projetor emprestado e onze cadeiras. Na tela, você, do jeito que ele vê.'],
    ['binho', 'Filmei da arquibancada o ano todo. Só os seus pés.'],
    ['eu', 'Só os pés?'],
    ['binho', 'O rosto todo mundo filma.'],
    [null, 'É bom. É muito bom. Você não sabia que os seus pés ficavam tristes.'],
    { pergunta: [
      { t: 'Contratar o Binho Filmes (R$ 4 mil)', fx: { cash: -4000, bond: { binho: 12 }, fol: 8, flag: 'binhoFilmes', ...j({ provocador: 1 }) }, entao: [['binho', 'Precisa de nota fiscal?'], ['duda', 'PRECISA', 'no telefone']] },
      { t: 'Pedir um filme do campinho', fx: { bond: { binho: 9, nonato: 6 }, fans: 2, flag: 'binhoFilmes', ...j({ boleiro: 1 }) }, entao: [[null, 'Ninguém tinha visto o portão daquele lado. Nem seu Nonato.']] },
      { t: '“Filma o rosto também”', fx: { bond: { binho: 3 }, fol: 10, flag: 'binhoFilmes', ...j({ provocador: 2 }) }, entao: [['binho', 'Aí vira propaganda.'], ['binho', 'Está bem. Mas de perfil.']] }] }] },
  { id: 'papel', fio: 'socio', passo: 3, lugar: 'bairro', espera: 12, chama: ['binho', 'achei uma coisa arrumando a gaveta. passa aqui?'], titulo: 'O número de papel', sub: 'Arquibancada do campinho', resumo: 'O Binho guardou o número 47 {daProva}. Ia jogar fora num dia bom.', falas: [
    { lugar: 'arquibancada', hora: 'tarde', gente: ['binho', 'eu'] },
    [null, 'Quarenta e sete. O papel está amarelo, com o furo do alfinete.'],
    ['binho', 'Guardei para jogar fora num dia bom.'],
    ['eu', 'E hoje é um dia bom?'],
    ['binho', 'É. Só que aí eu fiquei com pena do papel.'],
    [null, 'Ele ri antes de você, como sempre. Depois para.'],
    ['binho', 'Sabe o que é engraçado? Eu nem joguei mal.'],
    { pergunta: [
      { t: '“Eu vi. Você jogou bem”', fx: { bond: { binho: 13 }, morale: 3, ...j({ humilde: 1 }) }, entao: [['binho', 'Demorou, hein.']] },
      { t: 'Pedir o número para você', fx: { bond: { binho: 11 }, attr: { composure: 0.5 }, ...j({ boleiro: 1 }) }, entao: [[null, 'Agora ele anda dentro da sua caneleira. Ninguém sabe. O Binho sabe.']] },
      { t: 'Chamar para bater uns pênaltis', fx: { bond: { binho: 10 }, morale: 5, energy: -3, ...j({ boleiro: 1 }) }, entao: [[null, 'Ele bate de três dedos, no ângulo. O goleiro era você.'], ['binho', 'Escreve aí, homem do boné: QUARENTA E SETE!']] }] }] },
];
