// As salas do jogo online: quem está, a senha e os recados que um navegador deixa para o outro
// montar a ligação direta. A partida não passa por aqui. JavaScript puro, sem saber onde roda:
// recebe um Request e devolve um Response (docs/multiplayer.md, seção 4).
//
//   criaSalas({ guarda, agora, sorteia, ice }) → async (Request) => Response
//
// guarda: onde fica gravado (guardas/). Toda gravação é condicional: só vale se ninguém mexeu
// desde a leitura. É o que faz só um entrar quando dois chegam juntos.
//   sala/CODIGO   a sala inteira, com os recados
//   indice        todas as salas numa linha cada: a lista sai de uma leitura só
import { limpaNome, limpaTexto } from '../src/rede/limpa.js';

const S = 1000;
export const REGRA = Object.freeze({
  vida: 90 * S,         // sem sinal por esse tempo, a sala some
  adeus: 20 * S,        // fechou a aba: o tempo de quem só recarregou a página voltar
  salas: 200, lista: 60,
  corpo: 24 * 1024, dado: 16 * 1024, recados: 32, pilha: 64 * 1024,
  resumo: 48, senha: 64,
  erros: 5, espera: 60 * S,
  voltas: 100000,       // do PBKDF2
});
// Pedidos por minuto de cada endereço. A conta fica na memória deste processo: segura abuso
// simples sem gastar gravação; quem guarda a senha é o limite da própria sala.
const POR_MINUTO = { cria: 12, entra: 30, lista: 60, ice: 30, recado: 240 };

// Sem vogal (não forma palavra) nem os que se confundem: 0 e O, 1, I e L.
const LETRAS = 'BCDFGHJKMNPQRSTVWXYZ23456789';
const TIPOS = new Set(['chama', 'oferta', 'resposta', 'gelo']);
const STATUS = { pedido: 400, senha: 403, ficha: 403, origem: 403, sumiu: 404, caminho: 404, metodo: 405, cheia: 409, grande: 413, espere: 429, lotado: 503, ocupado: 503, falhou: 500 };

class Erro extends Error { constructor(motivo, mais) { super(motivo); this.motivo = motivo; this.mais = mais; } }
const nao = (motivo, mais) => { throw new Erro(motivo, mais); };

const responde = (status, corpo, cab) => new Response(JSON.stringify(corpo), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cab },
});

const hex = (b) => Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join('');
const deHex = (s) => Uint8Array.from(s.match(/../g), (v) => parseInt(v, 16));
const utf8 = (s) => new TextEncoder().encode(s);
// Compara sem parar na primeira diferença: a demora da resposta não conta quantas letras bateram.
function igual(a, b) {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length);
  return d === 0;
}
const marca = async (ficha) => hex(await crypto.subtle.digest('SHA-256', utf8(ficha)));
async function cifra(senha, sal) {
  const k = await crypto.subtle.importKey('raw', utf8(senha.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deHex(sal), iterations: REGRA.voltas }, k, 256));
}

// O corpo, sem confiar no tamanho anunciado: passou do teto, para de ler.
async function corpoDe(req) {
  if (Number(req.headers.get('content-length')) > REGRA.corpo) nao('grande');
  if (!req.body) return {};
  const partes = [], r = req.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    if ((n += value.length) > REGRA.corpo) { r.cancel().catch(() => {}); nao('grande'); }
    partes.push(value);
  }
  if (!n) return {};
  const tudo = new Uint8Array(n);
  let i = 0;
  for (const p of partes) { tudo.set(p, i); i += p.length; }
  let o;
  try { o = JSON.parse(new TextDecoder().decode(tudo)); } catch { nao('pedido'); }
  return o && typeof o === 'object' && !Array.isArray(o) ? o : nao('pedido');
}

const enderecoDe = (req) => req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();

export function criaSalas({ guarda, agora = Date.now, sorteia = (n) => crypto.getRandomValues(new Uint8Array(n)), ice = () => [] }) {
  const chave = (codigo) => 'sala/' + codigo;
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---------- freio por endereço ----------

  const pedidos = new Map();
  function freio(req, rota) {
    const quem = enderecoDe(req);
    if (!quem) return;
    const t = agora(), k = rota + ' ' + quem, L = (pedidos.get(k) || []).filter((q) => q > t - 60 * S);
    if (L.length >= POR_MINUTO[rota]) nao('espere', { segundos: Math.ceil((L[0] + 60 * S - t) / S) });
    L.push(t); pedidos.set(k, L);
    if (pedidos.size > 5000) for (const [q, l] of pedidos) if (l[l.length - 1] < t - 60 * S) pedidos.delete(q);
  }

  // ---------- gravação condicional ----------

  // Lê, muda e grava; se outro gravou no meio, começa de novo com o que ele deixou. fn pode
  // recusar (nao) ou devolver false para não gravar.
  async function muda(k, fn, vazio = null) {
    for (let i = 0; i < 10; i++) {
      const g = await guarda.le(k), v = g ? g.valor : vazio && vazio();
      const r = await fn(v);
      if (r === false) return v;
      if (await guarda.poe(k, v, { versao: g ? g.versao : null, vence: Math.ceil(REGRA.vida / S) + 60 })) return v;
      await espera(5 + (i + 1) * 20 * (sorteia(1)[0] / 255));
    }
    return nao('ocupado');
  }

  const some = (sala, t) => !sala || sala.gente[0].vivo <= t - REGRA.vida;
  function arruma(sala, t) { // quem sumiu sem avisar perde a vaga
    const g = sala.gente[1];
    if (g && g.vivo <= t - REGRA.vida) { sala.gente[1] = null; sala.recados = []; }
    return sala;
  }
  const mudaSala = (codigo, fn) => muda(chave(codigo), (sala) => {
    if (some(sala, agora())) nao('sumiu');
    return fn(arruma(sala, agora()));
  });
  async function leSala(codigo) {
    const g = await guarda.le(chave(codigo));
    if (!g || some(g.valor, agora())) nao('sumiu');
    return arruma(g.valor, agora());
  }

  // ---------- índice ----------

  const linha = (s) => ({ v: s.gente[0].vivo, s: s.lista ? { nome: s.nome, dono: s.gente[0].nome, resumo: s.resumo, trancada: !!s.senha, gente: s.gente.filter(Boolean).length } : null });
  async function noIndice(codigo, sala) {
    let mortas;
    await muda('indice', (I) => {
      const t = agora();
      mortas = Object.keys(I).filter((c) => c !== codigo && I[c].v <= t - REGRA.vida);
      for (const c of mortas) delete I[c];
      if (!sala) { if (!I[codigo] && !mortas.length) return false; delete I[codigo]; return true; }
      if (!I[codigo] && Object.keys(I).length >= REGRA.salas) nao('lotado');
      I[codigo] = linha(sala);
      return true;
    }, () => ({}));
    // A guarda que não vence sozinha (Netlify Blobs) é varrida por aqui.
    for (const c of mortas) { const g = await guarda.le(chave(c)); if (g && some(g.valor, agora())) await guarda.apaga(chave(c)); }
  }
  // O índice pode atrasar um pouco: se a gravação dele não deu certo, o próximo sinal de vida acerta.
  const avisa = (codigo, sala) => noIndice(codigo, sala).catch((e) => { if (!(e instanceof Erro)) throw e; });

  // ---------- quem está pedindo ----------

  async function fichaDe(req) {
    const m = /^Bearer ([0-9a-f]{48})$/.exec(req.headers.get('authorization') || '');
    return m ? marca(m[1]) : nao('ficha');
  }
  function lugar(sala, f) {
    let eu = -1;
    sala.gente.forEach((g, i) => { if (g && igual(g.ficha, f)) eu = i; });
    return eu < 0 ? nao('ficha') : eu;
  }
  const novaFicha = async (nome) => { const ficha = hex(sorteia(24)); return [ficha, { nome, ficha: await marca(ficha), vivo: agora() }]; };
  const nomes = (sala) => sala.gente.map((g) => (g ? g.nome : null));
  const senhaDe = (v) => (typeof v === 'string' && v ? (v.length > REGRA.senha ? nao('pedido') : v) : '');
  const resumoDe = (v) => (typeof v === 'string' ? limpaTexto(v, REGRA.resumo) : '');

  // ---------- pedidos ----------

  async function cria(req) {
    freio(req, 'cria');
    const c = await corpoDe(req), senha = senhaDe(c.senha), dono = limpaNome(c.jogador) || 'Jogador';
    const [ficha, gente] = await novaFicha(dono);
    const sala = { nome: limpaNome(c.nome) || 'Sala', resumo: '', lista: !!c.lista, senha: null, gente: [gente, null], n: 0, recados: [], erros: [], noIndice: agora() };
    if (senha) { const sal = hex(sorteia(16)); sala.senha = { sal, cifra: await cifra(senha, sal) }; }
    for (let i = 0; i < 6; i++) {
      let codigo = '';
      while (codigo.length < 5) for (const b of sorteia(8)) if (b < 252 && codigo.length < 5) codigo += LETRAS[b % LETRAS.length];
      if (!await guarda.poe(chave(codigo), sala, { versao: null, vence: Math.ceil(REGRA.vida / S) + 60 })) continue;
      try { await noIndice(codigo, sala); } catch (e) { await guarda.apaga(chave(codigo)); throw e; }
      return { codigo, ficha, nome: sala.nome, jogador: dono };
    }
    return nao('ocupado');
  }

  async function lista(req) {
    freio(req, 'lista');
    const g = await guarda.le('indice'), t = agora(), I = g ? g.valor : {};
    return Object.keys(I).filter((c) => I[c].s && I[c].v > t - REGRA.vida)
      .sort((a, b) => I[a].s.gente - I[b].s.gente || I[b].v - I[a].v).slice(0, REGRA.lista).map((codigo) => ({ codigo, ...I[codigo].s }));
  }

  async function entra(req, codigo) {
    freio(req, 'entra');
    const c = await corpoDe(req), senha = senhaDe(c.senha), jogador = limpaNome(c.jogador) || 'Jogador';
    const vaga = (s) => { if (s.gente[1]) nao('cheia'); };
    let sala = await leSala(codigo);
    vaga(sala);
    if (sala.senha) {
      if (!senha) nao('senha');
      // A tentativa conta antes da resposta: cem ao mesmo tempo não rendem mais que cinco.
      sala = await mudaSala(codigo, (s) => {
        const t = agora();
        vaga(s);
        s.erros = s.erros.filter((q) => q > t - REGRA.espera);
        if (s.erros.length >= REGRA.erros) nao('espere', { segundos: Math.ceil((s.erros[0] + REGRA.espera - t) / S) });
        s.erros.push(t);
      });
      if (!igual(await cifra(senha, sala.senha.sal), sala.senha.cifra)) nao('senha');
    }
    const [ficha, gente] = await novaFicha(jogador);
    sala = await mudaSala(codigo, (s) => { vaga(s); s.gente[1] = gente; s.recados = []; s.erros = []; s.noIndice = agora(); });
    await avisa(codigo, sala);
    return { ficha, dono: sala.gente[0].nome, nome: sala.nome, jogador, n: sala.n };
  }

  async function recado(req, codigo) {
    freio(req, 'recado');
    const f = await fichaDe(req), c = await corpoDe(req);
    if (!TIPOS.has(c.tipo)) nao('pedido');
    const dado = c.dado === undefined ? null : c.dado, peso = JSON.stringify(dado).length;
    if (peso > REGRA.dado) nao('grande');
    const sala = await mudaSala(codigo, (s) => {
      const de = lugar(s, f);
      // Pedido ou resposta novos valem no lugar de tudo que este já tinha dito.
      if (c.tipo === 'oferta' || c.tipo === 'resposta') s.recados = s.recados.filter((r) => r.de !== de);
      s.recados.push({ n: ++s.n, de, tipo: c.tipo, dado, peso });
      let soma = s.recados.reduce((a, r) => a + r.peso, 0);
      while (s.recados.length > REGRA.recados || soma > REGRA.pilha) soma -= s.recados.shift().peso;
    });
    return { n: sala.n };
  }

  async function recados(req, codigo, url) {
    const f = await fichaDe(req), desde = Math.max(0, Math.floor(Number(url.searchParams.get('desde')) || 0));
    const sala = await leSala(codigo), eu = lugar(sala, f);
    return { recados: sala.recados.filter((r) => r.de !== eu && r.n > desde).map(({ n, tipo, dado }) => ({ n, tipo, dado })), gente: nomes(sala), n: sala.n };
  }

  async function vivo(req, codigo) {
    const f = await fichaDe(req), c = await corpoDe(req);
    let eu, atualiza;
    const sala = await mudaSala(codigo, (s) => {
      const t = agora();
      eu = lugar(s, f);
      s.gente[eu].vivo = t;
      if (c.juntos && s.gente[1 - eu]) s.gente[1 - eu].vivo = t; // com a ligação aberta, um responde pelos dois
      const antes = s.resumo;
      if (eu === 0 && c.resumo !== undefined) s.resumo = resumoDe(c.resumo);
      atualiza = s.resumo !== antes || s.noIndice <= t - 35 * S;
      if (atualiza) s.noIndice = t;
    });
    if (atualiza) await avisa(codigo, sala);
    return { gente: nomes(sala), nome: sala.nome, eu, n: sala.n };
  }

  // talvez: a aba está fechando, mas pode ser só a página recarregando.
  async function sai(req, codigo) {
    const f = await fichaDe(req), c = await corpoDe(req);
    let fim = false;
    const sala = await mudaSala(codigo, (s) => {
      const eu = lugar(s, f);
      if (c.talvez) { s.gente[eu].vivo = Math.min(s.gente[eu].vivo, agora() - REGRA.vida + REGRA.adeus); s.noIndice = 0; return; }
      if (eu === 0) { fim = true; return false; }
      s.gente[1] = null; s.recados = []; s.noIndice = agora();
    });
    if (fim) await guarda.apaga(chave(codigo));
    await avisa(codigo, fim ? null : sala);
    return {};
  }

  // ---------- caminho ----------

  const DA_SALA = { entra: ['POST', entra], recado: ['POST', recado], recados: ['GET', recados], vivo: ['POST', vivo], sai: ['POST', sai] };
  async function atende(req) {
    // De outro site, o navegador não deixa ler a resposta, mas o pedido chegaria.
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') nao('origem');
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '').split('/').slice(1);
    if (p[0] !== 'api') nao('caminho');
    if (p[1] === 'ice' && p.length === 2) {
      if (req.method !== 'GET') nao('metodo');
      freio(req, 'ice');
      return { iceServers: await ice() };
    }
    if (p[1] !== 'salas') nao('caminho');
    if (p.length === 2) return req.method === 'POST' ? cria(req) : req.method === 'GET' ? lista(req) : nao('metodo');
    const codigo = p[2].toUpperCase(), rota = Object.hasOwn(DA_SALA, p[3]) ? DA_SALA[p[3]] : null;
    if (p.length !== 4 || !rota) nao('caminho');
    if (req.method !== rota[0]) nao('metodo');
    if (!/^[A-Z0-9]{5}$/.test(codigo)) nao('sumiu');
    return rota[1](req, codigo, url);
  }

  return async (req) => {
    try { return responde(200, await atende(req)); } catch (e) {
      if (!(e instanceof Erro)) { console.error('salas:', e); return responde(500, { erro: 'falhou' }); }
      return responde(STATUS[e.motivo], { erro: e.motivo, ...e.mais }, e.mais && e.mais.segundos ? { 'Retry-After': String(e.mais.segundos) } : null);
    }
  };
}
