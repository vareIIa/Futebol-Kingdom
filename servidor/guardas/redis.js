// Guarda num Redis por HTTP, no jeito do Upstash (o que a Vercel oferece): um POST com o
// comando em JSON. Cada chave guarda 'versão|valor', e um script troca os dois de uma vez, só
// se a versão ainda for a lida.
const TROCA = "local g = redis.call('GET', KEYS[1]) if g and string.sub(g, 1, #ARGV[1] + 1) == ARGV[1] .. '|' then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0";

export function guardaRedis({ url, chave, prefixo = 'futebol/', busca = fetch }) {
  async function manda(...cmd) {
    const r = await busca(url, { method: 'POST', headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error('redis: ' + (j.error || r.status));
    return j.result;
  }
  return {
    async le(k) {
      const t = await manda('GET', prefixo + k);
      if (t === null) return null;
      const i = t.indexOf('|');
      return { valor: JSON.parse(t.slice(i + 1)), versao: t.slice(0, i) };
    },
    async poe(k, valor, { versao, vence }) {
      const texto = crypto.randomUUID() + '|' + JSON.stringify(valor);
      if (versao === null) return await manda('SET', prefixo + k, texto, 'NX', 'EX', String(vence)) === 'OK';
      return await manda('EVAL', TROCA, '1', prefixo + k, versao, texto, String(vence)) === 1;
    },
    async apaga(k) { await manda('DEL', prefixo + k); },
  };
}

// As variáveis que a integração do Upstash cria: com o nome dela ou com o que a Vercel dá.
export function redisDoAmbiente(env) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL, chave = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (!url || !chave) throw new Error('Falta o Redis: crie um banco Upstash na Vercel (Storage) e ligue ao projeto.');
  return guardaRedis({ url, chave });
}
