// As salas na Vercel: a mesma regra de servidor/salas.js, gravando num Redis por HTTP.
import { criaSalas } from '../servidor/salas.js';
import { redisDoAmbiente } from '../servidor/guardas/redis.js';
import { iceDoAmbiente } from '../servidor/ice.js';

const atende = criaSalas({ guarda: redisDoAmbiente(process.env), ice: iceDoAmbiente(process.env) });

export default {
  // vercel.json manda todo /api/... para cá, com o resto do caminho em ?caminho=.
  fetch(req) {
    const url = new URL(req.url), caminho = url.searchParams.get('caminho');
    if (caminho === null) return atende(req);
    url.pathname = '/api/' + caminho;
    url.searchParams.delete('caminho');
    return atende(new Request(url, req));
  },
};
