// ⏰ Despertador da central (Cloudflare Worker, grátis) — 08/12/2026
// O horário agendado do GitHub (cron do painel.yml) às vezes atrasa ou é pulado: em 04/12 e 08/12
// a página ficou com a data do dia anterior. O "Cron Trigger" da Cloudflare chega na hora, então é ele
// que chama o Painel às 6h17, 12h17 e 18h17 (Brasília). O cron do GitHub continua como reserva.
//
// Como chama: POST na API do GitHub (evento repository_dispatch "despertador") com o segredo
// GH_DISPARO, um token do GitHub que só enxerga o repositório central. O Worker não lê nem guarda nada.
// Instalação: aba Actions → "Instalar o despertador (Cloudflare)" → Run workflow.

// Chama o Painel. fetchFn e espera só existem para o teste (sem internet e sem esperar de verdade).
export async function disparar(env, fetchFn = fetch, espera = ms => new Promise(ok => setTimeout(ok, ms))) {
  if (!env.GH_DISPARO) throw new Error('falta o segredo GH_DISPARO no Worker (rode "Instalar o despertador")');
  if (!env.GITHUB_REPO) throw new Error('falta GITHUB_REPO no wrangler.toml');
  let ultimoErro = '';
  // até 3 tentativas, com 20 s entre elas (o GitHub às vezes responde 5xx por um instante)
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetchFn('https://api.github.com/repos/' + env.GITHUB_REPO + '/dispatches', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + env.GH_DISPARO,
          accept: 'application/vnd.github+json',
          'content-type': 'application/json',
          'user-agent': 'central-despertador',
        },
        body: JSON.stringify({ event_type: 'despertador' }),
      });
      if (r.status === 204) return tentativa;   // 204 = o GitHub aceitou e vai rodar o Painel
      ultimoErro = 'o GitHub respondeu HTTP ' + r.status +
        (r.status === 401 || r.status === 403 || r.status === 404 ? ' (confira o token GH_DISPARO)' : '');
      if (r.status < 500) break;                // erro de token/permissão: tentar de novo não adianta
    } catch (e) {
      ultimoErro = e.message;
    }
    if (tentativa < 3) await espera(20000);
  }
  throw new Error(ultimoErro);
}

export default {
  // Chamado pela Cloudflare nos horários do wrangler.toml → [triggers] crons
  async scheduled(evento, env, ctx) {
    ctx.waitUntil(disparar(env).then(
      t => console.log('Painel chamado (tentativa ' + t + ')'),
      e => { console.log('Não consegui chamar o Painel: ' + e.message + ' (o cron de reserva do GitHub roda 30 min depois)'); throw e; },
    ));
  },
};
