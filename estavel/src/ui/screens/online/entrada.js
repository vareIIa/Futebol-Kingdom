// Jogar online: criar sala, entrar com o código, ver as salas abertas. Daqui se sai para a sala
// (sala.js) com uma Sala da rede (src/rede/salas.js) na mão.
import { button, item, selector, letterList, describe, empty, esc, nav } from '../../kit.js';
import { Salas, codigoLimpo } from '../../../rede/salas.js';
import { limpaNome } from '../../../rede/limpa.js';
import { cabeca } from './pecas.js';
import { boneco, temaDoLugar } from './fundo.js';
import { pessoa, pedeNome, meuNome } from './quem.js';
import { abreSala, naSala } from './sala.js';
import { NOME } from './regras.js';

// As duas verdades da ligação direta, ditas onde se decide (docs/multiplayer.md, seção 4).
const ENDERECO = 'Na sala, os dois navegadores se ligam direto e cada um fica sabendo o endereço de internet do outro.';
const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CONVITE = /sala=([A-Za-z0-9]{5})\b/;
const DE_NOVO = 6; // s entre duas olhadas na lista

const redeDe = (app) => (app.rede ||= new Salas());

// Fala com o servidor com um aviso na tela. Voltar desiste: a sala que chegar depois é largada.
async function esperaRede(flow, titulo, faz) {
  let pronto = false, desistiu = false, r = null, erro = null;
  flow.modal({ render: () => `<div class="dialogo on-esperando" role="dialog" aria-modal="true"><h2>${esc(titulo)}</h2><p>Falando com o servidor.</p><i class="on-quica" aria-hidden="true"></i></div>` }).then(() => { desistiu = !pronto; });
  try { r = await faz(); } catch (e) { erro = e; }
  if (desistiu) { if (r && r.sai) r.sai(); return { desistiu }; }
  pronto = true; flow.done(null);
  return { r, erro };
}
const dizErro = (flow, erro, title) => { flow.play('error'); flow.toast(erro.message, { type: 'erro', title, seconds: 6 }); };

// Da tela de vagas para a sala da dupla, já na mesa com aquela carreira escolhida. vaga: a linha de
// K.listSaves(), ou null para começar uma nova. A carreira de um abre para quem entrar chegar nela.
// A sala nasce fechada: só entra quem tem o código. Devolve true se ela abriu.
export async function abreCarreira(flow, app, vaga = null) {
  if (!(await pedeNome(flow))) return;
  const chama = vaga && !vaga.dupla ? { id: crypto.getRandomValues(new Uint32Array(1))[0], slot: vaga.slot } : null;
  const eu = vaga ? limpaNome(vaga.name) : meuNome(), dupla = vaga && vaga.dupla ? `${eu} e ${limpaNome(vaga.ele.name)}` : `Dupla de ${eu}`, nome = [...dupla].length <= NOME ? dupla : eu;
  const { r, erro } = await esperaRede(flow, 'Abrindo a sala', () => redeDe(app).cria({ nome, jogador: meuNome(), senha: '', lista: false }));
  if (r) abreSala(flow, app, r, pessoa(app), { mesa: { qual: chama ? chama.id : vaga ? vaga.id : 'nova', chama } }); else if (erro) dizErro(flow, erro, 'A sala não abriu');
  return !!r;
}

export function registerEntrada(flow, app) {
  const rede = () => redeDe(app), espera = (titulo, faz) => esperaRede(flow, titulo, faz), diz = (erro, title) => dizErro(flow, erro, title);

  // Entra numa sala. Com senha, pergunta até acertar ou desistir.
  async function entra(cod, { trancada = false, nome = '' } = {}) {
    if (!(await pedeNome(flow))) return;
    let senha = '', nota = '';
    for (;;) {
      if (trancada) { senha = await flow.prompt({ title: 'Sala com senha', label: nome ? `Senha da sala ${nome}` : 'Peça a senha a quem criou', max: 24, note: nota, ok: 'Entrar' }); if (senha == null) return; }
      const { r, erro, desistiu } = await espera('Entrando', () => rede().entra(cod, { jogador: meuNome(), senha }));
      if (desistiu) return;
      if (r) { abreSala(flow, app, r, pessoa(app)); return; }
      if (erro.motivo === 'senha') { if (senha) { nota = erro.message; flow.play('error'); } trancada = true; continue; }
      diz(erro, { sumiu: 'Sala não encontrada', cheia: 'Sala cheia', espere: 'Calma', rede: 'Sem conexão' }[erro.motivo] || 'Não entrou');
      return;
    }
  }

  // Quem aperta o primeiro botão pode ter vindo por um convite, ou ter recarregado a página no
  // meio de uma sala. Devolve true se havia para onde ir.
  app.convite = () => rede().convidado();
  app.guardada = () => rede().guardada();
  if (!rede().convidado()) rede().segura(); // o cartaz de abertura pode demorar, e a vaga dele não espera (com convite, ele vai para outra sala)
  app.chegando = async () => {
    const cod = rede().convidado();
    if (cod) { history.replaceState(null, '', location.pathname + location.search); flow.reset('online', {}, ['main']); entra(cod); return true; }
    const guardada = rede().guardada();
    let r = null;
    try { r = await rede().volta(); } catch (e) { diz(e, 'Não deu para voltar à sala'); return false; }
    if (r) abreSala(flow, app, r, pessoa(app), { volta: true }); else if (guardada) entra(guardada); // perdeu a vaga: entra pela porta, que diz se a sala acabou
    return !!guardada;
  };
  // Convite aberto com o jogo já na tela: só fora de partida, e perguntando.
  addEventListener('hashchange', async () => {
    const cod = rede().convidado();
    if (!cod || app.inMatch() || flow.cur === 'title' || naSala()) return;
    if (await flow.confirm({ title: 'Entrar na sala?', text: `O convite é para a sala ${cod}.`, ok: 'Entrar' })) app.chegando();
  });

  // ---------- a entrada ----------

  const LINHAS = [
    { id: 'cria', label: 'Criar sala', size: 10, desc: 'Você recebe um código para mandar a quem vai jogar.' },
    { id: 'codigo', label: 'Tenho um código', size: 7, desc: 'Cinco letras e números, e você já está na sala.' },
    { id: 'salas', label: 'Salas abertas', size: 7, desc: 'Quem está esperando alguém agora.' },
  ];
  flow.add('online', {
    music: 'cheio',
    render: () => `<section class="tela tela-principal on-entrada"><b class="marca">Jogar online</b><div class="principal-lista">
      ${letterList(LINHAS.map((l, i) => ({ ...l, act: 'vai', first: !i, data: { tela: `online-${l.id}` } })))}${describe(LINHAS[0].desc)}
      <div class="on-eu papel" data-group="eu">${item({ id: 'eu', act: 'eu', title: meuNome() || 'Ainda sem nome', sub: 'É assim que o outro vai te ver', media: cabeca(0), end: 'Trocar', ok: 'Trocar o nome' })}</div></div></section>`,
    act: {
      vai: async (el) => { const { tela } = el.dataset; if (await pedeNome(flow)) flow.go(tela); },
      eu: async () => { await pedeNome(flow, true); flow.refresh(); },
    },
    theme: () => null,
    scene: () => ({ models: [boneco(pessoa(app), { pose: 'bola_no_braco' })], view: 'corpo', side: 0.27 }),
  });

  // ---------- criar ----------

  const cadeado = '<svg viewBox="0 0 24 28" class="on-cadeado" role="img" aria-label="Com senha"><path d="M6 13 V9 a6 6 0 0 1 12 0 V13" fill="none" stroke="currentColor" stroke-width="3.4"/><rect x="2.5" y="12.5" width="19" height="14" fill="currentColor"/></svg>';
  flow.add('online-cria', {
    music: 'meio',
    enter: (p) => { const n = `Sala de ${meuNome()}`; p.nome ||= [...n].length <= NOME ? n : meuNome(); p.lista ??= false; p.senha ??= ''; },
    render: (p) => `<section class="tela on-digita on-cria"><div class="on-digita-folha papel"><h1 class="titulo">Criar sala</h1><div class="conteudo" data-group="campos">
        ${item({ id: 'nome', act: 'nome', title: p.nome, sub: 'Nome da sala', end: 'Mudar', ok: 'Mudar o nome' })}
        ${selector({ id: 'lista', label: 'Quem entra', value: p.lista ? 'Quem vir na lista' : 'Quem tem o código', at: p.lista ? 1 : 0, count: 2 })}
        ${item({ id: 'senha', act: 'senha', title: p.senha ? `Senha: ${p.senha}` : 'Sem senha', sub: p.senha ? 'Conte para quem vai entrar' : 'Ponha uma se quiser escolher quem entra', media: p.senha ? cadeado : '', end: p.senha ? 'Tirar' : 'Pôr senha', ok: p.senha ? 'Tirar a senha' : 'Pôr senha' })}</div>
      <div class="on-digita-acoes" data-group="acoes">${button({ id: 'abre', act: 'abre', label: 'Abrir a sala', sub: p.lista ? 'Ela aparece para quem abrir as salas' : 'Ela não aparece em lista nenhuma', strong: true, first: true, ok: 'Abrir' })}</div>
      <p class="on-verdade">${ENDERECO} ${p.lista && !p.senha ? 'Sala aberta é para quem topa jogar com desconhecido.' : 'Mande o código só para quem você conhece.'}</p></div></section>`,
    act: {
      nome: async (el, p) => { const v = await flow.prompt({ title: 'Nome da sala', label: 'É o que aparece na lista', value: p.nome, max: NOME }); if (v) { p.nome = v; flow.refresh(); } },
      senha: async (el, p) => {
        if (p.senha) p.senha = ''; else p.senha = (await flow.prompt({ title: 'Senha da sala', label: 'Quem entrar vai precisar dela', max: 24, note: 'Invente uma só para isto: você vai contar para alguém.' })) || '';
        flow.refresh();
      },
      abre: async (el, p) => {
        const { r, erro } = await espera('Abrindo a sala', () => rede().cria({ nome: p.nome, jogador: meuNome(), senha: p.senha, lista: p.lista }));
        if (r) abreSala(flow, app, r, pessoa(app)); else if (erro) diz(erro, 'A sala não abriu');
      },
    },
    adjust: (k, dir, p) => { p.lista = !p.lista; },
    theme: () => temaDoLugar('laje', 'noite'), scene: () => ({ print: { kind: 'quadra', id: 'laje', hora: 'noite' } }),
  });

  // ---------- entrar com o código ----------

  // Teclado: um campo invisível por cima das casas recebe letras e colar. Controle: cima e baixo
  // giram a letra da casa, os lados andam entre elas.
  const casas = (p) => `<div class="on-casas${p.erro ? ' erro' : ''}">${Array.from({ length: 5 }, (_, i) => `<span class="${i === p.casa ? 'agora' : ''}">${esc((p.v[i] || '').trim())}</span>`).join('')}</div>`;
  const cola = async (p) => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch { flow.toast('O navegador não deixou colar por aqui. Use Ctrl+V ou digite o código.', { type: 'erro' }); return; }
    const m = CONVITE.exec(t); p.v = m ? m[1].toUpperCase() : codigoLimpo(t); p.casa = Math.min(4, p.v.length); p.erro = false;
    flow.refresh();
  };
  flow.add('online-codigo', {
    music: 'meio',
    enter: (p) => { p.v ||= ''; p.casa = Math.min(4, p.v.length); p.erro = false; },
    render: (p) => { const teclado = flow.family === 'keyboard'; return `<section class="tela on-digita"><div class="on-digita-folha papel"><h1 class="titulo">Qual é o código?</h1>
      <div class="on-casas-caixa">${casas(p)}${teclado ? `<input id="textField" type="text" class="on-casas-campo" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Código da sala" value="${esc(p.v)}">` : ''}</div>
      <p class="on-digita-nota">${teclado ? 'Digite ou cole. O convite inteiro também serve.' : 'Cima e baixo trocam a letra, os lados andam.'}</p>
      <div class="on-digita-acoes" data-group="acoes">${button({ id: 'entra', act: 'entra', label: 'Entrar na sala', strong: true, first: true, ok: 'Entrar' })}</div>
      <p class="on-verdade">Se a ligação não abrir, a rede de um dos dois barra ligação direta, como a de escola e empresa. Troque de Wi-Fi ou use a internet do celular.</p></div></section>`; },
    mount: (p, el) => {
      const f = el.querySelector('#textField');
      if (!f) return;
      f.focus({ preventScroll: true }); f.setSelectionRange(f.value.length, f.value.length);
      f.oninput = () => {
        const antes = p.v, m = CONVITE.exec(f.value);
        p.v = m ? m[1].toUpperCase() : codigoLimpo(f.value); p.casa = Math.min(4, p.v.length); p.erro = false; f.value = p.v;
        el.querySelector('.on-casas').outerHTML = casas(p); if (p.v !== antes) flow.play('key');
      };
    },
    joga: (inp, p) => {
      if (flow.family === 'keyboard' || !(inp.navX || inp.navZ)) return false;
      if (inp.navZ) {
        const v = [...p.v.padEnd(5, ' ')], at = LETRAS.indexOf(v[p.casa]);
        v[p.casa] = LETRAS[at < 0 ? (inp.navZ > 0 ? 0 : LETRAS.length - 1) : (at + inp.navZ + LETRAS.length) % LETRAS.length]; p.v = v.join('').trimEnd(); p.erro = false; flow.play('change', inp.navZ);
      } else { p.casa = Math.min(4, Math.max(0, p.casa + inp.navX)); flow.play('focus'); }
      flow.refresh();
      return true;
    },
    act: {
      entra: async (el, p) => {
        const cod = codigoLimpo(p.v);
        if (cod.length === 5) { await entra(cod); if (flow.cur !== 'online-codigo') return; } else { flow.play('error'); flow.toast('O código tem cinco letras e números.', { type: 'erro' }); }
        p.erro = true; flow.refresh();
      },
    },
    extra: (p) => ({ west: { label: 'Colar', run: () => { cola(p); } } }),
    theme: () => temaDoLugar('viaduto', 'noite'),
    scene: () => ({ print: { kind: 'quadra', id: 'viaduto', hora: 'noite' } }),
  });

  // ---------- a lista ----------

  async function olha(p) {
    if (p.olhando) return;
    p.olhando = true; p.t = 0;
    try { p.salas = await rede().lista(); p.erro = null; } catch (e) { p.erro = e; }
    p.olhando = false;
    if (flow.cur === 'online-salas' && flow.params === p && !flow.modals.length) flow.refresh();
  }
  const linha = (s, i) => `<button type="button" class="on-linha"${nav({ id: `s:${s.codigo}`, act: 'entra', off: s.gente > 1 ? 'Essa sala já tem dois. Escolha outra ou crie a sua.' : null, first: !i, ok: 'Entrar', data: { codigo: s.codigo, trancada: s.trancada ? 1 : '', nome: s.nome } })}>
    <span class="on-linha-nome"><b>${esc(s.nome)}</b><small>${esc(s.dono)}</small></span><span class="on-linha-jogo">${esc(s.resumo || 'Escolhendo o jogo')}</span><span class="on-linha-fim">${s.trancada ? cadeado : ''}<b class="num">${s.gente}/2</b></span></button>`;
  const cria = (first) => button({ id: 'cria', act: 'cria', label: 'Criar a minha', first, strong: first });
  flow.add('online-salas', {
    music: 'meio',
    enter: (p) => { olha(p); },
    tick: (dt, p) => { p.t += dt; if (p.t > DE_NOVO && !flow.modals.length) olha(p); },
    render: (p) => {
      const L = p.salas, corpo = p.erro && !L ? `${empty('A lista não veio', p.erro.message)}<div class="on-lista-acoes" data-group="acoes">${button({ id: 'denovo', act: 'denovo', label: 'Tentar de novo', strong: true, first: true })}</div>`
        : !L ? empty('Procurando salas', 'Um instante.')
          : !L.length ? `${empty('Ninguém esperando agora', 'Crie a sua: ela aparece aqui para quem abrir a lista.')}<div class="on-lista-acoes" data-group="acoes">${cria(true)}</div>`
            : `<div class="conteudo on-lista" data-scroll="salas" data-group="salas">${L.map(linha).join('')}</div><div class="on-lista-acoes" data-group="acoes">${cria(false)}</div>`;
      return `<section class="tela tela-folha on-salas"><div class="lambe"><span class="caber" data-fit="11">Salas</span><span class="caber" data-fit="8">abertas</span><p class="descricao">Gente esperando alguém para jogar.</p></div>
        <div class="folha papel"><h2 class="secao">${L && L.length ? `${L.length} ${L.length === 1 ? 'sala' : 'salas'} agora` : 'Agora'}</h2>${corpo}<p class="on-verdade">Sala aberta é para quem topa jogar com desconhecido. ${ENDERECO} Com amigo, use código ou senha.</p></div></section>`;
    },
    act: {
      entra: (el) => { entra(el.dataset.codigo, { trancada: !!el.dataset.trancada, nome: el.dataset.nome }); },
      cria: () => flow.go('online-cria', { lista: true }), denovo: (el, p) => { p.erro = null; olha(p); flow.refresh(); },
    },
    extra: (p) => ({ west: { label: 'Atualizar', run: () => { olha(p); } } }),
    theme: () => temaDoLugar('terrao', 'tarde'), scene: () => ({ print: { kind: 'quadra', id: 'terrao', hora: 'tarde' } }),
  });
}
