// Testes da busca do YouTube. Sem internet e sem chave: o YouTube e o Gemini são de mentira.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const Y = require('../src/teste-youtube');
const { carregarDados } = require('../src/gerar');

const { perfis } = carregarDados(path.join(__dirname, 'fixos', 'dados'));
const AGORA = '2026-12-31T06:07:00.000Z';   // 3h07 de Brasília
const depois = (h) => new Date(Date.parse(AGORA) + h * 3600000).toISOString();
const CFG = { dias_de_teste: 7, leituras_por_dia: 3, minimo_visualizacoes: 1000, canais: {
  'sabia-nao': { dias: 7, escolhe_as: ['06:07'], buscas: ['animais'] }, varzeiro: { dias: 2, escolhe_as: ['10:37'], buscas: ['futebol'] } } };

const ok = (j) => ({ ok: true, status: 200, json: async () => j });
const nega = (status, reason, message = '') => ({ ok: false, status, json: async () => ({ error: { message, errors: [{ reason }] } }) });
const VIDEOS = { animais: [['a1', 'TÍTULO SECRETO do polvo', 5000], ['a2', 'pouco visto', 10]], futebol: [['f1', 'Título secreto da bola', 9000]] };
function youtube({ falha } = {}) {
  const pedidos = [];
  const buscar = async (url, op) => {
    const u = new URL(url); pedidos.push({ u, op });
    if (u.pathname.endsWith('/search')) {
      const q = u.searchParams.get('q');
      if (falha && falha(q)) return falha(q);
      return ok({ items: VIDEOS[q].map(([id, title]) => ({ id: { videoId: id }, snippet: { title } })) });
    }
    const todos = Object.values(VIDEOS).flat();
    return ok({ items: u.searchParams.get('id').split(',').map(id => ({ id, statistics: { viewCount: String(todos.find(v => v[0] === id)[2]) } })) });
  };
  return { buscar, pedidos };
}
const gemini = async (pedido) => JSON.stringify({ itens: [
  { ids: [Number(/\[(\d+)\] TÍTULO SECRETO do polvo/.exec(pedido)[1])], nota: 9, tema: 'Por que o polvo tem três corações' },
  { ids: [Number(/\[(\d+)\] Título secreto da bola/.exec(pedido)[1])], nota: 3, tema: 'fraco' }, { ids: [99], nota: 10, tema: 'inventado' }] });
const rodar = (x) => Y.leitura({ cfg: CFG, anterior: null, perfis, chave: 'CHAVE', agora: AGORA, buscar: youtube().buscar, perguntar: gemini, ...x });

test('teste do YouTube: o buscas.yml de verdade está certo e cabe no limite grátis', () => {
  assert.deepStrictEqual(Y.conferirConfig(Y.lerConfig()), []);
  const ruim = structuredClone(CFG);
  ruim.canais.varzeiro.escolhe_as = ['25:00']; ruim.canais['sabia-nao'].buscas = Array(40).fill('x'); ruim.canais.outro = CFG.canais.varzeiro;
  assert.strictEqual(Y.conferirConfig(ruim).length, 3);
});

test('teste do YouTube: guarda só tema e contagem, nunca dado da API nem a chave', async () => {
  const y = youtube(), { resultados: r } = await rodar({ buscar: y.buscar });
  assert.deepStrictEqual(r.temas.map(t => [t.canal, t.tema]), [['sabia-nao', 'Por que o polvo tem três corações']]);
  assert.deepStrictEqual([r.leituras[0].canais['sabia-nao'].novos, r.leituras[0].canais['sabia-nao'].serviram], [1, 1], 'o pouco visto não entra');
  const tudo = JSON.stringify(r) + Y.resumo(r, CFG, perfis, AGORA);
  for (const proibido of [/secreto/i, /"a1"/, /"f1"/, /5000/, /9000/, /CHAVE/]) assert.ok(!proibido.test(tudo), String(proibido));
  assert.ok(y.pedidos.every(p => !p.u.href.includes('CHAVE') && p.op.headers['x-goog-api-key'] === 'CHAVE'));
  assert.strictEqual(y.pedidos[0].u.searchParams.get('publishedAfter'), '2026-12-24T06:07:00Z');
});

test('teste do YouTube: vídeo já visto não gasta IA; título copiado é recusado', async () => {
  const a = await rodar();
  const b = await rodar({ anterior: a.resultados, agora: depois(6), perguntar: async () => assert.fail('não devia perguntar') });
  assert.strictEqual(b.resultados.leituras.length, 2);
  assert.strictEqual(b.resultados.temas.length, 1);
  assert.strictEqual(Y.inicioDoTeste(b.resultados), AGORA);
  assert.deepStrictEqual(Y.lerResposta('{"itens":[{"ids":[1],"nota":9,"tema":"Titulo, igual!"}]}', [{ canal: 'varzeiro', titulo: 'Título igual' }]), []);
});

test('teste do YouTube: Gemini fora do ar tenta os mesmos vídeos depois', async () => {
  const a = await rodar({ perguntar: async () => { throw new Error('HTTP 503'); } });
  assert.strictEqual(a.erroIA, 'HTTP 503');
  assert.deepStrictEqual(a.resultados.vistos, {});
  assert.strictEqual((await rodar({ anterior: a.resultados, agora: depois(6) })).resultados.temas.length, 1);
});

test('teste do YouTube: uma busca falha e o resto segue; todas falham = erro claro', async () => {
  const um = await rodar({ buscar: youtube({ falha: q => q === 'futebol' && nega(500, 'backendError') }).buscar,
    perguntar: async () => '{"itens":[]}' });
  assert.deepStrictEqual(um.resultados.leituras[0].canais.varzeiro.falhas, ['HTTP 500 (backendError)']);
  await assert.rejects(rodar({ buscar: youtube({ falha: () => nega(400, 'badRequest', 'API key not valid.') }).buscar }), /YOUTUBE_API_KEY não é válida/);
  await assert.rejects(rodar({ buscar: youtube({ falha: () => nega(403, 'accessNotConfigured') }).buscar }), /YouTube Data API v3/);
});

test('teste do YouTube: respeita o teto diário e para depois de 7 dias', async () => {
  const cheio = { vistos: {}, temas: [], leituras: [{ versao: Y.VERSAO, quando: AGORA, buscas: Y.TETO_BUSCAS, erro_ia: '', canais: {} }] };
  await assert.rejects(rodar({ anterior: cheio, agora: depois(5) }), /limite/);
  await rodar({ anterior: cheio, agora: depois(25) });
  assert.strictEqual(Y.terminou(cheio, CFG, depois(24 * 6)), false);
  assert.strictEqual(Y.terminou(cheio, CFG, depois(24 * 7)), true);
});

test('teste do YouTube: placar diz se a leitura chegou antes de o robô escolher', async () => {
  const { resultados: r } = await rodar();
  // dia seguinte: leitura às 3h07 de Brasília; Sabia escolhe 6h07 (3 h depois) e VARzeiro 10h37 (7,5 h depois)
  r.leituras.push({ ...r.leituras[0], quando: depois(24) });
  assert.deepStrictEqual(Y.aTempo(r, ['06:07', '10:37'], depois(36)), { vezes: 2, ok: 2 });
  assert.deepStrictEqual(Y.aTempo(r, ['15:00'], depois(36)), { vezes: 1, ok: 0 }, '12 h antes é velho');
  assert.match(Y.resumo(r, CFG, perfis, depois(36)), /\| Sabia Não\? \| 4 \| 2 \| 2 \| 2 \| 100% \| 1 de 1 \|/);
});

test('teste do YouTube: vídeos do mesmo assunto viram um tema só, sem misturar canais', () => {
  const lista = [{ canal: 'varzeiro', titulo: 'a' }, { canal: 'varzeiro', titulo: 'b' }, { canal: 'giro-60', titulo: 'c' }];
  const temas = Y.lerResposta(JSON.stringify({ itens: [{ ids: [1, 2, 2, 3], nota: 8, tema: 'Um assunto' }, { ids: [2], nota: 9, tema: 'De novo' },
    { ids: [3], nota: 7, tema: 'Outro canal' }, { nota: 9, tema: 'sem ids' }] }), lista);
  assert.deepStrictEqual(temas.map(t => [t.canal, t.tema, t.videos]), [['varzeiro', 'Um assunto', 2], ['giro-60', 'Outro canal', 1]]);
  assert.match(Y.montarPedido(perfis, lista, [{ canal: 'varzeiro', tema: 'Tema antigo' }]), /JÁ ANOTADOS:\n- Tema antigo\nVÍDEOS:\n\[1\] a/);
});

test('teste do YouTube: corte próprio do canal; leitura de versão antiga conta na cota, mas não no placar', async () => {
  const cfg = structuredClone(CFG);
  cfg.canais['sabia-nao'].minimo_visualizacoes = 5;
  const velha = { quando: AGORA, buscas: 2, erro_ia: '', canais: { 'sabia-nao': { achados: 9, novos: 9, serviram: 9, falhas: [] }, varzeiro: { achados: 0, novos: 0, serviram: 0, falhas: [] } } };
  const anterior = { inicio: AGORA, vistos: {}, leituras: [velha], temas: [{ quando: AGORA, canal: 'sabia-nao', tema: 'Tema antigo', nota: 9 }] };
  const { resultados: r } = await rodar({ cfg, anterior, agora: depois(1) });
  assert.strictEqual(r.leituras[1].canais['sabia-nao'].novos, 2, 'o pouco visto entra com o corte menor');
  assert.strictEqual(Y.inicioDoTeste(r), depois(1));
  const placar = Y.resumo(r, cfg, perfis, depois(2));
  assert.ok(placar.includes('Leituras: 1.') && !placar.includes('Tema antigo'));
  await assert.rejects(rodar({ anterior: { ...anterior, leituras: [{ ...velha, buscas: 90 }] }, agora: depois(1) }), /limite/);
});
