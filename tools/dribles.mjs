// Confere o catálogo de dribles no terminal: node tools/dribles.mjs [id ...] (com ids: só as falhas deles e as medidas).
// Com --doc, reescreve as partes de docs/dribles.md que saem dos dados (entre <!-- gerado: nome --> e <!-- fim -->).
import { readFileSync, writeFileSync } from 'node:fs';
import { confere } from './dribles-regras.js';
import * as D from './dribles-fichas.js';

const so = process.argv.slice(2).filter((a) => a !== '--doc');
if (process.argv.includes('--doc')) {
  const onde = new URL('../docs/dribles.md', import.meta.url), cru = readFileSync(onde, 'utf8'), fim = cru.includes('\r\n') ? '\r\n' : '\n';
  const texto = cru.replace(/\r\n/g, '\n').replace(/(<!-- gerado: (\w+) -->\n)[\s\S]*?(<!-- fim -->)/g, (_, a, nome, z) => `${a}\n${D[nome]()}\n\n${z}`);
  writeFileSync(onde, texto.replace(/\n/g, fim));
}
const R = confere();
for (const [k, r] of Object.entries(R)) {
  const F = so.length ? r.falhas.filter((x) => so.some((id) => x.startsWith(id + ':') || x.startsWith(id + '.') || x.startsWith(id + ' '))) : r.falhas;
  console.log(`${F.length ? 'FALHA' : 'ok   '} ${k}${F.length ? '\n      ' + F.slice(0, 60).join('\n      ') : ''}`);
}
if (so.length) for (const id of so) console.log(id, JSON.stringify(R.corpoSimulado.medidas[id]));
else console.log(JSON.stringify(R.estrelas.contagem), 'desenhos', R.comandos.desenhos, '· botões', R.comandos.botoes, '· IA usa', R.ia.dribblesUsados);
