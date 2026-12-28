// As salas no Netlify: a mesma regra de servidor/salas.js, gravando no Netlify Blobs.
import { getStore } from '@netlify/blobs';
import { criaSalas } from '../../servidor/salas.js';
import { guardaBlobs } from '../../servidor/guardas/blobs.js';
import { iceDoAmbiente } from '../../servidor/ice.js';

const atende = criaSalas({ guarda: guardaBlobs(() => getStore({ name: 'salas', consistency: 'strong' })), ice: iceDoAmbiente(process.env) });

export default (req) => atende(req);
export const config = { path: '/api/*' };
