// Armazenamento local (opções, som, carreiras), sempre em JSON.
//
// Com ?teste no endereço tudo fica só na memória da aba e o som nasce mudo: teste
// nenhum lê, muda ou apaga o que é do jogador.
export const TESTE = new URLSearchParams(location.search).has('teste');

const memory = new Map();
const backend = TESTE
  ? { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) }
  : window.localStorage;

export const store = {
  // Valor salvo, ou fallback se não houver (ou se estiver corrompido).
  get(key, fallback = null) {
    try { const v = JSON.parse(backend.getItem(key)); return v == null ? fallback : v; } catch { return fallback; }
  },
  // Devolve false se não deu para salvar (modo privado, espaço cheio).
  set(key, value) {
    try { backend.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) { try { backend.removeItem(key); } catch { /* nada a apagar */ } },
  keys: () => (TESTE ? [...memory.keys()] : Object.keys(backend)),
};
