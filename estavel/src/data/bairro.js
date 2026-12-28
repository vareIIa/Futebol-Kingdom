// O Bairro Novo antes do contrato (docs/terra-batida.md): os cartazes do mural, o que se compra
// na feira e os times do terrão, do ginásio e da rua. Quem faz as contas é career/rua.js.

export const SEMANAS = 16;
export const TURNOS = [{ nome: 'Terça', dia: 1 }, { nome: 'Quinta', dia: 3 }, { nome: 'Domingo', dia: 6 }];

// Os seis grupos em que se treina e se gasta ponto de nível.
export const GRUPOS = [
  { id: 'ritmo', nome: 'Ritmo', attrs: ['pace', 'accel'], treino: 'Seu Nonato marcou o tempo pelo sino da escola.' },
  { id: 'chute', nome: 'Chute', attrs: ['shooting', 'composure'], treino: 'Cem bolas no pneu pendurado. A última passou no meio.' },
  { id: 'passe', nome: 'Passe', attrs: ['passing', 'vision'], treino: 'Passe rasteiro no muro, sempre no mesmo tijolo.' },
  { id: 'drible', nome: 'Drible', attrs: ['dribbling', 'firstTouch'], treino: 'Doze latas em fila. Uma ainda está de pé, de pura teimosia.' },
  { id: 'defesa', nome: 'Defesa', attrs: ['tackling', 'heading'], treino: 'Bola alta, uma atrás da outra, até a testa aprender.' },
  { id: 'fisico', nome: 'Físico', attrs: ['strength', 'stamina'], treino: 'Ladeira, saco de areia e um “de novo” a cada volta.' },
];

// Cartaz do mural.
//   campo  modo, lugar e hora da partida (data/campos.js; jogo curto: futsal ou golzinho; grande: onze)
//   dias   turnos em que acontece · abre  fama que faltar para ele valer
//   paga   [certo, se ganhar] · ganha  pontos por atributo numa atuação nota 6,5
//   olheiro  o homem do boné vai ver · luz, kick, etapa  a ficha do jogo
export const CARTAZES = {
  futsal: {
    nome: 'Futsal', linhas: ['FUTSAL'], onde: 'Ginásio do Colégio', campo: ['futsal', 'ginasio', 'noite'], hora: 'noite', luz: 'night', kick: '20h', etapa: 'Cinco contra cinco', dias: [0, 1], quando: 'Terça e quinta', olheiro: true,
    xp: 80, paga: [40, 40], fama: 3, cansa: 16, ganha: { dribbling: 0.45, firstTouch: 0.45, accel: 0.3, passing: 0.35, vision: 0.25 },
    desc: 'Cinco de cada lado, bola pesada e parede perto. Ali ninguém tem tempo: tem pé.',
  },
  varzea: {
    nome: 'Várzea', linhas: ['VÁRZEA'], onde: 'Terrão do Poeira', campo: ['onze', 'terrao', 'manha'], hora: 'tarde', luz: 'day', kick: '9h', etapa: 'Domingo no terrão', dias: [2], quando: 'Domingo', olheiro: true,
    xp: 110, paga: [60, 90], fama: 5, cansa: 26, ganha: { strength: 0.45, stamina: 0.4, shooting: 0.4, heading: 0.4, composure: 0.3, tackling: 0.35 },
    desc: 'Onze contra onze, campo de terra, bola que quica torto e torcida em cima da linha.',
  },
  copa: {
    nome: 'Copa do Bairro', linhas: ['COPA DO', 'BAIRRO'], onde: 'Terrão do Poeira', campo: ['onze', 'terrao', 'manha'], hora: 'manha', luz: 'day', kick: '10h', dias: [2], quando: 'Domingo', olheiro: true, abre: 40,
    xp: 170, paga: [0, 150], fama: 9, cansa: 28, ganha: { strength: 0.55, stamina: 0.5, shooting: 0.55, heading: 0.5, composure: 0.45, tackling: 0.45 },
    desc: 'Dezesseis times, quatro domingos, uma taça maior que a estante. Perdeu, varre a arquibancada.',
  },
  pelada: {
    nome: 'Pelada', linhas: ['PELADA'], onde: 'Rua de Cima', campo: ['golzinho', 'rua', 'tarde'], hora: 'manha', luz: 'dusk', kick: '17h', etapa: 'Quem ganha fica', dias: [0, 1, 2], quando: 'Qualquer dia',
    xp: 45, paga: [0, 0], fama: 1, cansa: 8, ganha: { dribbling: 0.3, firstTouch: 0.2, pace: 0.25, accel: 0.2 },
    desc: 'Dois chinelos de trave e nenhum juiz. Acaba quando a mãe de alguém chama.',
  },
  treino: {
    nome: 'Treino', linhas: ['TREINO'], onde: 'Com seu Nonato', hora: 'madrugada', dias: [0, 1, 2], quando: 'Qualquer dia',
    xp: 50, paga: [0, 0], fama: 0, cansa: 12, foco: 0.85,
    desc: 'Ele abre o portão, aponta o defeito e fica quieto. Você escolhe o que melhorar.',
  },
  bico: {
    nome: 'Bico', linhas: ['BICO'], onde: 'Entrega da feira', hora: 'tarde', dias: [0, 1], quando: 'Terça e quinta',
    xp: 0, paga: [110, 0], fama: 0, cansa: 10,
    desc: 'Caixote, ladeira e troco contado. A chuteira nova não se compra sozinha.',
  },
};
export const DESCANSO = { nome: 'Descanso', rende: 36, frases: ['Almoço da mãe e perna para cima.', 'Dormiu dez horas. A Duda contou.', 'Sofá, ventilador e nenhuma ladeira.', 'Ficou em casa. A bola também.'] };
export const BICO = ['Vinte e duas entregas e uma melancia que fugiu na descida.', 'Dona Neide pagou com moeda. Pesou mais que o caixote.', 'Três ladeiras. Todas para cima, inclusive na volta.', 'O cachorro da farmácia já reconhece o seu passo.'];

// Copa do Bairro: quatro domingos. forca soma no nível do adversário.
export const FASES = [
  { nome: 'Oitavas', de: 'nas oitavas', forca: -2 }, { nome: 'Quartas', de: 'nas quartas', forca: -0.5 }, { nome: 'Semifinal', de: 'na semifinal', forca: 1 }, { nome: 'Final', de: 'na final', forca: 2.5 },
];
export const TACA = 800; // o que a taça paga, além da fase

// O que a fama abre, do mais fácil ao mais difícil.
export const FAMA = [
  { em: 0, nome: 'Ninguém sabe o seu nome' }, { em: 15, nome: 'Titular no terrão' }, { em: 40, nome: 'Convite para a Copa' }, { em: 45, nome: 'O homem do boné aparece' }, { em: 70, nome: 'O bairro inteiro comenta' },
];

// A feira de sábado. falta: atributos que caem em quem joga naquele chão sem o calçado certo.
export const FEIRA = [
  { id: 'tenis', nome: 'Tênis de futsal', preco: 160, efeito: 'Sem ele, domínio e arranque caem 4 na quadra', desc: 'Sola lisa, bico reforçado e cheiro de borracha nova.', falta: { em: 'futsal', attrs: ['firstTouch', 'accel'] } },
  { id: 'borracha', nome: 'Chuteira de borracha', preco: 240, efeito: 'Sem ela, arranque e chute caem 4 no terrão', desc: 'Trinta travinhas de borracha. O terrão come a de trava alta.', falta: { em: 'onze', attrs: ['accel', 'shooting'] } },
  { id: 'caneleira', nome: 'Caneleira', preco: 45, efeito: 'Metade das pancadas', desc: 'Papelão com elástico já foi solução. Agora é lembrança.' },
  { id: 'trincado', nome: 'Celular seminovo', preco: 380, efeito: 'Quem viu, compartilhou: 20% mais fama', desc: 'Tela trincada, câmera boa. O Binho já aprendeu a filmar deitado.', bem: ['celular', 'trincado'] },
  { id: 'magrela', nome: 'Magrela', preco: 900, efeito: 'O bico passa a pagar R$ 160', desc: 'Bicicleta de carteiro. Já conhece todas as ladeiras.', bem: ['carro', 'magrela'] },
  { id: 'casa', nome: 'Ajudar em casa', preco: 100, efeito: 'Laço com a sua mãe', desc: 'Ela não vai pedir. Também não vai devolver o abraço.', toda: true },
];
export const SEM_CALCADO = 4;
export const BICO_MAGRELA = 160;

// ---------- times ----------
// Mesmo formato dos de nations.js. forca: quanto o time fica acima ou abaixo do nível da semana.
const kit = (shirt, shorts, socks, gk, o) => ({ shirt, shorts, socks, gk, ...o });
const T = (id, name, short, art, forca, formation, k, shape, icon) => ({ id, name, short, art, forca, formation, kit: { ...k, crest: { shape, icon } }, alt: null });

// O primeiro de cada lista é o time dele.
export const TIMES = {
  onze: [
    T('unidos', 'Unidos do Bairro Novo', 'UBN', 'os', 1.5, '4-4-2', kit(0x1f6b4a, 0xf1e6c8, 0x1f6b4a, 0xe8a13a, { pattern: 'metade', p2: 0xf1e6c8, trim: 0xf1e6c8, num: 0x14171c }), 'escudo', 'ponte'),
    T('toninho', 'Amigos do Toninho', 'TON', 'os', -3, '4-4-2', kit(0xf3f5f4, 0xc7352b, 0xf3f5f4, 0x3a7d5a, { pattern: 'faixa', p2: 0xc7352b, trim: 0xc7352b, num: 0x15181c }), 'circulo', 'violao'),
    T('feira', 'Fim de Feira', 'FDF', 'o', -2, '4-3-3', kit(0xf2c230, 0x2f8f3e, 0xf2c230, 0x7a4fc0, { pattern: 'mangas', p2: 0x2f8f3e, trim: 0x2f8f3e, num: 0x14171c }), 'losango', 'flor'),
    T('caixa', 'Caixa-d’Água', 'CXA', 'a', -1, '4-2-3-1', kit(0x58b7d6, 0xf3f5f4, 0x58b7d6, 0xe85a4f, { pattern: 'listras', p2: 0xf3f5f4, trim: 0x17414f, num: 0x17414f }), 'escudo', 'onda'),
    T('ladeira', 'Estrela da Ladeira', 'ELA', 'a', 0, '4-4-2', kit(0x2456b8, 0xf3f5f4, 0x2456b8, 0xf0d43a, { pattern: 'liso', trim: 0xf3f5f4 }), 'redondo_faixa', 'estrela'),
    T('linha', 'Beira da Linha', 'BLI', 'a', 0.5, '3-5-2', kit(0x2b2f36, 0xf0b323, 0x2b2f36, 0x36c5f0, { pattern: 'faixa', p2: 0xf0b323, trim: 0xf0b323 }), 'hexagono', 'trem'),
    T('poeira', 'Poeira da Vila', 'POE', 'a', 1, '4-3-3', kit(0xc9803a, 0x5a3420, 0xc9803a, 0x8fd3ff, { pattern: 'ombros', p2: 0x5a3420, trim: 0x5a3420, num: 0x2a180e }), 'flamula', 'sol'),
    T('tijolo', 'Tijolo Quente', 'TIJ', 'o', 2, '4-4-2', kit(0xa83a24, 0xf1efe8, 0xa83a24, 0xb7e04a, { pattern: 'aros', p2: 0xf1efe8, trim: 0xf1efe8, num: 0x15181c }), 'hexagono', 'raio'),
    T('canela', 'Canela de Ferro', 'CDF', 'o', 3, '4-4-2', kit(0x15181c, 0x15181c, 0x8d949c, 0xf07a2a, { pattern: 'ombros', p2: 0x8d949c, trim: 0x8d949c, num: 0xf3f5f4 }), 'escudo', 'engrenagem'),
  ],
  futsal: [
    T('fundao', 'Turma do Fundão', 'FUN', 'a', 1, '', kit(0x5b2d8c, 0x1d2025, 0x5b2d8c, 0x57c7d8, { pattern: 'ombros', p2: 0xf6c71e, trim: 0xf6c71e, num: 0xf6c71e }), 'circulo', 'sino'),
    T('profes', 'Professores', 'PRO', 'os', -2.5, '', kit(0xe9dfc8, 0x6b4a2f, 0xe9dfc8, 0x3a7d5a, { pattern: 'liso', trim: 0x6b4a2f, num: 0x6b4a2f }), 'escudo', 'cafe'),
    T('terceiro', 'Terceiro B', '3ºB', 'o', -1, '', kit(0xe85a2a, 0x1d2025, 0xe85a2a, 0x8fd3ff, { pattern: 'faixa', p2: 0x1d2025, trim: 0x1d2025, num: 0xf3f5f4 }), 'flamula', 'raio'),
    T('exalunos', 'Ex-Alunos', 'EXA', 'os', 0.5, '', kit(0x173a66, 0xd9b13b, 0x173a66, 0xe85a4f, { pattern: 'mangas', p2: 0xd9b13b, trim: 0xd9b13b }), 'redondo_faixa', 'sino'),
    T('noturno', 'Noturno', 'NOT', 'o', 1.5, '', kit(0x14171c, 0x14171c, 0x8fd3ff, 0xf0d43a, { pattern: 'aros', p2: 0x2b5f7a, trim: 0x8fd3ff, num: 0x8fd3ff }), 'losango', 'lua'),
    T('vigias', 'Vigias da Noite', 'VIG', 'os', 2.5, '', kit(0x2f7d6e, 0x14171c, 0x2f7d6e, 0xe8733a, { pattern: 'liso', trim: 0xf1c40f, num: 0xf1c40f }), 'hexagono', 'farol'),
  ],
  golzinho: [
    T('cima', 'Rua de Cima', 'CIM', 'a', 0, '', kit(0xf3f5f4, 0x2b5fd9, 0xf3f5f4, 0xf3f5f4, { pattern: 'liso', trim: 0x2b5fd9, num: 0x2b5fd9 }), 'circulo', 'sol'),
    T('baixo', 'Rua de Baixo', 'BAI', 'a', -1, '', kit(0xc7352b, 0x1d2025, 0xc7352b, 0xc7352b, { pattern: 'liso', trim: 0xf3f5f4 }), 'circulo', 'lua'),
    T('escada', 'Turma da Escada', 'ESC', 'a', 0.5, '', kit(0x2f8f3e, 0xf3f5f4, 0x2f8f3e, 0x2f8f3e, { pattern: 'liso', trim: 0xf3f5f4 }), 'losango', 'montanha'),
    T('padaria', 'Esquina da Padaria', 'PAD', 'a', 1.5, '', kit(0xe0a43a, 0x6b3f1d, 0xe0a43a, 0xe0a43a, { pattern: 'liso', trim: 0x6b3f1d, num: 0x3a2110 }), 'escudo', 'cafe'),
  ],
};
export const BAIRRO_TEAMS = Object.fromEntries(Object.values(TIMES).flat().map((t) => [t.id, t]));

// O que se diz depois do jogo, por cartaz: ganhou, empatou (só na várzea) ou perdeu. [frase, (nós, eles) => cabe]:
// só quando o placar combina com ela.
export const FRASES = {
  futsal: {
    V: ['O zelador apagou a luz, e vocês ainda comemoravam.', 'A quadra ficou pequena para a turma do fundão.', ['Ganhou no detalhe. O detalhe calçava o seu número.', (a, b) => a - b < 3], ['Goleada. O zelador pediu para poupar o placar de pano.', (a, b) => a - b > 4]],
    D: ['Perdeu. A parede tabelou com o outro time.', 'O ginásio esvaziou rápido. A sua turma, também.', 'Não deu. A bola pesou mais do que ontem.', ['Goleada contra. O placar de pano ficou sem pano.', (a, b) => b - a > 4]],
  },
  varzea: {
    V: ['Terra até no bolso, e o bairro cantando no caminhão.', 'Ganhou no terrão, que não perdoa quem escorrega.', ['O gol da vitória ainda está subindo em forma de poeira.', (a, b) => a - b === 1], ['Goleada na terra. O goleiro deles pediu para trocar de lado.', (a, b) => a - b > 2]],
    E: ['Empate. A torcida entrou em campo para discutir com calma.', 'Ficou igual. O juiz saiu de bicicleta.', 'Um ponto, dois ralados e um churrasco de consolação.'],
    D: ['Perdeu. O quique torto escolheu lado.', 'A poeira baixou, e o placar continuava lá.', 'Não deu. O caminhão voltou em silêncio, menos o motor.', ['Levou de muito. Seu Nonato não disse nada, e todo mundo ouviu.', (a, b) => b - a > 2]],
  },
  copa: {
    V: ['Passou de fase. A lista de quem duvidava diminuiu.', 'Domingo que vem tem mais. O bairro já reservou o muro.', 'Classificado, com terra no dente.'],
    D: ['Eliminado. A vassoura da arquibancada já estava separada.', 'Acabou a Copa. A taça passou perto e nem olhou.', ['Caiu em pé, mas caiu.', (a, b) => b - a < 2]],
  },
  pelada: {
    V: ['Ganhou, e o perdedor buscou a bola no telhado.', ['Cinco gols e nenhum vidro. Dia perfeito.', (a) => a === 5], 'Quem ganha fica. Você ficou.'],
    D: ['Perdeu e saiu. Na rua, quem perde sai.', 'A mãe do dono da bola chamou na hora errada.', ['Tomou cinco. O portão da vizinha levou outro.', (a, b) => b === 5]],
  },
};
