// Times inventados. Nomes, cores e notas são próprios do jogo: nada aqui
// imita clube, escudo ou uniforme real.
//
// kit: camisa, calção, meião e camisa do goleiro (hexadecimal).
// alt: segundo uniforme, usado pelo visitante quando as camisas se confundem.
// Campos opcionais do uniforme (desenho dos jogadores, src/render/anim/body/):
//   pattern: 'liso' | 'listras' | 'aros' | 'faixa' | 'mangas' | 'ombros' | 'metade'
//   p2: segunda cor do padrão · trim: gola, punhos e frisos · num: cor do número
//   crest: { shape: 'escudo' | 'circulo' | 'losango', icon } — escudo inventado.
// Sem eles o uniforme sai liso, com acabamento derivado das cores.
// captain (opcional): posição (slot) do capitão de linha; ganha a braçadeira.
// names (opcional): sobrenomes inventados por posição (slot 0 = goleiro), nas costas.
// ratings: 0 a 100; a simulação decide como cada nota pesa.
//
// Campos da carreira (src/career/), também úteis para a tela de escolha:
//   division: 1 | 2 (de onde o clube começa) · city · stadium: { name, capacity }
//   paisagem: 'mar' | 'serra' | 'sertao' | 'rio' | 'campo' | 'minas' | 'cidade' (o mapa e o
//     passeio da cidade na carreira)
//   founded: ano · rival: id do rival e derby: nome do clássico entre os dois
//   reputation: 0 a 100 · money: caixa inicial (R$) · intro: uma frase
//   art: artigo do nome ('a' | 'o' | 'os'), para montar frase: "gol da Maré Alta"
//   style: 'posse' | 'contra' | 'pressao' | 'retranca' | 'pontas' | 'bolaaerea'
//     | 'equilibrado' (vira a tática da máquina em career/lineup.js)
// Os oito primeiros não mudam de índice nem de dados: os testes dependem deles.

export const TEAM_DB = [
  {
    id: 'mare', name: 'Maré Alta', short: 'MAR', formation: '4-3-3',
    kit: { shirt: 0x14a3a0, shorts: 0x0f1e2e, socks: 0x14a3a0, gk: 0xf2c230, pattern: 'faixa', p2: 0x0f1e2e, trim: 0xf2f4f7, crest: { shape: 'escudo', icon: 'onda' } },
    alt: { shirt: 0xf2f4f7, shorts: 0x14a3a0, socks: 0xf2f4f7, gk: 0xf2c230, pattern: 'liso', trim: 0x14a3a0, num: 0x0f1e2e, crest: { shape: 'escudo', icon: 'onda' } },
    captain: 4, names: ['Arrais', 'Coral', 'Brisa', 'Tainha', 'Restinga', 'Marujo', 'Varela', 'Anzol', 'Seixas', 'Maresia', 'Pitanga'],
    ratings: { attack: 78, midfield: 74, defense: 70, pace: 82 },
    division: 1, city: 'Enseada Alta', paisagem: 'mar', stadium: { name: 'Arena da Ressaca', capacity: 31200 }, founded: 1934, rival: 'farol', derby: 'Clássico do Litoral',
    reputation: 79, money: 21e6, style: 'pontas', art: 'a', intro: 'Time de maresia no pulmão: ataca pelos lados e só para quando a maré baixa.',
  },
  {
    id: 'trovao', name: 'Vale do Trovão', short: 'TRO', formation: '4-4-2',
    kit: { shirt: 0x6a3fc8, shorts: 0xeeeef4, socks: 0x6a3fc8, gk: 0x9be03a, pattern: 'listras', p2: 0x4d2a9e, trim: 0xeeeef4, crest: { shape: 'losango', icon: 'raio' } },
    alt: { shirt: 0xe9e3d0, shorts: 0x6a3fc8, socks: 0xe9e3d0, gk: 0x9be03a, pattern: 'mangas', p2: 0x6a3fc8, trim: 0x6a3fc8, num: 0x6a3fc8, crest: { shape: 'losango', icon: 'raio' } },
    captain: 5, names: ['Granito', 'Ventura', 'Sereno', 'Ribanceira', 'Torres', 'Relâmpago', 'Baraúna', 'Nimbo', 'Cascalho', 'Corisco', 'Trovoada'],
    ratings: { attack: 72, midfield: 80, defense: 76, pace: 70 },
    division: 1, city: 'Vale do Trovão', paisagem: 'serra', stadium: { name: 'Estádio do Estrondo', capacity: 28500 }, founded: 1928, rival: 'geada', derby: 'Clássico do Tempo Fechado',
    reputation: 77, money: 19e6, style: 'posse', art: 'o', intro: 'Segura a bola no meio até o adversário cansar. Depois, desaba.',
  },
  {
    id: 'cactos', name: 'Cactos do Norte', short: 'CAC', formation: '3-5-2',
    kit: { shirt: 0x8fd12e, shorts: 0x1d3a1f, socks: 0x8fd12e, gk: 0xd6408a, pattern: 'listras', p2: 0x1d3a1f, trim: 0x1d3a1f, num: 0xf4f6f0, crest: { shape: 'escudo', icon: 'cacto' } },
    alt: { shirt: 0x22262e, shorts: 0x8fd12e, socks: 0x22262e, gk: 0xd6408a, pattern: 'ombros', p2: 0x8fd12e, trim: 0x8fd12e, crest: { shape: 'escudo', icon: 'cacto' } },
    captain: 6, names: ['Mandacaru', 'Xique', 'Sertão', 'Agreste', 'Facheiro', 'Juazeiro', 'Caatinga', 'Aroeira', 'Umbu', 'Quixaba', 'Carcará'],
    ratings: { attack: 80, midfield: 70, defense: 64, pace: 86 },
    division: 1, city: 'Espinheiro do Norte', paisagem: 'sertao', stadium: { name: 'Caldeirão do Espinho', capacity: 24800 }, founded: 1951, rival: 'ipe', derby: 'Clássico da Flor e do Espinho',
    reputation: 74, money: 15e6, style: 'contra', art: 'os', intro: 'Aprendeu a viver com pouco: três toques na bola e um tiro no contra-ataque.',
  },
  {
    id: 'farol', name: 'Farol da Barra Nova', short: 'FAR', formation: '4-4-2',
    kit: { shirt: 0xff6b4a, shorts: 0x2a1c1c, socks: 0xf4f1ec, gk: 0x2fb4e8, pattern: 'aros', p2: 0xf4f1ec, trim: 0x2a1c1c, num: 0x2a1c1c, crest: { shape: 'circulo', icon: 'farol' } },
    alt: { shirt: 0x1c2a4a, shorts: 0xff6b4a, socks: 0x1c2a4a, gk: 0x2fb4e8, pattern: 'faixa', p2: 0xff6b4a, trim: 0xff6b4a, crest: { shape: 'circulo', icon: 'farol' } },
    captain: 3, names: ['Lanterna', 'Proa', 'Mastro', 'Cais', 'Bóia', 'Escuna', 'Ancoradouro', 'Pharo', 'Timoneiro', 'Vigia', 'Gávea'],
    ratings: { attack: 70, midfield: 72, defense: 82, pace: 68 },
    division: 1, city: 'Barra do Farol', paisagem: 'mar', stadium: { name: 'Estádio da Ponta Acesa', capacity: 26000 }, founded: 1919, rival: 'mare', derby: 'Clássico do Litoral',
    reputation: 76, money: 17e6, style: 'retranca', art: 'o', intro: 'O mais antigo do litoral. Defende como quem guarda porto em noite de temporal.',
  },
  {
    id: 'geada', name: 'Geada Serrana', short: 'GEA', formation: '4-3-3',
    kit: { shirt: 0x9fd4f2, shorts: 0xf4f6fa, socks: 0x9fd4f2, gk: 0xff7a1a, pattern: 'ombros', p2: 0xf4f6fa, trim: 0x2c3e66, num: 0x2c3e66, crest: { shape: 'escudo', icon: 'floco' } },
    alt: { shirt: 0x2c3e66, shorts: 0x9fd4f2, socks: 0x2c3e66, gk: 0xff7a1a, pattern: 'liso', trim: 0x9fd4f2, crest: { shape: 'escudo', icon: 'floco' } },
    captain: 7, names: ['Orvalho', 'Pinhão', 'Neblina', 'Serrano', 'Araucária', 'Cerração', 'Friagem', 'Gralha', 'Campina', 'Bruma', 'Pinheiral'],
    ratings: { attack: 76, midfield: 78, defense: 72, pace: 74 },
    division: 1, city: 'Campos da Geada', paisagem: 'serra', stadium: { name: 'Estádio do Pinheiral', capacity: 22300 }, founded: 1940, rival: 'trovao', derby: 'Clássico do Tempo Fechado',
    reputation: 76, money: 18e6, style: 'pressao', art: 'a', intro: 'Gramado duro, café quente e marcação que não deixa ninguém tirar a luva.',
  },
  {
    id: 'carvao', name: 'Carvoeiros', short: 'CRV', formation: '3-5-2',
    kit: { shirt: 0x2a2d34, shorts: 0x2a2d34, socks: 0xd8a72b, gk: 0x46d17a, pattern: 'listras', p2: 0x3a3e47, trim: 0xd8a72b, num: 0xd8a72b, crest: { shape: 'losango', icon: 'picareta' } },
    alt: { shirt: 0xd8a72b, shorts: 0x2a2d34, socks: 0xd8a72b, gk: 0x46d17a, pattern: 'mangas', p2: 0x2a2d34, trim: 0x2a2d34, num: 0x2a2d34, crest: { shape: 'losango', icon: 'picareta' } },
    captain: 2, names: ['Bigorna', 'Fornalha', 'Brasa', 'Malho', 'Tição', 'Lavra', 'Cinzas', 'Fuligem', 'Galeria', 'Vagoneta', 'Candeia'],
    ratings: { attack: 74, midfield: 76, defense: 80, pace: 66 },
    division: 1, city: 'Minas Fundas', paisagem: 'minas', stadium: { name: 'Poço Nove', capacity: 25700 }, founded: 1912, rival: 'trilhos', derby: 'Clássico da Fumaça',
    reputation: 75, money: 16e6, style: 'bolaaerea', art: 'os', intro: 'Fundado no refeitório da mina. Aqui, dividida se ganha antes de a bola chegar.',
  },
  {
    id: 'ipe', name: 'Flor de Ipê', short: 'IPE', formation: '4-3-3',
    kit: { shirt: 0xe0479a, shorts: 0x2b1630, socks: 0xe0479a, gk: 0x3ad1c6, pattern: 'mangas', p2: 0x2b1630, trim: 0x2b1630, num: 0xfdf3f8, crest: { shape: 'circulo', icon: 'flor' } },
    alt: { shirt: 0xf6eef3, shorts: 0xe0479a, socks: 0xf6eef3, gk: 0x3ad1c6, pattern: 'faixa', p2: 0xe0479a, trim: 0xe0479a, num: 0x2b1630, crest: { shape: 'circulo', icon: 'flor' } },
    captain: 8, names: ['Pétala', 'Florada', 'Sabiá', 'Jardim', 'Corola', 'Primavera', 'Ipezinho', 'Beija', 'Orquídea', 'Pólen', 'Manacá'],
    ratings: { attack: 82, midfield: 68, defense: 62, pace: 80 },
    division: 1, city: 'Jardim das Paineiras', paisagem: 'cidade', stadium: { name: 'Canteiro Central', capacity: 21400 }, founded: 1963, rival: 'cactos', derby: 'Clássico da Flor e do Espinho',
    reputation: 74, money: 15e6, style: 'pontas', art: 'a', intro: 'Faz três e leva dois com a mesma alegria. A torcida nunca pediu reembolso.',
  },
  {
    id: 'poente', name: 'Sol Poente', short: 'SOL', formation: '4-4-2',
    kit: { shirt: 0xf2a516, shorts: 0x5a2a12, socks: 0xf2a516, gk: 0x4a6cf0, pattern: 'metade', p2: 0xe07a10, trim: 0x5a2a12, num: 0x5a2a12, crest: { shape: 'escudo', icon: 'sol' } },
    alt: { shirt: 0x5a2a12, shorts: 0xf2a516, socks: 0x5a2a12, gk: 0x4a6cf0, pattern: 'aros', p2: 0x6e3518, trim: 0xf2a516, num: 0xf2a516, crest: { shape: 'escudo', icon: 'sol' } },
    captain: 9, names: ['Crepúsculo', 'Dourado', 'Horizonte', 'Ocaso', 'Arrebol', 'Mormaço', 'Ventania', 'Aurora', 'Cigarra', 'Estio', 'Ensolarado'],
    ratings: { attack: 68, midfield: 74, defense: 78, pace: 72 },
    division: 1, city: 'Oeste Velho', paisagem: 'sertao', stadium: { name: 'Estádio da Última Luz', capacity: 23600 }, founded: 1926, rival: 'lua', derby: 'Clássico do Eclipse',
    reputation: 74, money: 15e6, style: 'equilibrado', art: 'o', intro: 'Marca jogo às cinco da tarde para o sol bater no olho do goleiro visitante.',
  },
  {
    id: 'araras', name: 'Revoada das Araras', short: 'ARA', formation: '4-3-3',
    kit: { shirt: 0x1f4fe0, shorts: 0xffd21f, socks: 0x1f4fe0, gk: 0xff5a36, pattern: 'mangas', p2: 0xffd21f, trim: 0xffd21f, num: 0xffffff, crest: { shape: 'redondo_faixa', icon: 'arara' } },
    alt: { shirt: 0xffd21f, shorts: 0x1f4fe0, socks: 0xffd21f, gk: 0xff5a36, pattern: 'ombros', p2: 0x1f4fe0, trim: 0x1f4fe0, num: 0x16308c, crest: { shape: 'redondo_faixa', icon: 'arara' } },
    captain: 6, names: ['Poleiro', 'Bicudo', 'Jandaia', 'Tiriba', 'Revoada', 'Plumagem', 'Buriti', 'Asa Branca', 'Vermelhão', 'Araraúna', 'Penacho'],
    ratings: { attack: 84, midfield: 82, defense: 80, pace: 80 },
    division: 1, city: 'Buritizal Grande', paisagem: 'rio', stadium: { name: 'Ninho das Araras', capacity: 46800 }, founded: 1922, rival: 'pedra', derby: 'Clássico das Alturas',
    reputation: 88, money: 42e6, style: 'posse', art: 'a', intro: 'O clube mais rico do país. Vice-campeonato, por lá, é motivo de reunião.',
  },
  {
    id: 'engenho', name: 'Engenho Doce', short: 'ENG', formation: '4-2-3-1',
    kit: { shirt: 0x0f7a46, shorts: 0xf0e6c8, socks: 0x0f7a46, gk: 0xc58bf2, pattern: 'faixa', p2: 0xd9e86a, trim: 0xf0e6c8, num: 0xf0e6c8, crest: { shape: 'flamula', icon: 'cana' } },
    alt: { shirt: 0xf0e6c8, shorts: 0x0f7a46, socks: 0xf0e6c8, gk: 0xc58bf2, pattern: 'mangas', p2: 0x0f7a46, trim: 0x0f7a46, num: 0x0f7a46, crest: { shape: 'flamula', icon: 'cana' } },
    captain: 3, names: ['Moenda', 'Canavial', 'Rapadura', 'Tacho', 'Melado', 'Garapa', 'Bagaço', 'Senhorinho', 'Açucena', 'Alambique', 'Cachaço'],
    ratings: { attack: 70, midfield: 69, defense: 71, pace: 68 },
    division: 1, city: 'Várzea dos Tachos', paisagem: 'campo', stadium: { name: 'Estádio da Moenda', capacity: 18900 }, founded: 1937, rival: 'cafe', derby: 'Clássico do Cafezinho',
    reputation: 69, money: 10e6, style: 'retranca', art: 'o', intro: 'Vive no limite do rebaixamento e escapa sempre na última rodada, com requinte.',
  },
  {
    id: 'trilhos', name: 'Trilhos do Planalto', short: 'TRI', formation: '4-4-2',
    kit: { shirt: 0xcf1f2e, shorts: 0x30353d, socks: 0xcf1f2e, gk: 0x7fe0f0, pattern: 'ombros', p2: 0x30353d, trim: 0xe9edf2, num: 0xe9edf2, crest: { shape: 'hexagono', icon: 'trem' } },
    alt: { shirt: 0xe9edf2, shorts: 0xcf1f2e, socks: 0xe9edf2, gk: 0x7fe0f0, pattern: 'faixa', p2: 0xcf1f2e, trim: 0x30353d, num: 0x30353d, crest: { shape: 'hexagono', icon: 'trem' } },
    captain: 6, names: ['Cancela', 'Dormente', 'Vagão', 'Estação', 'Desvio', 'Bitola', 'Maquinista', 'Apito', 'Plataforma', 'Locomotiva', 'Fagulha'],
    ratings: { attack: 67, midfield: 66, defense: 68, pace: 64 },
    division: 2, city: 'Entroncamento', paisagem: 'cidade', stadium: { name: 'Pátio das Máquinas', capacity: 20500 }, founded: 1909, rival: 'carvao', derby: 'Clássico da Fumaça',
    reputation: 66, money: 6e6, style: 'bolaaerea', art: 'os', intro: 'Já foi campeão de tudo no tempo do vapor. Promete voltar no horário desta vez.',
  },
  {
    id: 'boiada', name: 'Boiadeiros do Cerrado', short: 'BOI', formation: '4-4-2',
    kit: { shirt: 0x7d1a35, shorts: 0xead7ab, socks: 0x7d1a35, gk: 0x35c6b0, pattern: 'faixa', p2: 0xead7ab, trim: 0xead7ab, num: 0xffffff, crest: { shape: 'escudo', icon: 'boi' } },
    alt: { shirt: 0xead7ab, shorts: 0x7d1a35, socks: 0xead7ab, gk: 0x35c6b0, pattern: 'ombros', p2: 0x7d1a35, trim: 0x7d1a35, num: 0x7d1a35, crest: { shape: 'escudo', icon: 'boi' } },
    captain: 2, names: ['Porteira', 'Laço', 'Berrante', 'Curral', 'Estribo', 'Tropeiro', 'Peão', 'Chapadão', 'Galope', 'Ferrão', 'Estouro'],
    ratings: { attack: 68, midfield: 64, defense: 66, pace: 63 },
    division: 2, city: 'Pouso da Boiada', paisagem: 'campo', stadium: { name: 'Curralão', capacity: 17800 }, founded: 1947, rival: 'viola', derby: 'Clássico da Moda de Viola',
    reputation: 64, money: 5.5e6, style: 'pressao', art: 'os', intro: 'Joga em casa como estouro de boiada: vai todo mundo, ninguém pergunta para onde.',
  },
  {
    id: 'pedra', name: 'Pedra Alta', short: 'PED', formation: '5-3-2',
    kit: { shirt: 0x76823a, shorts: 0x2f3620, socks: 0x76823a, gk: 0xf09a3e, pattern: 'aros', p2: 0x5b6629, trim: 0xefe9d6, num: 0xefe9d6, crest: { shape: 'losango', icon: 'montanha' } },
    alt: { shirt: 0xefe9d6, shorts: 0x76823a, socks: 0xefe9d6, gk: 0xf09a3e, pattern: 'liso', trim: 0x2f3620, num: 0x2f3620, crest: { shape: 'losango', icon: 'montanha' } },
    captain: 2, names: ['Paredão', 'Rochedo', 'Penhasco', 'Lajedo', 'Mirante', 'Vereda', 'Encosta', 'Cascata', 'Trilheiro', 'Cume', 'Grota'],
    ratings: { attack: 62, midfield: 64, defense: 69, pace: 61 },
    division: 2, city: 'Pedra Alta', paisagem: 'serra', stadium: { name: 'Estádio do Paredão', capacity: 15200 }, founded: 1931, rival: 'araras', derby: 'Clássico das Alturas',
    reputation: 63, money: 5e6, style: 'retranca', art: 'a', intro: 'Dono do zero a zero mais respeitado da divisão. Subir, para eles, é questão de paciência.',
  },
  {
    id: 'lua', name: 'Lua Nova', short: 'LUA', formation: '4-3-3',
    kit: { shirt: 0x171c4a, shorts: 0x171c4a, socks: 0xf3e9b0, gk: 0xf07bb0, pattern: 'metade', p2: 0x262e74, trim: 0xf3e9b0, num: 0xf3e9b0, crest: { shape: 'circulo', icon: 'lua' } },
    alt: { shirt: 0xf3e9b0, shorts: 0x171c4a, socks: 0xf3e9b0, gk: 0xf07bb0, pattern: 'mangas', p2: 0x171c4a, trim: 0x171c4a, num: 0x171c4a, crest: { shape: 'circulo', icon: 'lua' } },
    captain: 10, names: ['Vigília', 'Sereno', 'Penumbra', 'Eclipse', 'Madrugada', 'Vagalume', 'Clarão', 'Noturno', 'Cometa', 'Estrelado', 'Luar'],
    ratings: { attack: 66, midfield: 67, defense: 61, pace: 67 },
    division: 2, city: 'Nova Alvorada do Leste', paisagem: 'cidade', stadium: { name: 'Estádio Meia-Noite', capacity: 14600 }, founded: 1969, rival: 'poente', derby: 'Clássico do Eclipse',
    reputation: 62, money: 5e6, style: 'pontas', art: 'a', intro: 'Só rende sob refletor. Em jogo de tarde, a torcida já leva o guarda-chuva e a desculpa.',
  },
  {
    id: 'travessia', name: 'Travessia do Rio Manso', short: 'RIO', formation: '4-2-3-1',
    kit: { shirt: 0xf4f6f8, shorts: 0x2f6f8f, socks: 0xf4f6f8, gk: 0xe0702a, pattern: 'faixa', p2: 0x2f6f8f, trim: 0x2f6f8f, num: 0x1d4a61, crest: { shape: 'escudo', icon: 'ponte' } },
    alt: { shirt: 0x1d4a61, shorts: 0xf4f6f8, socks: 0x1d4a61, gk: 0xe0702a, pattern: 'liso', trim: 0xf4f6f8, num: 0xf4f6f8, crest: { shape: 'escudo', icon: 'ponte' } },
    captain: 7, names: ['Pilar', 'Margem', 'Arcada', 'Vigota', 'Barranco', 'Correnteza', 'Remanso', 'Balseiro', 'Enchente', 'Cheia', 'Travessão'],
    ratings: { attack: 63, midfield: 65, defense: 63, pace: 64 },
    division: 2, city: 'Rio Manso de Baixo', paisagem: 'rio', stadium: { name: 'Estádio da Cabeceira', capacity: 13900 }, founded: 1944, rival: 'canoeiros', derby: 'Clássico das Duas Margens',
    reputation: 60, money: 4.5e6, style: 'equilibrado', art: 'a', intro: 'Metade da cidade mora do lado de lá do rio e torce para o rival. O jantar é tenso.',
  },
  {
    id: 'cafe', name: 'Colina do Café', short: 'CAF', formation: '4-4-2',
    kit: { shirt: 0x6a3b1e, shorts: 0xf1e4cf, socks: 0x6a3b1e, gk: 0x58b4ff, pattern: 'listras', p2: 0x8c5730, trim: 0xf1e4cf, num: 0xf1e4cf, crest: { shape: 'flamula', icon: 'cafe' } },
    alt: { shirt: 0xf1e4cf, shorts: 0x6a3b1e, socks: 0xf1e4cf, gk: 0x58b4ff, pattern: 'aros', p2: 0xdcc6a1, trim: 0x6a3b1e, num: 0x6a3b1e, crest: { shape: 'flamula', icon: 'cafe' } },
    captain: 5, names: ['Coador', 'Terreiro', 'Tulha', 'Grão', 'Colheita', 'Torrado', 'Bule', 'Peneira', 'Fumegante', 'Expresso', 'Cafuné'],
    ratings: { attack: 62, midfield: 64, defense: 62, pace: 60 },
    division: 2, city: 'Colina dos Terreiros', paisagem: 'campo', stadium: { name: 'Estádio do Coador', capacity: 13100 }, founded: 1925, rival: 'engenho', derby: 'Clássico do Cafezinho',
    reputation: 59, money: 4.2e6, style: 'posse', art: 'a', intro: 'Toca a bola devagar, como quem passa café em pano. Acorda no segundo tempo.',
  },
  {
    id: 'sineiros', name: 'Sineiros da Matriz', short: 'SIN', formation: '3-5-2',
    kit: { shirt: 0xf8e231, shorts: 0x5b2f6e, socks: 0xf8e231, gk: 0x5fd08a, pattern: 'ombros', p2: 0x5b2f6e, trim: 0x5b2f6e, num: 0x5b2f6e, crest: { shape: 'redondo_faixa', icon: 'sino' } },
    alt: { shirt: 0x5b2f6e, shorts: 0xf8e231, socks: 0x5b2f6e, gk: 0x5fd08a, pattern: 'faixa', p2: 0xf8e231, trim: 0xf8e231, num: 0xffffff, crest: { shape: 'redondo_faixa', icon: 'sino' } },
    captain: 4, names: ['Campanário', 'Badalo', 'Capela', 'Vigário', 'Procissão', 'Romeiro', 'Novena', 'Ladainha', 'Quermesse', 'Coroinha', 'Festeiro'],
    ratings: { attack: 60, midfield: 61, defense: 64, pace: 59 },
    division: 2, city: 'Santa Rita dos Sinos', paisagem: 'minas', stadium: { name: 'Largo da Matriz', capacity: 11800 }, founded: 1938, rival: 'torneiros', derby: 'Clássico do Bronze',
    reputation: 57, money: 3.8e6, style: 'bolaaerea', art: 'os', intro: 'Gol na Matriz faz o sino tocar. O padre jura que é coincidência de horário.',
  },
  {
    id: 'torneiros', name: 'Torneiros do Brejo', short: 'TOR', formation: '4-5-1',
    kit: { shirt: 0x7f8b99, shorts: 0x23282f, socks: 0xff7a1a, gk: 0xe8f03a, pattern: 'metade', p2: 0x94a0ae, trim: 0xff7a1a, num: 0x23282f, crest: { shape: 'hexagono', icon: 'engrenagem' } },
    alt: { shirt: 0x23282f, shorts: 0xff7a1a, socks: 0x23282f, gk: 0xe8f03a, pattern: 'mangas', p2: 0xff7a1a, trim: 0xff7a1a, num: 0xff7a1a, crest: { shape: 'hexagono', icon: 'engrenagem' } },
    captain: 7, names: ['Bancada', 'Parafuso', 'Rebite', 'Porca', 'Arruela', 'Graxa', 'Torno', 'Chaveta', 'Mancal', 'Pistão', 'Solda'],
    ratings: { attack: 59, midfield: 60, defense: 62, pace: 58 },
    division: 2, city: 'Brejo das Oficinas', paisagem: 'cidade', stadium: { name: 'Estádio Hora Extra', capacity: 12400 }, founded: 1955, rival: 'sineiros', derby: 'Clássico do Bronze',
    reputation: 56, money: 3.6e6, style: 'pressao', art: 'os', intro: 'Bate ponto, corre noventa minutos e ainda reclama que o juiz não pagou hora extra.',
  },
  {
    id: 'canoeiros', name: 'Canoeiros do Igarapé', short: 'CAN', formation: '3-4-3',
    kit: { shirt: 0x63e6b0, shorts: 0x0d4a3a, socks: 0x63e6b0, gk: 0xd83b52, pattern: 'faixa', p2: 0x0d4a3a, trim: 0x0d4a3a, num: 0x0d4a3a, crest: { shape: 'losango', icon: 'canoa' } },
    alt: { shirt: 0x0d4a3a, shorts: 0x63e6b0, socks: 0x0d4a3a, gk: 0xd83b52, pattern: 'listras', p2: 0x115c48, trim: 0x63e6b0, num: 0x63e6b0, crest: { shape: 'losango', icon: 'canoa' } },
    captain: 9, names: ['Remo', 'Igapó', 'Jacundá', 'Tucum', 'Cipó', 'Tucunaré', 'Popa', 'Piracema', 'Jatobá', 'Curumim', 'Pororoca'],
    ratings: { attack: 61, midfield: 57, defense: 56, pace: 66 },
    division: 2, city: 'Boca do Igarapé', paisagem: 'rio', stadium: { name: 'Estádio Flutuante', capacity: 10300 }, founded: 1958, rival: 'travessia', derby: 'Clássico das Duas Margens',
    reputation: 55, money: 3.4e6, style: 'contra', art: 'os', intro: 'O elenco viaja de barco e chega antes. Quando pega o contra-ataque, ninguém rema mais.',
  },
  {
    id: 'viola', name: 'Violeiros da Seresta', short: 'VIO', formation: '4-3-3',
    kit: { shirt: 0xb79df0, shorts: 0x3a2350, socks: 0xb79df0, gk: 0xf6b02e, pattern: 'mangas', p2: 0x3a2350, trim: 0x3a2350, num: 0x3a2350, crest: { shape: 'circulo', icon: 'violao' } },
    alt: { shirt: 0x3a2350, shorts: 0xb79df0, socks: 0x3a2350, gk: 0xf6b02e, pattern: 'liso', trim: 0xb79df0, num: 0xb79df0, crest: { shape: 'circulo', icon: 'violao' } },
    captain: 10, names: ['Bordão', 'Cravelha', 'Toada', 'Ponteio', 'Refrão', 'Repente', 'Cateretê', 'Modinha', 'Rasqueado', 'Prima', 'Cantoria'],
    ratings: { attack: 58, midfield: 60, defense: 54, pace: 60 },
    division: 2, city: 'Serestinha', paisagem: 'campo', stadium: { name: 'Coreto', capacity: 9600 }, founded: 1972, rival: 'boiada', derby: 'Clássico da Moda de Viola',
    reputation: 53, money: 3.2e6, style: 'equilibrado', art: 'os', intro: 'O menor orçamento e a maior roda de música do país. O futebol acompanha quando dá.',
  },
];

export const teamById = (id) => TEAM_DB.find((t) => t.id === id) || null;

// Distância de cor "redmean": barata e mais próxima do olho que a distância RGB pura.
export function colorDistance(a, b) {
  const r1 = (a >> 16) & 255, g1 = (a >> 8) & 255, b1 = a & 255;
  const r2 = (b >> 16) & 255, g2 = (b >> 8) & 255, b2 = b & 255;
  const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const CLASH = 200; // abaixo disso as camisas se confundem de longe

// Uniformes da partida: a casa usa sempre o principal; o visitante troca para o
// segundo se a camisa principal dele se confundir com a da casa (e o segundo
// for de fato mais distante). Devolve { home, away, awayAlt }.
export function matchKits(home, away) {
  const d = colorDistance(home.kit.shirt, away.kit.shirt);
  const useAlt = !!away.alt && d < CLASH && colorDistance(home.kit.shirt, away.alt.shirt) > d;
  return { home: home.kit, away: useAlt ? away.alt : away.kit, awayAlt: useAlt };
}
