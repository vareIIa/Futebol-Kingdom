// Gente e objetos modelados (src/render/modelos) nas cenas da carreira. Devolvem itens da
// vitrine: gente vai em `models`, objeto vai em `props`.
//
//   terno(nome, mais)             homem de terno: presidente, empresário, patrocinador
//   povo(nome, { cor, texto, ...mais })  gente da rua: torcida com a cor do time; sem cor, roupa
//                                 comum. texto: o que se conta dela, para a figura combinar
//   taca(id, ano, mais)           taça da competição: 'D1' | 'D2' | 'CUP'
//   erguida(boneco, id, ano)      cena do boneco levantando a taça: { models, props, view }
//   armario(team, titulos, mais)  armário do vestiário, com as últimas taças no banco dele
//   vestiario(boneco, team, titulos, letra)  cena de despedida: o boneco na frente do armário
//   quadro(mais)                  quadro tático
//   coletiva(run, mais)           cena da entrevista: o usuário sentado à mesa, com os microfones
//   preparaCena(vitrine)          lê os modelos antes da hora, para nada aparecer atrasado
import { me, seedOf } from './pecas.js';

// O mesmo nome tem sempre a mesma cara.
const PELE = [0xdda583, 0xe8bd9d, 0xc18b63, 0x9b6b49, 0x6e4830], CABELO = [[0x84868a, 0xd2d4d6, 0x5e6064], [0x1c1714, 0x4c4038, 0x1a1411], [0x4a3020, 0x8c6748, 0x38230f], [0x515256, 0x9d9fa3, 0x3a3b3f]];
const TERNO = [0x222b3a, 0x2b2c30, 0x3b322a, 0x1d3134, 0x33303f], IRIS = [0x55707e, 0x4a3222, 0x5b6a3c, 0x3c2a1e];
export function terno(nome, mais = {}) {
  const h = seedOf(nome), pele = PELE[h % 5], [cor, cor2, sobr] = CABELO[(h >>> 4) % 4], roupa = { cor: TERNO[(h >>> 8) % 5] }, fio = { cor, cor2 };
  // Sem barba, a barba do modelo vira pele.
  return { pessoa: 'tecnico-01', pose: 'bracos_cruzados', cores: { pele: { cor: pele }, cabelo: fio, barba: (h >>> 12) % 3 ? fio : { tipo: 'pele', cor: pele }, paleto: roupa, calca: roupa }, rosto: { sobr: { cor: sobr }, iris: IRIS[(h >>> 16) % 4] }, ...mais };
}
const RUA = [0x2b3240, 0x47362b, 0x24403a, 0x4a4d54], CALCA = [0x2a3547, 0x23262c, 0x5b5346];
// (Palavra inteira com acento: \b não serve.)
const fala = (l) => new RegExp(`(^|[^a-zà-ú])(${l})([^a-zà-ú]|$)`, 'i'), ELA = fala('mãe|avó|tia|irmã|prima|filha|namorada|esposa|noiva|professora|senhora|moça|torcedora|menina'), ELE = fala('repórter|comentarista|fotógrafo|torcedor|senhor|pai|avô|tio|irmão|primo|filho|namorado|garoto|menino|pedreiro');
export function povo(nome, { cor, texto = '', ...mais } = {}) {
  const h = seedOf(nome), ela = ELA.test(texto) || (!ELE.test(texto) && !!(h & 0x800)), pele = PELE[h % 5], [fio, fio2, sobr] = CABELO[1 + ((h >>> 4) % 3)];
  return { pessoa: ela ? 'torcedor-02' : 'torcedor-01', pose: 'espera', cores: { pele: { cor: pele }, cabelo: { cor: fio, cor2: fio2 }, camisa: { cor: cor ?? RUA[(h >>> 13) % 4] }, calca: { cor: CALCA[(h >>> 17) % 3] } }, rosto: { sobr: { cor: sobr } }, ...mais };
}

const OURO = 0xf2b742, PRATA = 0xe8ebef, COBRE = 0xd98a52, NOITE = 0x2c4a86;
const TACAS = {
  D1: { nome: 'LIGA PINDORAMA', cores: undefined },
  D2: { nome: 'LIGA DO ACESSO', cores: { bola: { cor: PRATA }, asas: { cor: COBRE }, haste: { cor: COBRE }, aneis: { cor: PRATA } } },
  CUP: { nome: 'COPA BOLA DE MEIA', cores: { bola: { cor: NOITE }, asas: { cor: OURO }, haste: { cor: OURO }, aneis: { cor: OURO } } },
};
export function taca(id, ano, mais = {}) { const t = TACAS[id] || TACAS.D1; return { id: 'taca-liga', cores: t.cores, placa: [t.nome, `CAMPEÃO ${ano}`], ...mais }; }
export const erguida = (boneco, id, ano) => ({ models: [{ ...boneco, pose: 'taca' }], props: [taca(id, ano, { mao: true })], view: 'taca' });

export function armario(team, titulos = [], { x = -0.55, z = -0.62, yaw = 0.16 } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), no = (lx, y, lz, mais) => ({ x: x + lx * c + lz * s, y, z: z - lx * s + lz * c, yaw, ...mais });
  const l = titulos.slice(-3), e = [1, 0.74, 0.58][l.length - 1], d = [0, 0.33, 0.235][l.length - 1];
  return [{ id: 'armario-01', x, z, yaw, cores: team ? { porta: { cor: team.kit.shirt } } : undefined }, ...l.map((t, i) => taca(t.id, t.year, no(-0.385 + (i - (l.length - 1) / 2) * d, 0.442, -0.04, { escala: e })))];
}
export const vestiario = (boneco, team, titulos, letra) => ({
  print: { kind: 'letras', lines: [letra], box: [0.042, 0.045, 0.445, 0.165] }, models: [boneco], props: armario(team, titulos, { x: -0.24, z: -0.62, yaw: 0.06 }), view: 'corpo', side: -0.24, up: -0.075, zoom: 0.84,
});
export const quadro = (mais = {}) => ({ id: 'quadro-01', x: 0.95, z: -0.4, yaw: -0.4, ...mais });
// O tampo começa 0,2 m à frente de quem está sentado (pose 'mesa').
export const coletiva = (run, mais = {}) => ({ models: [me(run, { pose: 'mesa', x: -0.03, z: -0.3 })], props: [{ id: 'entrevista-01', cores: run.team ? { toalha: { cor: run.team.kit.shirt } } : undefined }], view: 'mesa', ...mais });

const MODELOS = ['armario-01', 'taca-liga', 'tecnico-01', 'torcedor-01', 'torcedor-02', 'entrevista-01', 'quadro-01'];
export const preparaCena = (vitrine) => vitrine.prepara(MODELOS);
