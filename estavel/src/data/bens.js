// O que o craque compra para morar, andar e telefonar: casas, carros e celulares.
// Dados puros, sem DOM. O motor (src/career/vida.js) cobra e aplica; quem desenha é
// src/ui/arte/objetos.js, pelos mesmos ids. A roupa está em roupas.js.
//
// estilo   soma no estilo de quem tem · mes: custo por mês

// tipo: 'familia' (onde a história começa) | 'clube' (o clube paga) | 'aluguel' (só o mês) | 'compra'
// rest: fôlego a mais na semana · calm: fase ruim passa mais rápido · vagas: carros na garagem
export const CASAS = [
  { id: 'fundos', nome: 'Quartinho dos fundos', bairro: 'Bairro Novo', tipo: 'familia', preco: 0, mes: 0, rest: 0, calm: 0, vagas: 1, estilo: 0, desc: 'Você, a máquina de costura e o galo do vizinho.' },
  { id: 'pensao', nome: 'Pensão da Dona Ivone', bairro: 'Atrás do estádio', tipo: 'clube', preco: 0, mes: 0, rest: 0, calm: 0, vagas: 1, estilo: 0, desc: 'O clube paga. O colchão range em dó menor.' },
  { id: 'quitinete', nome: 'Quitinete no centro', bairro: 'Centro', tipo: 'aluguel', preco: 0, mes: 900, rest: 0.02, calm: 0, vagas: 1, estilo: 2, desc: 'Da cama dá para abrir a geladeira. É vantagem.' },
  { id: 'apartamento', nome: 'Apartamento no centro', bairro: 'Centro', tipo: 'aluguel', preco: 0, mes: 2900, rest: 0.03, calm: 0, vagas: 1, estilo: 5, desc: 'Dois quartos, uma varanda e um vizinho que toca trombone.' },
  { id: 'vila', nome: 'Casa de vila', bairro: 'Bairro das Casas', tipo: 'compra', preco: 380e3, mes: 900, rest: 0.05, calm: 1, vagas: 2, estilo: 7, desc: 'Quintal, mangueira e um portão que só fecha com jeito.' },
  { id: 'loft', nome: 'Loft na fábrica velha', bairro: 'Distrito das Oficinas', tipo: 'compra', preco: 950e3, mes: 3500, rest: 0.05, calm: 0, vagas: 2, estilo: 14, desc: 'Já fez parafuso. Agora faz eco.' },
  { id: 'piscina', nome: 'Casa com piscina', bairro: 'Alto do Condomínio', tipo: 'compra', preco: 2.6e6, mes: 9e3, rest: 0.08, calm: 1, vagas: 4, estilo: 18, desc: 'Muro alto, água azul e um síndico de prancheta.' },
  { id: 'cobertura', nome: 'Cobertura', bairro: 'O prédio mais alto', tipo: 'compra', preco: 6.5e6, mes: 22e3, rest: 0.09, calm: 1, vagas: 4, estilo: 24, desc: 'A cidade inteira embaixo. O elevador já sabe o seu nome.' },
  { id: 'sitio', nome: 'Sítio com campo', bairro: 'Quarenta minutos de estrada', tipo: 'compra', preco: 18e6, mes: 45e3, rest: 0.12, calm: 2, vagas: 8, estilo: 20, desc: 'Rede na varanda, trave no fundo e celular sem sinal.' },
];

// Assombro Motores: todo modelo tem nome de assombração. cores: [nome, cor, cor2 (detalhe)].
// folga: folgas a mais por semana (0.5: semana sim, semana não) · cnh: precisa de carteira
export const CARROS = [
  { id: 'magrela', nome: 'Magrela', linha: 'Bicicleta de carteiro', preco: 900, mes: 0, folga: 0.5, cnh: false, estilo: 1, desc: 'Já entregou muita carta. Chega sempre, e chega aquecida.', cores: [['Amarela', 0xf2b52c, 0x1d2025], ['Verde', 0x1f7a4f, 0xf1efe8], ['Vermelha', 0xc7352b, 0xf1efe8]] },
  { id: 'saci', nome: 'Saci', linha: 'Microcarro de três rodas', preco: 14900, mes: 120, folga: 1, cnh: true, estilo: 3, desc: 'Três rodas e nenhum complexo. Estaciona dentro de outra vaga.', cores: [['Vermelho', 0xd8392c, 0xf1efe8], ['Creme', 0xefe0c0, 0x7a4a2a], ['Azul-piscina', 0x49b8c4, 0xf1efe8]] },
  { id: 'caipora', nome: 'Caipora', linha: 'Jipinho', preco: 46e3, mes: 350, folga: 1, cnh: true, estilo: 7, desc: 'Sobe barranco, desce barranco e some no mato.', cores: [['Oliva', 0x5f6b3a, 0xd9c7a3], ['Areia', 0xd0b27a, 0x3a2a1c], ['Laranja', 0xe8642c, 0x1d2025]] },
  { id: 'boto', nome: 'Boto', linha: 'Sedã', preco: 98e3, mes: 700, folga: 1, cnh: true, estilo: 11, desc: 'Elegante de noite. De dia, ninguém lembra de ter visto.', cores: [['Branco', 0xf3f1ea, 0x9aa3ab], ['Rosa-antigo', 0xd98f94, 0xf1efe8], ['Grafite', 0x3a4048, 0xc9ccd1]] },
  { id: 'lobisomem', nome: 'Lobisomem 72', linha: 'Cupê antigo restaurado', preco: 260e3, mes: 2400, folga: 1, cnh: true, estilo: 17, desc: 'Só mostra a que veio em noite de lua cheia. O vizinho sabe quais são.', cores: [['Preto', 0x1b1c20, 0xe0a92e], ['Vinho', 0x6d1a2b, 0xe9dcc6], ['Azul-noite', 0x1f2f66, 0xf1efe8]] },
  { id: 'curupira', nome: 'Curupira', linha: 'Utilitário elétrico', preco: 340e3, mes: 1100, folga: 1, cnh: true, estilo: 15, desc: 'Silencioso. A câmera de ré é melhor do que a da frente.', cores: [['Verde-mata', 0x23603f, 0xf26a2c], ['Cinza', 0x8a9199, 0x1d2025], ['Laranja', 0xee6a2a, 0x1d2025]] },
  { id: 'mula', nome: 'Mula sem Cabeça', linha: 'Conversível', preco: 690e3, mes: 3200, folga: 1, cnh: true, estilo: 21, desc: 'Perdeu a capota e nunca mais procurou.', cores: [['Vermelho', 0xc42a22, 0xf4d21f], ['Amarelo', 0xf4c51f, 0x1d2025], ['Creme', 0xeadfc4, 0x8a2f2a]] },
  { id: 'boitata', nome: 'Boitatá', linha: 'Superesportivo', preco: 2.9e6, mes: 14e3, folga: 1, cnh: true, estilo: 27, desc: 'Vai de zero a cem antes de você terminar de ler isto.', cores: [['Fogo', 0xf0531c, 0x1a1a1d], ['Verde-cobra', 0x2fae5b, 0x15171a], ['Preto', 0x17181c, 0xf0531c]] },
];

// apps além de mensagens, notícias e história, que todo aparelho tem · alcance: quanto cada postagem rende em seguidor
export const CELULARES = [
  { id: 'tijolao', nome: 'Tijolão', preco: 0, mes: 0, alcance: 0, estilo: 0, apps: [], cor: 0x2e3a34, desc: 'Liga, desliga e serve de peso de papel. A bateria dura um turno inteiro.' },
  { id: 'trincado', nome: 'Seminovo de tela trincada', preco: 380, mes: 40, alcance: 1, estilo: 1, apps: ['resenha', 'banco'], cor: 0x24262b, desc: 'Dá para ler quase tudo. O resto se imagina.' },
  { id: 'pirilampo', nome: 'Pirilampo 4', preco: 2100, mes: 80, alcance: 1.25, estilo: 5, apps: ['resenha', 'banco'], cor: 0x1f4a3b, desc: 'Câmera boa e lanterna melhor ainda.' },
  { id: 'grande', nome: 'Pirilampo Grande', preco: 7900, mes: 120, alcance: 1.5, estilo: 9, apps: ['resenha', 'banco'], cor: 0x26356b, desc: 'Não cabe no bolso. Cabe no ego.' },
  { id: 'folheado', nome: 'Pirilampo Folheado', preco: 64e3, mes: 120, alcance: 1.6, estilo: 19, apps: ['resenha', 'banco'], cor: 0xd3a233, desc: 'Faz a mesma coisa, folheado a ouro.' },
];

const por = (lista) => (id) => lista.find((x) => x.id === id) || null;
export const casa = por(CASAS), carro = por(CARROS), celular = por(CELULARES);
