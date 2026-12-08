// 🧪 Despertador da Cloudflare (despertador/worker.mjs): sem internet, com um "GitHub" de mentira.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const carregar = () => import('../despertador/worker.mjs');
const semEspera = async () => {};
const ENV = { GH_DISPARO: 'token-falso', GITHUB_REPO: 'igorsantanaadm-hub/central' };

// GitHub de mentira: responde os códigos da lista, um por chamada, e guarda o que recebeu
function githubFalso(...codigos) {
  const chamadas = [];
  const fetchFn = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return { status: codigos[Math.min(chamadas.length - 1, codigos.length - 1)] };
  };
  return { fetchFn, chamadas };
}

test('despertador: chama o Painel do repositório certo com o evento "despertador"', async () => {
  const { disparar } = await carregar();
  const gh = githubFalso(204);
  assert.strictEqual(await disparar(ENV, gh.fetchFn, semEspera), 1);
  assert.strictEqual(gh.chamadas.length, 1);
  assert.strictEqual(gh.chamadas[0].url, 'https://api.github.com/repos/igorsantanaadm-hub/central/dispatches');
  assert.strictEqual(gh.chamadas[0].opcoes.method, 'POST');
  assert.deepStrictEqual(JSON.parse(gh.chamadas[0].opcoes.body), { event_type: 'despertador' });
});

test('despertador: GitHub fora do ar por um instante → tenta de novo (até 3 vezes)', async () => {
  const { disparar } = await carregar();
  const gh = githubFalso(502, 204);
  assert.strictEqual(await disparar(ENV, gh.fetchFn, semEspera), 2);
  const sempreFora = githubFalso(503);
  await assert.rejects(disparar(ENV, sempreFora.fetchFn, semEspera), /HTTP 503/);
  assert.strictEqual(sempreFora.chamadas.length, 3);
});

test('despertador: token recusado não insiste e diz para conferir o GH_DISPARO', async () => {
  const { disparar } = await carregar();
  const gh = githubFalso(401);
  await assert.rejects(disparar(ENV, gh.fetchFn, semEspera), /HTTP 401.*GH_DISPARO/);
  assert.strictEqual(gh.chamadas.length, 1);
});

test('despertador: sem o segredo, erro claro (sem chamar o GitHub)', async () => {
  const { disparar } = await carregar();
  const gh = githubFalso(204);
  await assert.rejects(disparar({ GITHUB_REPO: ENV.GITHUB_REPO }, gh.fetchFn, semEspera), /GH_DISPARO/);
  assert.strictEqual(gh.chamadas.length, 0);
});

test('despertador e Painel: horários combinam (Cloudflare 6h17/12h17/18h17, reserva do GitHub 30 min depois)', () => {
  const raiz = path.join(__dirname, '..');
  const toml = fs.readFileSync(path.join(raiz, 'despertador', 'wrangler.toml'), 'utf8');
  const painel = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'painel.yml'), 'utf8');
  assert.match(toml, /crons = \["17 9,15,21 \* \* \*"\]/);
  assert.match(toml, /GITHUB_REPO = "igorsantanaadm-hub\/central"/);
  assert.match(painel, /repository_dispatch:\s*\n\s*types: \[despertador\]/);
  assert.match(painel, /cron: '47 9,15,21 \* \* \*'/);
});
