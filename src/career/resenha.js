// Resenha, a rede social do celular: o que ele pode postar, o que respondem e o que os outros
// postam. Só dado. Um post por semana, e quem conta seguidor e curtida é vida.js.
// fx: as chaves de docs/vida.md (ou x => fx) · so: comentário que só cabe naquele tipo de post
const j = (n) => ({ persona: n });

export const POSTS = {
  treino: { t: 'Foto do treino', d: 'Suor, cone e um “bora” na legenda.', fx: { fol: 3, trust: 0.6, ...j({ trabalhador: 0.4 }) }, legendas: ['Hoje foi dia de perna. Amanhã é dia de não sentir a perna.', 'O galo do CT acordou depois de mim.', 'Cem chutes. O da foto foi o cento e um.', 'Treino não mente. O cone, às vezes.'] },
  zoeira: { t: 'Zoeira', d: 'Rende mais seguidor. E mais técnico olhando torto.', fx: { fol: 6, fans: 0.8, trust: -0.8, ...j({ provocador: 0.5 }) }, legendas: ['Procura-se a bola que o nosso zagueiro chutou no domingo. Pode estar em outro estado.', 'O capitão sorriu hoje. Tenho testemunha, não tenho foto.', 'Meu quarto dos fundos tem mais acústica do que certos estádios por aí.', 'Aprendi três idiomas com a caneca de um amigo. Um deles não existe.'] },
  look: { t: 'Look do dia', d: 'Quanto mais estilo, mais gente para.', fx: (x) => ({ fol: 2 + Math.min(8, Math.round(x.estilo / 7)), ...j({ provocador: 0.3 }) }), legendas: ['A camisa é nova. A cara de sono é a de sempre.', 'Combinei o tênis com o cone.', 'Minha mãe olhou, respirou e disse: “É uma roupa.”', 'Vesti primeiro, entendi depois.'] },
  bairro: { t: 'Foto do Bairro Novo', d: 'Sem filtro. O campinho nunca precisou.', fx: { fol: 2, fans: 1, bond: { nonato: 1, binho: 1 }, ...j({ boleiro: 0.4 }) }, legendas: ['O melhor gramado em que já joguei não tem grama.', 'Aqui o impedimento é decidido no grito. Funciona.', 'Portão aberto. Bom dia.', 'A linha está torta porque a vida é assim. E porque eu pintei.'] },
  gol: { t: 'O gol, de todos os ângulos', d: 'Inclusive o ângulo do Binho, que filmou o próprio pé.', quando: (x) => !!x.last && x.last.goals > 0, fx: { fol: 8, fans: 1, ...j({ provocador: 0.3 }) }, legendas: ['Entrou. O resto é detalhe.', 'Chutei onde eu queria. Quer dizer, perto.', 'Se olhar bem, dá para ouvir a minha mãe.', 'Dedicado a quem estava comprando pastel na hora.'] },
};

export const COMENTARIOS = [
  { de: 'tia.sonia', t: 'Lindo! Está comendo direito?' },
  { de: 'duda.sem.filtro', t: 'EU QUE TIREI A FOTO' },
  { de: 'binho_filmes', t: 'eu tava do lado e cortaram meu braço' },
  { de: 'zagueiro.de.sofa', t: 'No meu tempo isso era lateral.' },
  { de: 'gato.impedimento', t: 'miau (adiantado)' },
  { de: 'vizinho.do.trombone', t: 'Parabéns. Toco uma para você às seis.' },
  { de: 'fa.clube.oficial', t: 'Somos 41! Éramos 42, o Jorge mudou de ideia!' },
  { de: 'dona.lurdes', t: 'E a minha janela?' },
  { de: 'contadora.ofelia', t: 'Guardou a nota fiscal?' },
  { de: 'marlene.couto', t: 'MINHA GENTE!' },
  { de: 'moco.do.pastel', t: 'Tem fiado seu aqui. Brincadeira. Tem mesmo.' },
  { de: 'analista.de.bar', t: 'Curti, mas com ressalvas táticas.' },
  { de: 'goleiro.anonimo', t: 'Hoje não. Amanhã talvez.' },
  { de: 'capitao', t: 'Dorme.' },
  { de: 'zagueiro.de.sofa', t: 'Cone também marca, hein.', so: 'treino' },
  { de: 'cone.oficial', t: 'Eu não autorizei o uso da minha imagem.', so: 'treino' },
  { de: 'preparador', t: 'Amanhã tem mais. Essa foi a parte fácil.', so: 'treino' },
  { de: 'assessoria', t: 'A gente combinou de avisar antes.', so: 'zoeira' },
  { de: 'zagueiro', t: 'A bola foi encontrada. Obrigado a todos.', so: 'zoeira' },
  { de: 'costureira.nair', t: 'A barra está torta. Beijo, sua mãe.', so: 'look' },
  { de: 'moco.dos.tenis', t: 'Esse eu vendi! Esse eu vendi!', so: 'look' },
  { de: 'duda.sem.filtro', t: 'Troca a meia. TROCA A MEIA', so: 'look' },
  { de: 'menino.da.rua.de.cima', t: 'Você deve um gol pra gente', so: 'bairro' },
  { de: 'portao.do.campinho', t: 'nhéééc', so: 'bairro' },
  { de: 'goleiro.do.outro.time', t: 'Obrigado por escolher o meu melhor ângulo.', so: 'gol' },
  { de: 'trave.esquerda', t: 'Passei perto de participar.', so: 'gol' },
];

// O que mais está na tela naquela semana. quando(x): só aparece se fizer sentido.
export const FEED = [
  { de: '{joia}', t: 'Mais um dia. Mais um par de chuteiras. Agradeço à equipe da luz.' },
  { de: '{joia}', t: 'Perguntaram qual é o meu segredo. É o horário.' },
  { de: 'Binho', t: 'vendo bicicleta. ainda não tenho, mas vendo' },
  { de: 'Binho', t: 'alguém aí entende de geladeira? pergunta de amigo. o amigo é a geladeira' },
  { de: 'Rádio Barranco', t: 'HOJE TEM! Não sabemos ainda o quê, mas TEM!' },
  { de: 'Rádio Barranco', t: 'Achamos o dono do guarda-chuva de domingo. Era o árbitro.' },
  { de: 'Prefeitura', t: 'A escada rolante da galeria volta na próxima semana. Este aviso é automático desde 2011.' },
  { de: 'Prefeitura', t: 'O buraco da rua doze foi promovido a lago. Traga a família.', quando: (x) => x.c.week > 8 },
  { de: 'Assombro Motores', t: 'Chegou um Saci zero. Três rodas de garantia.' },
  { de: 'Assombro Motores', t: 'Quem deixou um Lobisomem ligado no pátio, favor buscar antes de escurecer.' },
  { de: 'Chave Virada', t: 'Apartamento com vista. Da vista falamos pessoalmente.' },
  { de: 'Galeria Central', t: 'Meia por meio preço. A outra meia, inteira.' },
  { de: 'Torcida organizada do sofá', t: 'Três volantes no domingo? A minha avó escalaria melhor. Ela escalou, e era melhor.' },
  { de: 'Torcida organizada do sofá', t: 'Hoje ninguém reclama. Amanhã a gente vê.', quando: (x) => !!x.last && x.last.result === 'V' },
  { de: 'Torcida organizada do sofá', t: 'Desligamos a televisão aos 40. Religamos aos 41.', quando: (x) => !!x.last && x.last.result === 'D' },
  { de: 'Dona Ivone', t: 'Pensão com vaga. Café às seis. O colchão canta.', quando: (x) => x.L.home !== 'pensao' },
  { de: '{sponsor}', t: 'Use o cupom CRAQUE e ganhe um cupom.' },
  { de: 'Sindicato dos Gandulas', t: 'Lembramos que a bola volta mais rápido quando se pede por favor.' },
  { de: 'Dona Nair Uniformes', t: 'Aceitamos encomenda. Não aceitamos palpite na gola.', quando: (x) => !!x.me.flags.oficina },
  { de: 'Fiscal da rua doze', t: 'Domingo joguei de zagueiro. Uso intenso confirmado.', quando: (x) => !!x.me.flags.campinho },
];
