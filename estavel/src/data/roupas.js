// Roupa de rua: o que se compra, quanto custa e como o boneco veste.
// Dados puros, sem DOM e sem three.js: a carreira, as telas e a vitrine usam a mesma lista.
// Quem desenha no corpo é src/render/anim/body/, que só conhece `look.roupa` (roupaDe).
//
// Peça: { id, parte, tipo, nome, desc, preco, estilo, cores: [[nome, cor, cor2]], arte }
//   parte   cima | baixo | pe | cabeca | rosto | pescoco | pulso
//   tipo    a forma, que o corpo sabe desenhar (TIPOS)
//   estilo  quanto conta no estilo de quem veste (0 a 26)
//   cores   comprou a peça, tem todas as cores dela
//   arte    estampa da camiseta: 'raio' | 'listras' | 'faixa' | 'bola' | 'onda'
//   dada    não se compra: ganha-se na história

export const PARTES = [['cima', 'Camisa e casaco'], ['baixo', 'Calça e bermuda'], ['pe', 'Tênis e sapato'], ['cabeca', 'Boné e gorro'], ['rosto', 'Óculos'], ['pescoco', 'Corrente'], ['pulso', 'Relógio']];

export const TIPOS = {
  cima: ['camiseta', 'polo', 'xadrez', 'moletom', 'college', 'jeans', 'couro', 'social', 'blazer'],
  baixo: ['bermuda', 'tactel', 'jeans', 'rasgado', 'moletom', 'cargo', 'alfaiataria'],
  pe: ['tenis', 'corrida', 'cano_alto', 'sapato'],
  cabeca: ['bone', 'aba_reta', 'bucket', 'gorro'],
  rosto: ['oculos'],
  pescoco: ['corrente', 'chave'],
  pulso: ['relogio'],
};

const CARVAO = 0x1d2025, BRANCO = 0xf1efe8, PRATA = 0xd6dade, OURO = 0xe0a92e;
const P = (id, parte, tipo, nome, preco, estilo, desc, cores, mais = {}) => ({ id, parte, tipo, nome, preco, estilo, desc, cores, ...mais });

export const ROUPAS = [
  P('bairro', 'cima', 'camiseta', 'Camisa do Bairro Novo', 0, 3, 'Sua mãe costurou. O número também está do lado de dentro.', [['De sempre', 0xf2662b, BRANCO]], { arte: 'faixa', dada: true }),
  P('basica', 'cima', 'camiseta', 'Camiseta lisa', 60, 1, 'Combina com tudo e não discute com ninguém.', [['Branca', BRANCO, 0xc9c6bd], ['Preta', CARVAO, 0x3a3f47], ['Mostarda', 0xd99a2b, 0xb37a17], ['Verde-garrafa', 0x1f4a3b, 0x16362b]]),
  P('raio', 'cima', 'camiseta', 'Camiseta de raio', 140, 4, 'Estampa de quem chega fazendo barulho.', [['Preta', CARVAO, 0xf4d21f], ['Azul', 0x2456b8, BRANCO], ['Areia', 0xd9c7a3, 0xc8432e]], { arte: 'raio' }),
  P('listrada', 'cima', 'camiseta', 'Listrada de domingo', 160, 4, 'Para almoço, praia e foto antiga.', [['Marinho', BRANCO, 0x22335c], ['Tijolo', 0xf0e4cf, 0xb0482f]], { arte: 'listras' }),
  P('polo', 'cima', 'polo', 'Polo de conhecer sogra', 290, 6, 'Gola passada, intenção também.', [['Vinho', 0x6d1f33, 0xe9dcc6], ['Marinho', 0x1f2f52, BRANCO], ['Verde', 0x2f7a52, BRANCO]]),
  P('xadrez', 'cima', 'xadrez', 'Xadrez de festa junina', 240, 5, 'Trabalha um mês por ano. Agora trabalha doze.', [['Vermelha', 0xb83227, 0x1f2430], ['Azul', 0x2d5a9c, 0xe8e2d2]]),
  P('moletom', 'cima', 'moletom', 'Moletom com capuz', 380, 7, 'Esconde sono, frio e derrota.', [['Cinza', 0x8c9198, 0x5e636b], ['Preto', 0x23262c, 0x3b4048], ['Roxo', 0x5b3aa6, 0xf0e9d6]]),
  P('jeans', 'cima', 'jeans', 'Jaqueta jeans', 760, 10, 'Melhora com os anos. Exemplo a seguir.', [['Azul', 0x3f638f, 0xd9b26a], ['Preta', 0x2a2d33, 0x9aa0a8]]),
  P('college', 'cima', 'college', 'Jaqueta de time inventado', 890, 11, 'Todo mundo pergunta que time é. Ninguém sabe.', [['Verde e creme', 0x1f6b4a, 0xefe3c6], ['Vinho e cinza', 0x7a2138, 0xc9ccd1], ['Preta e amarela', 0x1f2227, 0xf2c230]]),
  P('social', 'cima', 'social', 'Camisa social', 650, 9, 'Para assinar contrato sem parecer que veio do treino.', [['Branca', 0xf4f2ec, 0xd8d4c8], ['Azul-clara', 0xa9c3df, 0xf4f2ec], ['Preta', 0x1f2126, 0x41454d]]),
  P('couro', 'cima', 'couro', 'Jaqueta de couro', 3400, 16, 'Range quando você anda. Faz parte.', [['Preta', 0x1b1b1e, 0xb9bdc4], ['Caramelo', 0x8a5327, 0xd8b26a]]),
  P('blazer', 'cima', 'blazer', 'Blazer sob medida', 7800, 22, 'O alfaiate pediu para você parar de crescer.', [['Marinho', 0x1c2a4a, BRANCO], ['Tijolo', 0x9c3f2c, 0x1f2126], ['Creme', 0xe5d8bd, 0x24272d]]),
  P('dourada', 'cima', 'social', 'Camisa dourada', 19000, 26, 'O segurança abre a porta antes de ver o convite.', [['Ouro', 0xd9a227, 0x3a2a0c]]),

  P('guerra', 'baixo', 'bermuda', 'Bermuda de guerra', 0, 0, 'Já foi calça. Já foi do seu primo.', [['Jeans', 0x5a7596, 0x3a4f69]], { dada: true }),
  P('tactel', 'baixo', 'tactel', 'Bermuda de tactel', 90, 1, 'Seca antes de você sair da água.', [['Preta', 0x202329, 0x14a3a0], ['Laranja', 0xe8642c, BRANCO], ['Azul', 0x2456b8, 0xf4d21f]]),
  P('jogger', 'baixo', 'moletom', 'Calça de moletom', 180, 3, 'Uniforme oficial de aeroporto.', [['Cinza', 0x83888f, 0x5b6067], ['Preta', 0x222428, 0x44484f]]),
  P('calca', 'baixo', 'jeans', 'Calça jeans', 220, 4, 'Uma boa dura três temporadas.', [['Azul', 0x3a5a84, 0xd9b26a], ['Escura', 0x22304a, 0xa77f45], ['Preta', 0x23252a, 0x55595f]]),
  P('cargo', 'baixo', 'cargo', 'Cargo cheia de bolso', 360, 6, 'Onze bolsos. A chave está sempre no último.', [['Oliva', 0x555c3c, 0x3d432b], ['Areia', 0xb8a27a, 0x8d7a58], ['Preta', 0x26282c, 0x3d4046]]),
  P('rasgada', 'baixo', 'rasgado', 'Jeans rasgado de fábrica', 480, 8, 'Sua mãe já pegou a agulha duas vezes.', [['Clara', 0x7f9cba, 0xe9e4d8], ['Preta', 0x2a2c31, 0xcfd2d6]]),
  P('alfaiate', 'baixo', 'alfaiataria', 'Calça de alfaiataria', 980, 11, 'Vinco que corta manteiga.', [['Preta', 0x1e2024, 0x34373d], ['Cinza', 0x676c74, 0x4c5057], ['Creme', 0xd8ccb2, 0xb9ab8c]]),

  P('feira', 'pe', 'tenis', 'Tênis da feira', 0, 0, 'Descola na segunda chuva. Já viu a primeira.', [['Encardido', 0xcfc7b4, 0x8c8472]], { dada: true }),
  P('branco', 'pe', 'tenis', 'Tênis branco', 320, 4, 'Dura limpo até a calçada.', [['Branco', 0xf3f2ee, 0x2f7a52], ['Preto', 0x1e2024, BRANCO], ['Vinho', 0x74233a, BRANCO]]),
  P('corrida', 'pe', 'corrida', 'Tênis de corrida', 690, 6, 'Promete quatro segundos a menos. No ônibus, funciona.', [['Limão', 0xc7e53a, 0x23262c], ['Coral', 0xff6b4a, BRANCO], ['Grafite', 0x3d434c, 0x2fb4e8]]),
  P('cano_alto', 'pe', 'cano_alto', 'Cano alto', 1200, 9, 'Tênis de quem não vai correr.', [['Vermelho', 0xc7352b, BRANCO], ['Preto', 0x1b1d21, 0xe9e4d8], ['Azul', 0x2456b8, 0xf4d21f]]),
  P('sapato', 'pe', 'sapato', 'Sapato social', 900, 8, 'Nenhum craque gosta. Todo craque tem.', [['Preto', 0x17181b, 0x2c2e33], ['Marrom', 0x5b3420, 0x3d2214]]),
  P('numerado', 'pe', 'cano_alto', 'Edição numerada, 7 de 50', 14000, 21, 'Os outros 49 estão numa caixa. O seu pisou na rua.', [['Única', 0xf3f2ee, 0xe0a92e]]),

  P('bone', 'cabeca', 'bone', 'Boné de aba curva', 90, 2, 'Sol, chuva e cabelo ruim.', [['Preto', 0x1f2227, BRANCO], ['Verde', 0x1f6b4a, 0xf4d21f], ['Laranja', 0xe8642c, BRANCO]]),
  P('aba_reta', 'cabeca', 'aba_reta', 'Boné de aba reta', 160, 4, 'O adesivo fica. É lei.', [['Preto', 0x1c1e22, OURO], ['Vinho', 0x6d1f33, 0xe9dcc6], ['Azul', 0x2456b8, BRANCO]]),
  P('bucket', 'cabeca', 'bucket', 'Chapéu de pescador', 140, 5, 'Não pega peixe. Pega foto.', [['Areia', 0xcdb98f, 0x8d7a58], ['Preto', 0x222428, 0x44484f]]),
  P('gorro', 'cabeca', 'gorro', 'Gorro', 110, 3, 'Para a serra e para o ar-condicionado do ônibus.', [['Mostarda', 0xd99a2b, 0xb37a17], ['Grafite', 0x3d434c, 0x2a2e35]]),

  P('oculos', 'rosto', 'oculos', 'Óculos escuros', 180, 5, 'Entrevista depois de derrota, usar com moderação.', [['Pretos', 0x15171a, 0x15171a], ['Tartaruga', 0x6b3f1f, 0x2a2017], ['Espelhados', 0x2a2d33, 0x2fb4e8]]),

  P('prata', 'pescoco', 'corrente', 'Corrente de prata', 900, 7, 'O juiz manda tirar. A foto manda pôr.', [['Prata', PRATA, PRATA]]),
  P('ouro', 'pescoco', 'corrente', 'Corrente de ouro', 12500, 18, 'Pesa menos que a camisa. Dizem.', [['Ouro', OURO, OURO]]),
  P('chave', 'pescoco', 'chave', 'A chave do campinho', 0, 26, 'Não vale nada em loja nenhuma.', [['Gasta', 0xb08d57, 0x6e5a3a]], { dada: true }),

  P('camelo', 'pulso', 'relogio', 'Relógio de camelô', 40, 1, 'Marca a hora certa duas vezes por dia.', [['Preto', 0x1d1f23, 0xb9bdc4]]),
  P('aco', 'pulso', 'relogio', 'Relógio de aço', 2800, 9, 'Presente de você para o seu pulso.', [['Aço', 0xaeb4bb, 0x1f2f52], ['Preto', 0x26282d, 0xe9e4d8]]),
  P('cronista', 'pulso', 'relogio', 'Relógio de ouro', 45000, 24, 'Atrasa igual aos outros, com mais classe.', [['Ouro', OURO, 0x1b1d21]]),
];

export const roupa = (id) => ROUPAS.find((x) => x.id === id) || null;

// Vestido: { cima: ['basica', 1], baixo: [...], ... }: peça e número da cor. Parte sem nada: null.
export const ROUPA_INICIAL = { cima: ['bairro', 0], baixo: ['guerra', 0], pe: ['feira', 0], cabeca: null, rosto: null, pescoco: null, pulso: null };

// O que o corpo desenha: cada parte com tipo e cores, sem preço nem nome.
// { cima: { tipo, cor, cor2, arte }, baixo: { tipo, cor, cor2 }, pe, cabeca, rosto, pescoco, pulso } (null = sem)
export function roupaDe(veste) {
  const out = {};
  for (const [parte] of PARTES) {
    const v = veste[parte], x = v && roupa(v[0]);
    const cor = x && (x.cores[v[1]] || x.cores[0]);
    out[parte] = x ? { tipo: x.tipo, cor: cor[1], cor2: cor[2], arte: x.arte || null } : null;
  }
  return out;
}
export const estiloDe = (veste) => PARTES.reduce((s, [parte]) => s + (veste[parte] ? roupa(veste[parte][0]).estilo : 0), 0);
