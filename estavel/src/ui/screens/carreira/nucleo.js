// A carreira em andamento, do lado das telas. O motor (src/career) anda de parada em
// parada; aqui se guarda a carreira aberta e se abre a tela de cada parada. Há uma só
// `run`, criada em index.js e entregue a todas as telas da carreira.
//
//   run.c, run.slot, run.mode      a carreira aberta, a vaga dela e 'player' | 'manager'
//   run.s                          a parada atual (K.now no último step)
//   run.open(c, slot)              abre uma carreira e mostra onde ela parou
//   run.step()                     salva e abre a tela da parada atual: chame depois de
//                                  resolver uma parada (advance, choose, signOffer...)
//   run.save() · run.leave()       salvar · salvar e voltar ao menu principal
//   run.resolve(jeito)             a partida da vez: 'jogar' | 'aovivo' | 'simular'. Em dupla vira voto, e só
//                                  acontece quando os dois escolhem o mesmo
//   run.result(out)                mostra o pós-jogo (retorno de simulateMatch/closeLive)
//   run.skip(until)                pula com K.skipTo ('jogo' | 'semana' | 'temporada')
//   run.chama()                    abre a sala para outra pessoa entrar nesta carreira de um (numa cópia)
//   run.dupla                      null na carreira de um; na de dois, a ligação das telas com o outro
//                                  (dupla/ligacao.js): quem escolheu o quê, onde ele está, sair e voltar
//
// Registro das telas (def é o mesmo de flow.add):
//   run.stop(tipo, nome, def, modo)  a tela que resolve uma parada. p = { s }, s = K.now(c).
//                                    modo: 'player' | 'manager'; sem ele, vale para os dois
//   run.screen(nome, def)            tela aberta por outra com flow.go (consultas, fichas)
// As duas já vêm com as tintas do clube do usuário (theme) e, na parada, com o "voltar"
// que salva e sai; def pode trocar qualquer um. def.chama: dali se chama alguém para a carreira. def.releia(p, antes): em dupla, o outro mudou
// alguma coisa que esta tela mostra. p.s já é a parada de agora (antes: a de até aqui); atualize o
// que mais estiver em p e ela se redesenha. Devolva false se não há o que redesenhar.
import * as K from '../../../career/index.js';
import { teamById } from '../../../data/teams.js';
import { store } from '../../../core/store.js';
import { abreCarreira } from '../online/index.js';
import { phaseOf } from './pecas.js';
import { preparaCena } from './cenario.js';

const TIPS = 'carreira.dicas';

export function createRun(flow, app) {
  // Em dupla, sair abre a sala (run.leave). Nas telas em que voltar é outra coisa, o clique do
  // analógico direito (T no teclado) a abre.
  const sai = () => { run.leave(); };
  const extras = (def, p, volta) => (run.dupla ? volta(p) !== 'Sala' && { zoom: { label: 'Sala', run: () => run.dupla.pausa() } } : def.chama && { zoom: { label: 'Chamar alguém', run: () => run.chama() } });
  const comSala = (def) => {
    const volta = (p) => { const t = typeof def.backLabel === 'function' ? def.backLabel(p) : def.backLabel; return run.dupla && (t === 'Salvar e sair' || (!t && def.back === sai)) ? 'Sala' : t; };
    return { ...def, backLabel: volta, extra: (p, el) => ({ ...(def.extra ? def.extra(p, el) : null), ...extras(def, p, volta) }) };
  };
  const run = {
    K, flow, app, c: null, slot: null, s: null, dupla: null,
    stops: {}, // tipo da parada → nome da tela, ou { player, manager }
    get mode() { return run.c ? run.c.mode : null; },
    // Clube do usuário como time de data/teams.js (cores, escudo); null se está sem um.
    get team() { return run.c && run.c.clubId ? teamById(run.c.clubId) : null; },

    stop(type, name, def, mode = null) {
      if (mode) run.stops[type] = { ...(typeof run.stops[type] === 'object' ? run.stops[type] : {}), [mode]: name };
      else run.stops[type] = name;
      flow.add(name, comSala({ theme: () => run.team, back: sai, ...def }));
    },
    screen(name, def) { flow.add(name, comSala({ theme: () => run.team, ...def })); },
    stopScreen(type) { const t = run.stops[type]; return t && typeof t === 'object' ? t[run.mode] : t; },

    open(c, slot) { run.c = c; run.slot = slot; run.step(); if (flow.palco) preparaCena(flow.palco.showcase); },
    save() {
      if (!run.c || !run.slot) return true;
      const r = K.saveCareer(run.c, run.slot);
      if (!r.ok) flow.toast(r.message, { type: 'erro', title: 'Carreira não salva', seconds: 6 });
      return r.ok;
    },
    step() {
      run.save();
      run.s = K.now(run.c);
      const name = run.stopScreen(run.s.type);
      if (!name || !flow.has(name)) { console.error(`carreira: sem tela para a parada "${run.s.type}"`); run.leave(); return; }
      flow.reset(name, { s: run.s });
    },
    leave() { if (run.dupla) run.dupla.pausa(); else { run.save(); run.larga(); flow.reset('main'); } },
    async chama(slot = run.slot) {
      const c = run.c || K.loadCareer(slot).career, r = c ? K.podeChamar(c) : { ok: false, motivo: 'Essa vaga está vazia.' }, vaga = K.listSaves()[slot - 1];
      if (r.ok && !K.freeSlot()) { r.ok = false; r.motivo = 'As seis vagas estão cheias, e a carreira dos dois precisa de uma. Apague uma carreira antes.'; }
      if (!r.ok) { flow.toast(r.motivo, { type: 'erro', seconds: 5 }); return; }
      if (!(await flow.confirm({ title: 'Chamar alguém?', text: `Quem entrar chega ${c.clubId ? 'com contrato no mesmo clube' : 'ao mesmo mural'}, e vocês seguem juntos numa cópia. A carreira de ${vaga.name} fica guardada como está.`, ok: 'Abrir a sala', cancel: 'Agora não' }))) return;
      if (run.c) run.save();
      if (await abreCarreira(flow, app, vaga)) run.larga();
    },
    larga() { run.c = null; run.slot = null; run.s = null; run.dupla = null; },

    skip(until) { const r = K.skipTo(run.c, until); run.step(); return r; },

    resolve(jeito) {
      if (run.dupla) run.dupla.vota(jeito);
      else if (jeito === 'jogar') run.play();
      else if (jeito === 'aovivo') run.aoVivo();
      else run.result(K.simulateMatch(run.c));
    },
    aoVivo() { flow.go('car-aovivo', { onEnd: (out) => run.result(out) }); },
    // O cartaz de antes da bola rolar.
    cartaz(f) { return { title: f.derby || f.comp.name, info: [phaseOf(f), f.venue].filter(Boolean).join(' · ') }; },
    // Partida no campo. No fim, na troca ou ao sair, o que aconteceu volta para a carreira
    // (o que faltava jogar é simulado) e o pós-jogo abre.
    play() {
      const spec = K.matchSpec(run.c), f = run.s.fixture;
      if (!spec) { flow.toast('Você não entra em campo hoje: simule a partida.', { type: 'erro' }); return; }
      app.startMatch({
        ...spec, endScreen: 'car-fim-partida',
        poster: run.cartaz(f),
        quit: { label: 'Sair e simular o resto', title: 'Sair da partida?', text: 'O que já aconteceu vale. O resto do jogo é simulado, e o resultado entra na carreira.', ok: 'Sair', run: () => run.finish() },
      });
    },
    finish() {
      const out = K.applyMatch(run.c, app.session.report());
      app.toMenu();
      run.result(out);
    },
    // A carreira já andou: salva antes de mostrar, para quem fechar o jogo aqui. Recusado (em dupla,
    // o outro caiu na hora), o jogo continua por jogar.
    result(out) {
      if (!out.ok) { flow.toast(out.message, { type: 'erro' }); run.step(); return; }
      run.save(); run.s = K.now(run.c); flow.reset('car-pos-jogo', { out });
    },

    // Explicação de primeira vez: true uma vez só por assunto, neste navegador.
    firstTime(id) { const seen = store.get(TIPS, {}); if (seen[id]) return false; seen[id] = 1; store.set(TIPS, seen); return true; },
  };

  // Fim da partida (tempo esgotado, ou ele saiu e o resto correu): entrega e segue.
  flow.add('car-fim-partida', { render: () => '', enter: () => run.finish() });
  return run;
}
