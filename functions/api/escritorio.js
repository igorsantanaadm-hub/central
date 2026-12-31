// ☁️ Função da Cloudflare (Pages Functions): responde em /api/escritorio.
// A página escritorio.html pede este endereço de tempos em tempos; a função lê os robôs dos 5 canais de vídeo
// (só leitura, com o segredo GH_LEITURA que já existe) e devolve o que cada equipe está fazendo.
//
// A resposta fica guardada 25 segundos na Cloudflare: várias telas abertas não gastam mais leituras do GitHub.
// Grátis: mesmos limites de /api/vivo. O código de verdade está em src/escritorio.js.

import escritorio from '../../src/escritorio.js';

const SEGUNDOS = 25;
const resposta = (corpo, status = 200) => new Response(JSON.stringify(corpo), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=' + SEGUNDOS : 'no-store' },
});

export async function onRequestGet({ request, env, waitUntil }) {
  try {
    if (!env.GH_LEITURA) return resposta({ ok: false, erro: 'falta o segredo GH_LEITURA na Cloudflare' }, 500);
    const chave = new Request(new URL('/api/escritorio', request.url)); // sem o que vier depois do "?"
    const guardada = await caches.default.match(chave);
    if (guardada) return guardada;
    // vivo.json (última leitura do painel): traz as pautas mais velhas ainda abertas, os repositórios e as cotas
    const base = await env.ASSETS.fetch(new URL('/vivo.json', request.url)).then(r => r.json()).catch(() => null);
    const nova = resposta(await escritorio.lerEscritorio(base, env.GH_LEITURA));
    waitUntil(caches.default.put(chave, nova.clone()));
    return nova;
  } catch (e) {
    return resposta({ ok: false, erro: String(e && e.message || e) }, 500);
  }
}
