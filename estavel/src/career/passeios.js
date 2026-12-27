// A cidade: os lugares que se visitam nas folgas e o que se faz em cada um. Só dado; quem
// cobra, sorteia e aplica é vida.js. O desenho de cada lugar está em src/ui/arte/lugares.js.
//
// Lugar: { id, nome, desc, hora, portas }   portas: outras telas que se abrem dali
//   ('loja:carro', 'guarda-roupa', 'barbearia'...), sem gastar folga.
// Ato: { id, lugar, t: rótulo, d: a linha embaixo dele,
//   custo R$ (ou x => R$) · folga dias que gasta (1) · cada semanas até poder de novo (1)
//   quando(x) aparece? · trava(x) motivo de estar fechado, ou nada
//   fx sempre · fim: [{ p: peso, se(x), fx, r }] sorteia um desfecho
//   modos: [{ t, fx, fim }] se antes é preciso escolher o jeito · cena: abre uma cena da história
//   jogo: abre um programa que se joga (jogos.js) }
// fx: as chaves de events-player.js mais as da vida (docs/vida.md): bond laço · fol seguidores
//   · foco pontos no foco do treino · viagem ônibus até o Bairro Novo.
// x: contextoVida(c), em vida.js.
const j = (n) => ({ persona: n });

// O passeio muda com a paisagem da cidade.
export const PASSEIO = {
  mar: ['Calçadão', 'Areia de um lado, sorvete do outro. Escolha difícil.', 'Viu um barco sair, o barco voltar e não pensou em tabela nenhuma.'],
  serra: ['Mirante', 'A cidade cabe na palma da mão. O frio, não.', 'A neblina subiu, cobriu a cidade e devolveu tudo no mesmo lugar.'],
  sertao: ['Praça da Feira', 'Sombra disputada, água de coco e conversa comprida.', 'Um senhor explicou a chuva de 74 inteira. Valeu cada gota.'],
  rio: ['Cais', 'Barco, rede e um vira-lata que manda em todo mundo.', 'O rio passou. Você ficou. Fazia tempo que não era o contrário.'],
  campo: ['Praça do Coreto', 'Banco de madeira, viola e um relógio que atrasa de propósito.', 'A banda ensaiou a mesma música nove vezes. Na décima, você já cantava.'],
  minas: ['Ladeira do Trilho', 'Sobe devagar, desce rezando. O bonde não passa desde 61.', 'Desceu a ladeira pensando na vida. Subiu pensando só na ladeira.'],
  cidade: ['Parque do Lago', 'Prédio em volta, pato no meio. O pato é o dono.', 'Dividiu o pão com o pato. Ele não achou suficiente.'],
};

export const LUGARES = [
  { id: 'casa', nome: 'Casa', desc: '', hora: 'noite', portas: ['guarda-roupa', 'garagem', 'loja:casa'] },
  { id: 'ct', nome: 'Centro de treinamento', desc: 'O portão da frente abre às oito. O dos fundos, às seis.', hora: 'manha', portas: [] },
  { id: 'bairro', nome: 'Bairro Novo', desc: 'Duas horas de estrada. Ninguém trocou a fechadura.', hora: 'tarde', portas: [] },
  { id: 'galeria', nome: 'Galeria Central', desc: 'Roupa, celular, barbeiro e uma escada rolante que está descansando.', hora: 'tarde', portas: ['loja:roupa', 'loja:celular', 'barbearia'] },
  { id: 'patio', nome: 'Assombro Motores', desc: 'Todo carro tem nome de assombração. A garantia não cobre susto.', hora: 'tarde', portas: ['loja:carro'] },
  { id: 'imobiliaria', nome: 'Chave Virada', desc: 'Você muda de cidade, a imobiliária vira a chave, e a casa continua sua.', hora: 'manha', portas: ['loja:casa'] },
  { id: 'escritorio', nome: 'Escritório do empresário', desc: 'Dois telefones, uma planta de plástico e um plano para você.', hora: 'tarde', portas: ['loja:projeto'] },
  { id: 'radio', nome: 'Rádio Barranco', desc: 'Marlene Couto monta o estúdio onde tiver tomada.', hora: 'manha', portas: [] },
  { id: 'passeio', nome: 'Passeio', desc: '', hora: 'tarde', portas: [] },
  { id: 'laje', nome: 'Laje da pensão', desc: 'Cordão de lâmpada, caixa de som e vista para tudo.', hora: 'noite', portas: [] },
  { id: 'kart', nome: 'Kartódromo Pneu Careca', desc: 'Vale tudo, menos chegar atrasado amanhã.', hora: 'noite', portas: [] },
];

const casaGrande = (x) => !['familia', 'clube'].includes(x.casa.tipo) && x.casa.id !== 'quitinete';

export const ATOS = [
  // ---------- casa ----------
  { id: 'dormir', lugar: 'casa', t: 'Dormir até tarde', d: 'Sem despertador, sem treino, sem culpa.', fx: { morale: 1 }, fim: [
    { p: 9, se: (x) => x.casa.id === 'fundos', fx: { energy: 6 }, r: 'O galo do vizinho discordou do plano às cinco em ponto.' },
    { p: 9, se: (x) => x.casa.id === 'pensao', fx: { energy: 7 }, r: 'O colchão rangeu em dó menor até você decorar a música e dormir.' },
    { p: 3, fx: { energy: 10 }, r: 'Acordou às onze e ficou procurando um despertador que não tocou.' },
    { p: 3, fx: { energy: 11 }, r: 'Doze horas de sono. O travesseiro deixou a marca até o treino.' },
    { p: 2, fx: { energy: 9, bond: { mae: 1 } }, r: 'Sonhou que perdia o ônibus. Acordou, conferiu, e hoje não tinha ônibus.' }] },
  { id: 'receita', lugar: 'casa', t: 'Fazer a receita da mãe', d: 'Ela dita por telefone. As medidas são “um tanto” e “até dar”.', custo: 45, cada: 2, fx: { bond: { mae: 3 }, morale: 3 }, fim: [
    { r: 'Ficou quase igual. Faltou uma coisa que ela não quis dizer o que era.' }, { r: 'Esqueceu o sal. Ela descobriu pelo telefone, só pelo seu silêncio.' }, { fx: { energy: 2 }, r: 'Rendeu para três dias. Você comeu em um.' }] },
  { id: 'botao', lugar: 'casa', t: 'Campeonato de botão com o Binho', d: 'Ele traz o campo, a torcida e o regulamento dele.', cada: 2, quando: (x) => x.bond('binho') >= 35, fx: { bond: { binho: 4 }, morale: 4 }, fim: [
    { r: 'Perdeu de cinco. O Binho narrou os cinco.' }, { r: 'Ganhou no último lance. Ele pediu revisão, e não existe câmera.' }, { r: 'O goleiro dele é uma caixa de fósforos. Pegou tudo.' }] },
  { id: 'turma', lugar: 'casa', t: 'Chamar o elenco para almoçar', d: 'Cabem todos, se ninguém respirar fundo.', custo: 380, cada: 4, quando: casaGrande, fx: { squad: 3, morale: 4, energy: -2, ...j({ boleiro: 0.5 }) }, fim: [
    { r: '{mate} trouxe a sobremesa, a esposa, os filhos e a sogra.' }, { r: 'A lasanha queimou. Pediram pizza e juraram que foi a melhor lasanha do ano.' }, { fx: { trust: 1 }, r: '{coach} apareceu “só para dar um abraço” e lavou a louça.' }] },

  // ---------- centro de treinamento ----------
  { id: 'extra', lugar: 'ct', t: 'Ficar depois do treino', d: 'Meia hora só sua, no foco da semana.', trava: (x) => x.p.inj && 'Primeiro sare.', fx: { foco: 0.16, trust: 0.8, energy: -7, hurt: 0.006, ...j({ trabalhador: 0.5 }) }, fim: [
    { r: 'O vigia apagou metade dos refletores. Você fingiu que não viu.' }, { fx: { trust: 1 }, r: '{coach} passou, olhou o relógio e anotou alguma coisa.' }, { r: 'Vinte bolas no mesmo canto. A vigésima primeira também.' }, { fx: { squad: 1 }, r: '{mate} viu e ficou junto. Ninguém combinou nada.' }] },
  { id: 'chutes', lugar: 'ct', t: 'Cem chutes de fora da área', d: 'Conta quem recolhe as bolas. Quem recolhe é você.', cada: 2, trava: (x) => x.p.inj && 'Primeiro sare.', fx: { attr: { shooting: 0.2, composure: 0.08 }, energy: -6, ...j({ trabalhador: 0.5 }) }, fim: [
    { r: 'Sessenta e dois no alvo, trinta e sete fora e um na janela da cozinha.' }, { r: 'A barreira de lata perdeu por goleada. Pediu para não ser identificada.' }, { fx: { morale: 2 }, r: 'O centésimo bateu na trave, na outra trave e entrou. Você parou ali.' }] },
  { id: 'video', lugar: 'ct', t: 'Ver vídeo com o analista', d: 'Ele pausa. Você entende. Às vezes nessa ordem.', cada: 2, fx: { attr: { vision: 0.2, composure: 0.08 }, trust: 0.8, energy: 1 }, fim: [
    { r: 'Quarenta minutos do mesmo escanteio. No fim, você viu o zagueiro que ninguém via.' }, { r: 'Ele pausou bem no lance em que você estava de costas. Quatro vezes.' }, { r: 'Descobriu que olha para o chão antes de errar. Agora vai ter de errar olhando para a frente.' }] },
  { id: 'roupeiro', lugar: 'ct', t: 'Ajudar seu Dirceu na rouparia', d: 'Quarenta camisas, oitenta meias e uma história por peça.', cada: 2, fx: { squad: 1.5, morale: 2, ...j({ humilde: 0.6 }) }, fim: [
    { r: 'Dobrou quarenta camisas. Seu Dirceu redobrou trinta e nove.' }, { r: 'Ele contou a final do gramado alagado. Na versão dele, choveu para cima.' }, { fx: { trust: 1 }, r: 'Descobriu quem no elenco guarda a mesma meia desde a estreia. Vai levar o segredo consigo.' }] },

  // ---------- Bairro Novo ----------
  { id: 'almoco', lugar: 'bairro', t: 'Almoçar com a mãe', d: 'Tem lugar na mesa. Sempre teve.', fx: { viagem: true, bond: { mae: 6, duda: 2 }, morale: 5, ...j({ humilde: 0.4 }) }, fim: [
    { r: 'Arroz, feijão, bife e um interrogatório completo.' }, { r: 'Ela fez comida para dois e ficou olhando você comer por três.' }, { r: 'Você levou uma marmita embora. E outra. E uma sacola só para as marmitas.' }, { fx: { cash: -60 }, r: 'Duda anunciou, do quarto, que a mesada dela está congelada desde a sua estreia.' }] },
  { id: 'campinho', lugar: 'bairro', t: 'Ajudar seu Nonato no campinho', d: 'Cal, balde, rastelo e pouca conversa.', fx: { viagem: true, bond: { nonato: 6 }, fans: 0.6, energy: -3, ...j({ boleiro: 0.5 }) }, fim: [
    { r: 'Pintaram as linhas com cal. Ficaram tortas, e ninguém discutiu.' }, { r: 'Ele ficou meia hora sem falar. Depois disse: “Está bom.” Era sobre tudo.' }, { fx: { morale: 3 }, r: 'Vinte meninos pediram para você escolher os times. Foi a escalação mais difícil do ano.' }] },
  { id: 'pelada', lugar: 'bairro', t: 'Jogar a pelada do campinho', d: 'O contrato proíbe. O contrato nunca jogou ali.', cada: 2, trava: (x) => x.p.inj && 'Machucado, só se for de juiz.', fx: { viagem: true, bond: { binho: 3, nonato: 2 }, morale: 6, energy: -8, hurt: 0.02, ...j({ boleiro: 0.8 }) }, fim: [
    { p: 3, r: 'Cinco gols e um dedo ralado. O goleiro tinha oito anos e não perdoou.' }, { p: 3, fx: { attr: { dribbling: 0.15 } }, r: 'Caneta, chapéu e vaia. No campinho, vaia é aplauso.' }, { p: 2, fx: { trust: -2 }, r: 'Alguém filmou. {coach} já viu três vezes e ainda não riu.' }] },
  { id: 'pastel', lugar: 'bairro', t: 'Pastel com o Binho', d: 'De carne, para os dois. Tradição não se discute.', custo: 18, fx: { viagem: true, bond: { binho: 6 }, morale: 4 }, fim: [
    { r: 'Ele ainda acha que o segredo de tudo é o pastel. Os números não desmentem.' }, { r: 'O moço da barraca não deixou você pagar. O Binho aproveitou e pediu mais dois.' }, { r: 'Falaram de tudo por duas horas. De futebol, quatro minutos.' }] },

  // ---------- galeria ----------
  { id: 'vitrine', lugar: 'galeria', t: 'Passear sem comprar nada', d: 'É possível. Já foi feito.', fx: { morale: 3 }, fim: [
    { p: 3, se: (x) => x.me.fans < 55, r: 'Experimentou três tênis e devolveu os três. O vendedor já chama você pelo nome. Errado, mas chama.' }, { p: 3, se: (x) => x.me.fans >= 55, fx: { fans: 0.8, fol: 2 }, r: 'Pararam você nove vezes em cinquenta metros. Na décima, era o segurança. Também queria foto.' },
    { p: 2, fx: { energy: 2 }, r: 'A escada rolante continua parada. O aviso diz “em manutenção” desde que você nasceu.' }] },
  { id: 'autografos', lugar: 'galeria', t: 'Tarde de autógrafos', d: 'Uma mesa, uma caneta e uma fila que não acaba.', cada: 4, trava: (x) => x.me.fans < 55 && 'Com a torcida em 55, a galeria põe a mesa.', fx: { fans: 3, fol: 4, energy: -4, ...j({ humilde: 0.5 }) }, fim: [
    { r: 'A fila deu a volta na galeria. No fim dela, sua tia, de boné, para disfarçar.' }, { r: 'Assinou trezentas camisas. A última era do rival. Assinou assim mesmo.' }, { fx: { morale: 2 }, r: 'Uma senhora pediu para escrever “para o Osvaldo”. Osvaldo era o cachorro, e estava lá.' }] },

  // ---------- Assombro Motores ----------
  { id: 'autoescola', lugar: 'patio', t: 'Fazer a autoescola Ponto Morto', d: 'Fica na porta ao lado. Não é coincidência.', custo: 2900, quando: (x) => !x.L.licence && !x.me.flags.aulas, trava: (x) => x.age < 18 && 'Só aos dezoito. Volta com bolo.', cena: 'carteira' },
  { id: 'exame', lugar: 'patio', t: 'Fazer a prova prática', d: 'As aulas já estão pagas. Falta a baliza.', quando: (x) => !x.L.licence && !!x.me.flags.aulas && !x.viu('carteira'), cena: 'carteira' },
  { id: 'refazer', lugar: 'patio', t: 'Refazer a prova da baliza', d: 'O cone ainda não superou a última. Você já.', custo: 120, quando: (x) => !x.L.licence && !!x.me.flags.aulas && x.viu('carteira'), jogo: 'baliza' },
  { id: 'volta', lugar: 'patio', t: 'Dar uma volta de teste', d: 'O vendedor vai junto. Ele diz que é pela companhia.', cada: 3, quando: (x) => x.L.licence, fx: { morale: 4 }, fim: [
    { r: 'Deu a volta no quarteirão em onze minutos. O vendedor envelheceu dois anos.' }, { r: 'Ligou o limpador de para-brisa em vez da seta. Todo mundo entendeu o recado.' }, { fx: { fol: 1 }, r: 'Um menino gritou “é ele!”. O carro era do vizinho dele. Você também serviu.' }] },

  // ---------- Chave Virada ----------
  { id: 'decorado', lugar: 'imobiliaria', t: 'Visitar o decorado', d: 'Sonhar é grátis. O cafezinho também.', cada: 3, fx: { morale: 3 }, fim: [
    { r: 'A fruta era de cera. Você descobriu do jeito difícil.' }, { r: 'O corretor abriu a torneira para mostrar a pressão da água. Ninguém conseguiu fechar.' }, { r: 'Tinha uma estante cheia de livros. Você puxou um. Era a estante inteira.' }] },

  // ---------- escritório ----------
  { id: 'cafe', lugar: 'escritorio', t: 'Tomar um café com {agent}', d: 'Ele fala de futuro. O café é do passado.', cada: 2, fx: { agent: 0.8, morale: 1 }, fim: [
    { r: 'Ele atendeu quatro ligações no telefone riscado. Nenhuma era de verdade.' }, { r: 'Falou de números por uma hora. Você guardou um: duas xícaras.' }, { r: 'Anotou tudo o que você quer da carreira. Num guardanapo, mas anotou.' }] },
  { id: 'campanha', lugar: 'escritorio', t: 'Gravar uma campanha', d: 'O cachê sobe com os seguidores e com o estilo.', cada: 3, trava: (x) => x.L.fol < 1500 && 'As marcas ligam a partir de 1.500 seguidores.', fx: { cache: 1, energy: -5, trust: -0.6, ...j({ provocador: 0.5 }) }, fim: [
    { p: 3, r: '{o sponsor} pediu naturalidade. Foram dezenove tentativas de naturalidade.' }, { p: 2, fx: { fol: 5 }, r: 'Você segurou o produto de cabeça para baixo. Foi ao ar assim, e deu certo.' }, { p: 2, r: 'Três horas de maquiagem para uma foto do pé.' }] },
  { id: 'papeis', lugar: 'escritorio', t: 'Arrumar os papéis com a contadora', d: 'Dona Ofélia não perdoa recibo amassado.', cada: 8, quando: (x) => x.me.cash >= 20000, fx: { wage: 0.12, energy: -1, ...j({ trabalhador: 0.3 }) }, fim: [
    { r: 'Ela achou três cobranças em dobro e a assinatura de uma revista de pesca.' }, { r: 'Você pagava academia em duas cidades. Não ia a nenhuma.' }] },

  // ---------- rádio ----------
  { id: 'entrevista', lugar: 'radio', t: 'Dar entrevista para a Marlene', d: 'Ao vivo, sem corte e com fio solto.', cada: 3, modos: [
    { t: 'Falar do time', fx: { trust: 1.5, squad: 1, ...j({ humilde: 0.6 }) }, fim: [{ r: 'Ela cronometrou: quarenta segundos sem falar de si. Recorde da casa.' }, { r: 'Você elogiou onze pessoas e o motorista do ônibus. O motorista ligou.' }] },
    { t: 'Falar de você', fx: { fans: 3, fol: 4, trust: -1, ...j({ provocador: 0.7 }) }, fim: [{ r: '“Minha gente, esse menino não tem modéstia. E nem precisa!”' }, { r: 'Você disse que faz chover. À tarde, choveu. A audiência dobrou.' }] },
    { t: 'Contar uma do Bairro Novo', fx: { fans: 2, bond: { nonato: 2, binho: 2 }, ...j({ boleiro: 0.6 }) }, fim: [{ r: 'Contou a da janela da dona Lurdes. Dona Lurdes ligou no ar e cobrou o vidro.' }, { r: 'Contou a do cachorro que era lateral-esquerdo. Ela pediu a escalação completa.' }] }] },
  { id: 'narrar', lugar: 'radio', t: 'Narrar a várzea com a Marlene', d: 'Ela dá o microfone. Devolver é outra história.', cada: 5, quando: (x) => x.me.count.goals > 0, fx: { morale: 4, fans: 1.5, fol: 2, ...j({ boleiro: 0.5 }) }, fim: [
    { r: 'Gritou um gol por vinte e dois segundos. Estava impedido.' }, { r: 'Elogiou muito o camisa 4. O camisa 4 era o gandula.' }] },

  // ---------- passeio ----------
  { id: 'correr', lugar: 'passeio', t: 'Correr sem cronômetro', d: 'Só até ali. Depois, só até ali.', trava: (x) => x.p.inj && 'Primeiro sare.', fx: { attr: { stamina: 0.14 }, morale: 2, energy: -4 }, fim: [
    { r: 'Um senhor de setenta anos passou por você. Duas vezes.' }, { r: 'Cinco quilômetros, duas fotos e um cachorro que gostou do seu ritmo.' }, { r: 'Esqueceu o tempo e lembrou do caminho.' }] },
  { id: 'nada', lugar: 'passeio', t: 'Sentar e não fazer nada', d: 'Mais difícil do que parece.', fx: { morale: 4, energy: 3 }, fim: [
    { p: 3, r: '{passeio}' }, { p: 1, r: 'Tomou um sorvete inteiro sem olhar o celular. Ele vibrou de ciúme.' }, { p: 1, r: 'Dormiu sentado. Acordou com um passarinho dando a escalação.' }] },
  { id: 'foto', lugar: 'passeio', t: 'Fazer a foto do dia', d: 'A luz boa dura quatro minutos.', trava: (x) => !x.cel.alcance && 'O Tijolão não tem câmera. Tem lanterna, com sorte.', fx: { fol: 3, morale: 1 }, fim: [
    { r: 'Esperou vinte minutos pela luz certa. Saiu com o dedo na frente.' }, { fx: { fol: 3 }, r: 'Ficou tão boa que a Duda perguntou quem tirou.' }, { r: 'Um pombo posou melhor do que você. Os comentários são só sobre ele.' }] },
  { id: 'dois', lugar: 'passeio', t: 'Sair a dois', d: 'Sem jornal, sem tabela, sem pressa.', custo: 160, cada: 2, quando: (x) => !!x.me.flags.namoro, fx: { morale: 7, energy: -1 }, fim: [
    { r: 'Falaram de tudo, menos de impedimento. Foi de propósito.' }, { r: 'Pediram a conta e o garçom pediu uma foto. Dos dois. Ele não sabia quem era você.' }] },

  // ---------- laje ----------
  { id: 'altinha', lugar: 'laje', t: 'Altinha na laje', d: 'Quatro andares até a rua. A bola não sabe disso.', trava: (x) => x.p.inj && 'De tala, só na torcida.', fx: { morale: 2, squad: 0.5, energy: -3, ...j({ boleiro: 0.4 }) }, jogo: 'altinha' },
  { id: 'roda', lugar: 'laje', t: 'Roda de samba', d: 'Guaraná, tamborim e gente que canta melhor do que joga.', cada: 2, fx: { morale: 6, squad: 1, energy: -6, ...j({ boleiro: 0.8 }) }, fim: [
    { p: 3, r: 'Tocou tamborim. O tamborim pediu desculpa.' }, { p: 3, r: 'A vizinha de baixo bateu no teto com a vassoura, no tempo certo. Entrou para o grupo.' }, { p: 2, fx: { trust: -2 }, r: '“Vou embora cedo”, disse você, à uma da manhã. {coach} marcou treino às sete.' }] },
  { id: 'festa', lugar: 'laje', t: 'Festa com lista na porta', d: 'Do outro lado da rua. Seu nome está na lista, se o tênis deixar.', custo: 900, cada: 3, quando: (x) => x.age >= 18, trava: (x) => (x.estilo < 26 ? 'Na porta, olharam o seu tênis por tempo demais. Pede estilo 26.' : null), fx: { fol: 7, morale: 4, energy: -9, trust: -1, ...j({ provocador: 0.9 }) }, fim: [
    { r: 'Três pessoas famosas perguntaram quem você era. Duas já sabiam.' }, { r: 'Anunciaram o seu nome na entrada. Errado, mas com luz de efeito.' }, { fx: { fans: -1 }, r: 'Saiu na coluna de sábado, de olho fechado. A Duda recortou.' }] },

  // ---------- kart ----------
  { id: 'kart', lugar: 'kart', t: 'Kart com o elenco', d: 'Quem perder leva a chuteira dos outros por uma semana.', custo: 180, cada: 2, trava: (x) => x.p.inj && 'De tala não entra.', fx: { squad: 2.5, morale: 4, energy: -3, hurt: 0.005 }, jogo: 'kart' },
  { id: 'recorde', lugar: 'kart', t: 'Tentar o recorde da pista', d: 'Está escrito a giz: 38s90. Assinado: “impossível”.', custo: 60, trava: (x) => x.p.inj && 'De tala não entra.', fx: { morale: 2, energy: -2 }, jogo: 'recorde' },
];
