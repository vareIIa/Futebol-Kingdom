// Aba Time: os onze que vão a campo, o jeito de jogar e o que está errado. Trocar
// jogador é na prancheta da tela "time", a mesma da partida.
import { button, selector, describe, fact, esc } from '../../../kit.js';
import { boardArt, careerSource } from '../../team.js';
import { plural } from '../pecas.js';

const DESC = {
  equilibrado: 'Ataca e volta na mesma medida.', posse: 'Toca até aparecer o espaço, com a zaga um pouco adiantada.', contra: 'Espera atrás e sai rápido quando rouba a bola.', pressao: 'Marca no campo do adversário. Gasta fôlego e deixa espaço nas costas.',
  retranca: 'Todo mundo atrás da linha da bola. Um ponto já serve.', pontas: 'Abre o campo e procura os lados.', bolaaerea: 'Cruza cedo e disputa pelo alto.',
};

export function abaTime(flow, app, run) {
  const { K } = run, plans = Object.entries(K.STYLES);
  const styleAt = (L) => plans.findIndex(([id]) => id === L.style);
  const mean = (list, f) => Math.round(list.reduce((s, x) => s + f(x), 0) / Math.max(1, list.length));

  return {
    id: 'time', label: 'Time',
    render: (p) => {
      p.source = careerSource(K, run.c, { team: run.team, saved: () => run.save() });
      const R = p.source.read(), L = (p.lineup = K.lineupView(run.c)), i = styleAt(L), on = R.slots.filter((s) => s.value);
      return `<div class="tec-campo">${boardArt(R)}</div><div class="folha papel"><h3 class="secao">Quem vai a campo</h3><p class="tec-quem">${L.auto ? 'Escalado pela comissão: os melhores de cada semana.' : 'Escalado por você.'}</p>
        <div class="fatos">${fact('nota média', mean(on, (x) => Number(x.value)))}${fact('fôlego médio', `${mean(on, (x) => x.energy * 100)}%`)}${fact('no banco', R.bench.length)}</div>
        <div class="tec-acoes" data-group="acoes">${button({ id: 'mexer', act: 'editTeam', label: 'Mudar o time', strong: true, first: true, ok: 'Abrir a prancheta' })}${button({ id: 'auto', act: 'autoTeam', label: 'Escalar os melhores', off: L.auto ? 'A comissão já escala os melhores toda semana.' : null })}</div>
        ${selector({ id: 'estilo', label: 'Jeito de jogar', value: i < 0 ? 'Do seu jeito' : plans[i][1].label, at: i, count: plans.length, desc: i < 0 ? 'Você ajustou cada medida na prancheta.' : DESC[plans[i][0]] })}${describe()}
        <h3 class="secao">${L.issues.length ? plural(L.issues.length, 'aviso', 'avisos') : 'Sem avisos'}</h3>${L.issues.slice(0, 5).map((x) => `<p class="tec-alerta"><i class="sinal sinal-forte">!</i>${esc(x.text)}</p>`).join('') || '<p class="nada">Ninguém machucado, suspenso ou cansado demais entre os onze.</p>'}</div>`;
    },
    act: {
      editTeam: (_, p) => flow.go('time', { source: p.source }),
      autoTeam: () => { K.setLineup(run.c, { auto: true }); run.save(); flow.refresh(); },
    },
    adjust: (key, dir, p) => { const i = styleAt(p.lineup), n = plans.length; K.setTactics(run.c, plans[i < 0 ? 0 : (i + dir + n) % n][0]); run.save(); },
  };
}
