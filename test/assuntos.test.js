// Testes dos assuntos quentes. Sem internet: as fontes e o Gemini são de mentira.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const A = require('../src/assuntos');
const { abaAssuntos } = require('../src/aba-assuntos');
const { carregarDados } = require('../src/gerar');

const dados = carregarDados(path.join(__dirname, 'fixos', 'dados'));
const AGORA = '2026-12-24T21:00:00.000Z';
const depois = (h) => new Date(Date.parse(AGORA) + h * 3600000).toISOString();

const TRENDS = '<?xml version="1.0"?><rss xmlns:ht="x"><channel><title>Daily</title>' +
  '<item><title>índice de calor</title><ht:approx_traffic>10000+</ht:approx_traffic><ht:news_item><ht:news_item_title>Rio registra 39,4ºC &amp; bate recorde</ht:news_item_title>' +
  '<ht:news_item_url>https://g1.globo.com/a</ht:news_item_url><ht:news_item_source>G1</ht:news_item_source></ht:news_item></item>' +
  '<item><title>jogador</title><ht:approx_traffic>200+</ht:approx_traffic><ht:news_item><ht:news_item_title>&lt;b&gt;Reforço&lt;/b&gt; posta foto</ht:news_item_title>' +
  '<ht:news_item_url>javascript:alert(1)</ht:news_item_url><ht:news_item_source>X</ht:news_item_source></ht:news_item></item></channel></rss>';
const NOTICIAS = { items: [
  { titulo: 'Prévia da inflação foi de 0,67%', introducao: 'Tomate subiu', data_publicacao: '23/12/2026 09:00:00', link: 'http://ibge.gov.br/1' },
  { titulo: 'Notícia velha', data_publicacao: '18/12/2026 09:00:00', link: '' }] };
const CALENDARIO = { items: [
  { titulo: 'Produção Industrial', data_divulgacao: '07/01/2027 12:00:00' }, { titulo: 'PNAD Contínua', data_divulgacao: '29/12/2026 12:00:00' }] };
const WIKI = { query: { mostviewed: [{ ns: 4, title: 'Wikipédia:Página principal', count: 9 }, { ns: 0, title: 'Natal', count: 5000 }] } };

const resposta = (corpo) => ({ ok: true, status: 200, text: async () => corpo, json: async () => corpo });
const internet = (fora = []) => async (url) => {
  if (fora.some(f => url.includes(f))) return { ok: false, status: 429 };
  if (url.includes('trends')) return resposta(TRENDS);
  if (url.includes('calendario')) return resposta(CALENDARIO);
  return resposta(url.includes('ibge') ? NOTICIAS : WIKI);
};
// Gemini de mentira: aprova só o "índice de calor", para o Giro 60
const gemini = async (pedido) => {
  const id = Number(/\[(\d+)\] índice de calor/.exec(pedido)[1]);
  return JSON.stringify({ itens: [{ id, nota: 9, validade: 'dias', canais: [
    { perfil: 'giro-60', pauta: 'Rio bate recorde de calor', gancho: 'Por que parece mais quente?' },
    { perfil: 'giro-60', pauta: 'repetido', gancho: '' }, { perfil: 'inventado', pauta: 'x', gancho: '' }] }] });
};

test('assuntos: lê cada fonte e limpa o que vem da internet', () => {
  const t = A.lerTrends(TRENDS);
  assert.deepStrictEqual(t.map(x => [x.termo, x.volume]), [['índice de calor', 10000], ['jogador', 200]]);
  assert.strictEqual(t[0].noticias[0].titulo, 'Rio registra 39,4ºC & bate recorde');
  assert.strictEqual(t[1].noticias[0].link, '', 'link que não é http(s) é jogado fora');
  assert.throws(() => A.lerTrends('<html>bloqueado</html>'));
  assert.deepStrictEqual(A.lerIBGE(NOTICIAS, '2026-12-24').map(x => x.termo), ['Prévia da inflação foi de 0,67%']);
  assert.deepStrictEqual(A.lerAgendaIBGE(CALENDARIO, '2026-12-24').map(x => x.data), ['2026-12-29', '2027-01-07']);
  assert.deepStrictEqual(A.lerWikipedia(WIKI).map(x => x.termo), ['Natal']);
});

test('assuntos: separa por canal, não pergunta duas vezes e segue sem uma fonte', async () => {
  const r1 = await A.rodada({ anterior: null, perfis: dados.perfis, agora: AGORA, buscar: internet(['wikipedia']), perguntar: gemini });
  assert.strictEqual(r1.erroIA, '');
  assert.strictEqual(r1.base.fontes.wikipedia.ok, false);
  const calor = r1.base.itens.find(x => x.termo === 'índice de calor');
  assert.deepStrictEqual(calor.canais.map(c => [c.perfil, c.pauta]), [['giro-60', 'Rio bate recorde de calor']]);
  assert.strictEqual(r1.base.itens.find(x => x.termo === 'jogador').situacao, 'descartado');

  let perguntas = 0;
  const r2 = await A.rodada({ anterior: r1.base, perfis: dados.perfis, agora: depois(6), buscar: internet(['wikipedia']), perguntar: async () => { perguntas++; } });
  assert.strictEqual(perguntas, 0, 'nada novo: não gasta IA');
  assert.strictEqual(r2.base.itens.length, r1.base.itens.length);
  assert.strictEqual(r2.base.itens.find(x => x.id === calor.id).ultima, depois(6));
});

test('assuntos: Gemini fora do ar guarda tudo e tenta de novo depois', async () => {
  const cai = async () => { throw new Error('HTTP 503'); };
  const r1 = await A.rodada({ anterior: null, perfis: dados.perfis, agora: AGORA, buscar: internet(), perguntar: cai });
  assert.strictEqual(r1.erroIA, 'HTTP 503');
  assert.ok(r1.base.itens.every(x => x.situacao === 'novo'));
  assert.ok(abaAssuntos(dados, r1.base, AGORA).includes('Ainda sem canal (4)'));
  const r2 = await A.rodada({ anterior: r1.base, perfis: dados.perfis, agora: depois(6), buscar: internet(), perguntar: gemini });
  assert.strictEqual(r2.base.itens.find(x => x.termo === 'índice de calor').situacao, 'ideia');
});

test('assuntos: todas as fontes fora = erro (o workflow avisa e a base antiga fica)', async () => {
  await assert.rejects(A.rodada({ anterior: null, perfis: {}, agora: AGORA, buscar: internet(['http']), perguntar: gemini }), /nenhuma fonte respondeu/);
});

test('assuntos: sumiu e voltou é novo; muito antigo sai da base', () => {
  const x = { id: 'a', termo: 'a', ultima: AGORA, situacao: 'descartado', noticias: [], canais: [] };
  const lido = [{ fonte: 'trends', termo: 'A', volume: 5, noticias: [] }];
  assert.strictEqual(A.juntar([x], lido, depois(10))[0].situacao, 'descartado');
  assert.strictEqual(A.juntar([x], lido, depois(100))[0].situacao, 'novo');
  assert.strictEqual(A.juntar([x], [], depois(24 * 31)).length, 0);
});

test('aba Assuntos: comando pronto, some quando vence, texto da internet não vira HTML', async () => {
  const { base } = await A.rodada({ anterior: null, perfis: dados.perfis, agora: AGORA, buscar: internet(), perguntar: gemini });
  const html = abaAssuntos(dados, base, AGORA);
  assert.ok(html.includes('<code>/pauta Rio bate recorde de calor</code>'));
  assert.ok(!html.includes('https://t.me/'), 'sem bot no config.yml: sem botão');
  const robos = ['giro-60', 'varzeiro', 'e-voce', 'jararaca', 'sabia-nao'].map(perfil => ({ perfil, bot: perfil.replace('-', '') + 'bot' }));
  const comBot = abaAssuntos({ ...dados, config: { ...dados.config, robos } }, base, AGORA);
  assert.match(comBot, /href="https:\/\/t\.me\/\w+bot\?text=%2Fpauta%20Rio%20bate%20recorde%20de%20calor"/);
  assert.ok(html.includes('29/12') && html.includes('PNAD Contínua'));
  assert.ok(!abaAssuntos(dados, base, depois(80)).includes('/pauta'), 'venceu (3 dias)');
  assert.ok(abaAssuntos(dados, null, AGORA).includes('Ainda não teve nenhuma leitura'));
  base.itens.forEach(x => { x.situacao = 'novo'; });
  assert.ok(!abaAssuntos(dados, base, AGORA).includes('<b>Reforço'));
});
