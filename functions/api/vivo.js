// ☁️ Função da Cloudflare (Pages Functions): responde em /api/vivo.
// Quando a página abre, o navegador pede este endereço; a função lê os robôs NA HORA
// (só leitura, com o segredo GH_LEITURA guardado na Cloudflare) e devolve o HTML novo
// das abas Agendados e Robôs. Se der qualquer erro, a página fica com o que já tinha.
//
// Grátis: até 100 mil acessos por dia (o uso é de dezenas). O código de verdade está em src/vivo.js.

import vivo from '../../src/vivo.js';

const resposta = (corpo, status = 200) => new Response(JSON.stringify(corpo), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    // o navegador pode reaproveitar por 1 minuto (abrir e fechar a página não lê tudo de novo)
    'cache-control': 'private, max-age=60',
  },
});

export async function onRequestGet({ request, env }) {
  try {
    if (!env.GH_LEITURA) return resposta({ ok: false, erro: 'falta o segredo GH_LEITURA na Cloudflare' });
    // vivo.json = última leitura completa do painel + o pedaço de dados/ que as abas usam
    const base = await (await env.ASSETS.fetch(new URL('/vivo.json', request.url))).json();
    return resposta(await vivo.montarAoVivo(base, env.GH_LEITURA, new Date().toISOString()));
  } catch (e) {
    return resposta({ ok: false, erro: String(e && e.message || e) }, 500);
  }
}
