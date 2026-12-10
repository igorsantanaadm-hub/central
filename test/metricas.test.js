// Testes da aba Métricas (sem internet: os arquivos dos robôs são de mentira, no formato real)
const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/metricas');
const { abaMetricas, soma, engajamento } = require('../src/aba-metricas');
const { carregarDados } = require('../src/gerar');
const path = require('node:path');

const linha = (o) => JSON.stringify(o);

test('jsonl: junta as leituras do mesmo post e leitura vazia não apaga número', () => {
  const texto = [
    // formato novo (Giro, VARzeiro, E Você?): números em "numeros"
    linha({ data: '2026-12-02T01:00:00Z', id: 'G1', rede: 'tiktok', titulo: 'Giro 1', horas_no_ar: 10, numeros: { visualizacoes: 100, curtidas: 5, comentarios: 1, compartilhamentos: 0, alcance: 90 } }),
    linha({ data: '2026-12-03T01:00:00Z', id: 'G1', rede: 'tiktok', titulo: 'Giro 1', horas_no_ar: 34, numeros: { visualizacoes: 250, curtidas: 9 } }),
    linha({ data: '2026-12-04T01:00:00Z', id: 'G1', rede: 'tiktok', titulo: 'Giro 1', horas_no_ar: 58, numeros: {} }),
    // ainda não saiu: não vira post, mas conta como coleta
    linha({ data: '2026-12-04T02:00:00Z', id: 'G2', rede: 'youtube', erro: 'post ainda não saiu no Buffer (status scheduled)' }),
    'linha quebrada {',
  ].join('\n');
  const r = M.interpretarJsonl(texto);
  assert.strictEqual(r.posts.length, 1);
  const p = r.posts[0];
  assert.strictEqual(p.visualizacoes, 250, 'fica o número mais novo');
  assert.strictEqual(p.curtidas, 9);
  assert.strictEqual(p.comentarios, 1, 'leitura sem o número não apaga o anterior');
  assert.strictEqual(p.salvamentos, null, 'número que a rede não dá = null');
  assert.strictEqual(p.publicado, '2026-12-01T15:00:00.000Z', 'saiu = data da 1ª leitura − horas no ar');
  assert.strictEqual(r.ultima_coleta, '2026-12-04T02:00:00Z');
});

test('jsonl: formato antigo do Sabia (campos soltos, video_id, idade_horas)', () => {
  const texto = [
    linha({ data: '2026-12-04T02:51:54Z', video_id: 'S1', rede: 'instagram', idade_horas: 5, titulo: 'Vela', like_count: 0, comments_count: 0, views: 41, reach: 32, likes: 2, comments: 1, shares: 3, saved: 4 }),
    linha({ data: '2026-12-04T02:51:56Z', video_id: 'S1', rede: 'facebook', idade_horas: 5, titulo: 'Vela', fb_reels_total_plays: 7, post_video_social_actions: {} }),
  ].join('\n');
  const r = M.interpretarJsonl(texto);
  const ig = r.posts.find(p => p.rede === 'instagram'), fb = r.posts.find(p => p.rede === 'facebook');
  assert.deepStrictEqual([ig.visualizacoes, ig.alcance, ig.curtidas, ig.comentarios, ig.compartilhamentos, ig.salvamentos], [41, 32, 2, 1, 3, 4]);
  assert.strictEqual(fb.visualizacoes, 7);
  assert.strictEqual(fb.curtidas, null);
});

test('Jararaca: posts do ultimo.json, pula post apagado, lê a data da Meta e os seguidores', () => {
  const r = M.interpretarJararaca({
    coletado: '2026-12-04T14:10:25Z', conta: { usuario: 'jararacacorp', seguidores: 852 },
    posts: [
      { id: 'J1', titulo: 'Apagado', publicado: '2026-11-15T15:51:41+0000', erro: 'post não encontrado no Instagram (apagado?)' },
      { id: 'J2', titulo: 'C&acirc;mara e Enel', publicado: '2026-12-02T13:59:47+0000', permalink: 'https://www.instagram.com/p/x/', alcance: 17, visualizacoes: 40, curtidas: 3, comentarios: 0, compartilhamentos: 1, salvamentos: 2 },
    ],
  });
  assert.strictEqual(r.posts.length, 1);
  assert.strictEqual(r.posts[0].publicado, '2026-12-02T13:59:47.000Z');
  assert.strictEqual(r.posts[0].link, 'https://www.instagram.com/p/x/');
  assert.strictEqual(r.posts[0].salvamentos, 2);
  assert.strictEqual(r.posts[0].titulo, 'Câmara e Enel', 'título sem código HTML');
  assert.strictEqual(r.seguidores, 852);
});

test('soma e engajamento: null quando ninguém tem o número', () => {
  const posts = [{ visualizacoes: 100, curtidas: 4, comentarios: 1, compartilhamentos: null, salvamentos: null }, { visualizacoes: 100, curtidas: 5, comentarios: null }];
  assert.strictEqual(soma(posts, 'visualizacoes'), 200);
  assert.strictEqual(soma(posts, 'salvamentos'), null);
  assert.strictEqual(engajamento(posts), 0.05);
  assert.strictEqual(engajamento([{ visualizacoes: 0 }]), null, 'sem visualização não divide por zero');
});

test('aba Métricas: sem leitura mostra aviso; com dados mostra comparação, semanas, melhores, seguidores e coleta', () => {
  const dados = carregarDados(path.join(__dirname, 'fixos', 'dados'));
  assert.ok(abaMetricas(dados, null, '2026-12-04').includes('ainda não foram lidas'));

  const post = (id, rede, dia, vis, extra = {}) => ({ id, rede, titulo: 'Post ' + id, publicado: dia + 'T15:00:00.000Z', link: '', visualizacoes: vis, alcance: null, curtidas: 1, comentarios: 0, compartilhamentos: 0, salvamentos: null, ...extra });
  const metricas = {
    lido_em: '2026-12-04T15:00:00Z',
    perfis: {
      'giro-60': { ok: true, coleta: true, redes: ['tiktok', 'youtube'], ultima_coleta: '2026-12-04T01:00:00Z', seguidores: [],
        posts: [post('G1', 'tiktok', '2026-12-03', 500), post('G2', 'youtube', '2026-12-02', 50), post('G0', 'tiktok', '2026-11-25', 100)] },
      jararaca: { ok: true, coleta: true, redes: ['instagram'], ultima_coleta: '2026-12-04T14:00:00Z',
        seguidores: [{ dia: '2026-11-25', rede: 'instagram', n: 800 }, { dia: '2026-12-04', rede: 'instagram', n: 852 }],
        posts: [post('J2', 'instagram', '2026-12-02', 40, { link: 'https://www.instagram.com/p/x/', salvamentos: 2 })] },
      varzeiro: { ok: true, coleta: true, redes: [], ultima_coleta: null, posts: [], seguidores: [] },
      'e-voce': { ok: false, coleta: true, erro: 'dados/metricas.jsonl: o GitHub respondeu 403', redes: [], posts: [], seguidores: [] },
      fafito: { ok: true, coleta: false, redes: [], posts: [], seguidores: [] },
    },
  };
  const html = abaMetricas(dados, metricas, '2026-12-04');
  assert.ok(html.includes('Comparação: últimos 7 dias'));
  assert.ok(html.includes('<b>550</b>'), 'Giro: 500 + 50 visualizações nos últimos 7 dias');
  assert.ok(html.includes('Visualizações por semana'));
  assert.ok(html.includes('Melhores da semana') && html.includes('href="https://www.instagram.com/p/x/"'));
  assert.ok(html.includes('<b>852</b>') && html.includes('+52'), 'seguidores do Jararaca e a mudança');
  assert.ok(html.includes('o robô ainda não coleta métricas'), 'Fafito');
  assert.ok(html.includes('coleta ligada, mas ainda sem números'), 'VARzeiro');
  assert.ok(html.includes('respondeu 403'), 'erro de leitura aparece');
  assert.ok(!html.includes('Post G0'), 'post de 9 dias atrás não entra nos melhores da semana');
});

test('seguidores.jsonl: um ponto por rede e por dia, data de Brasília, linha ruim pula', () => {
  const texto = [
    linha({ data: '2026-12-04T01:17:00Z', dia: '2026-12-03', rede: 'instagram', n: 100 }),
    linha({ data: '2026-12-04T01:30:00Z', dia: '2026-12-03', rede: 'instagram', n: 101 }),   // 2ª leitura do mesmo dia: vale a última
    linha({ data: '2026-12-05T01:17:00Z', rede: 'youtube', n: 7 }),                         // sem "dia": 22h17 de Brasília do dia 04
    linha({ data: '2026-12-05T01:17:00Z', dia: '2026-12-04', rede: 'facebook', n: 'muitos' }),
    linha({ dia: '2026-12-04', rede: 'tiktok', n: -1 }),
    'quebrada {',
  ].join('\n');
  assert.deepStrictEqual(M.interpretarSeguidores(texto), [
    { dia: '2026-12-03', rede: 'instagram', n: 101 },
    { dia: '2026-12-04', rede: 'youtube', n: 7 },
  ]);
  assert.deepStrictEqual(M.interpretarSeguidores(null), [], 'arquivo que ainda não existe');
  // histórico antigo do Jararaca (metricas/AAAA-MM-DD.json) + arquivo novo: o mesmo dia não repete
  assert.deepStrictEqual(M.juntarSeguidores([{ dia: '2026-12-04', rede: 'instagram', n: 850 }, { dia: '2026-11-25', rede: 'instagram', n: 800 }],
    [{ dia: '2026-12-04', rede: 'instagram', n: 852 }, { dia: '2026-12-04', rede: 'facebook', n: 60 }]),
  [{ dia: '2026-11-25', rede: 'instagram', n: 800 }, { dia: '2026-12-04', rede: 'facebook', n: 60 }, { dia: '2026-12-04', rede: 'instagram', n: 852 }]);
});

test('leitura de um perfil: junta seguidores.jsonl e, no Jararaca, o Facebook/TikTok/YouTube do metricas.jsonl (só leitura, sem internet)', async () => {
  const L = require('../src/leitura');
  const original = L.lerArquivo;
  const arquivos = {
    'igorsantanaadm-hub/giro60/dados/metricas.jsonl': linha({ data: '2026-12-04T01:00:00Z', id: 'G1', rede: 'youtube', horas_no_ar: 10, numeros: { visualizacoes: 142 } }),
    'igorsantanaadm-hub/giro60/dados/seguidores.jsonl': linha({ data: '2026-12-05T01:17:00Z', dia: '2026-12-04', rede: 'instagram', n: 321 }),
    'igorsantanaadm-hub/Jararaca/metricas/ultimo.json': JSON.stringify({ coletado: '2026-12-01T09:14:00Z', conta: { seguidores: 852 },
      posts: [{ id: 'J1', titulo: 'T', publicado: '2026-11-30T15:00:00+0000', curtidas: 3 }] }),
    'igorsantanaadm-hub/Jararaca/metricas': JSON.stringify([{ name: '2026-12-01.json' }]),
    'igorsantanaadm-hub/Jararaca/metricas/2026-12-01.json': JSON.stringify({ conta: { seguidores: 850 } }),
    'igorsantanaadm-hub/Jararaca/dados/metricas.jsonl': linha({ data: '2026-12-05T01:21:00Z', id: 'J1', rede: 'facebook', horas_no_ar: 100, numeros: { curtidas: 9 } }),
    'igorsantanaadm-hub/Jararaca/dados/seguidores.jsonl': [
      linha({ data: '2026-12-05T01:21:00Z', dia: '2026-12-04', rede: 'instagram', n: 860 }),
      linha({ data: '2026-12-05T01:21:00Z', dia: '2026-12-04', rede: 'facebook', n: 60 })].join('\n'),
  };
  const pedidos = [];
  L.lerArquivo = async (repo, caminho) => { pedidos.push(caminho); const k = repo + '/' + caminho; return k in arquivos ? arquivos[k] : null; };
  try {
    const giro = await M.lerMetricasPerfil('giro-60', 'token-falso');
    assert.ok(giro.ok, giro.erro);
    assert.deepStrictEqual(giro.seguidores, [{ dia: '2026-12-04', rede: 'instagram', n: 321 }]);
    const jar = await M.lerMetricasPerfil('jararaca', 'token-falso');
    assert.ok(jar.ok, jar.erro);
    assert.deepStrictEqual(jar.redes, ['facebook', 'instagram']);
    assert.strictEqual(jar.ultima_coleta, '2026-12-05T01:21:00Z', 'a coleta mais nova entre as duas');
    assert.deepStrictEqual(jar.seguidores.map(p => p.dia + ' ' + p.rede + ' ' + p.n), ['2026-12-01 instagram 850', '2026-12-04 facebook 60', '2026-12-04 instagram 860']);
    const va = await M.lerMetricasPerfil('varzeiro', 'token-falso');
    assert.ok(va.ok && va.seguidores.length === 0 && va.posts.length === 0, 'robô que ainda não gravou nada não dá erro');
    assert.ok(pedidos.every(c => !/^\.|\/\./.test(c)), 'só lê caminhos normais');
  } finally { L.lerArquivo = original; }
});

test('rede "twitter" (nome do Buffer) vira "x"', () => {
  const texto = JSON.stringify({ data: '2026-12-07T01:00:00Z', id: 'J1', rede: 'twitter', titulo: 'T', horas_no_ar: 2, numeros: { visualizacoes: 5 } });
  const r = M.interpretarJsonl(texto);
  assert.equal(r.posts.length, 1);
  assert.equal(r.posts[0].rede, 'x');
  assert.equal(r.posts[0].visualizacoes, 5);
});

test('aba Métricas por rede: botões só das redes com números, uma vista por rede e tabela perfil × rede', () => {
  const dados = carregarDados(path.join(__dirname, 'fixos', 'dados'));
  const post = (id, rede, dia, vis) => ({ id, rede, titulo: 'Post ' + id, publicado: dia + 'T15:00:00.000Z', link: '', visualizacoes: vis, alcance: null, curtidas: 1, comentarios: 0, compartilhamentos: 0, salvamentos: null });
  const metricas = {
    lido_em: '2026-12-04T15:00:00Z',
    perfis: {
      'giro-60': { ok: true, coleta: true, redes: ['tiktok', 'youtube'], ultima_coleta: '2026-12-04T01:00:00Z', seguidores: [{ dia: '2026-12-04', rede: 'youtube', n: 16 }],
        posts: [post('G1', 'tiktok', '2026-12-03', 500), post('G2', 'youtube', '2026-12-02', 50), post('G0', 'tiktok', '2026-11-25', 100)] },
      jararaca: { ok: true, coleta: true, redes: ['instagram'], ultima_coleta: '2026-12-04T14:00:00Z', seguidores: [],
        posts: [post('J2', 'instagram', '2026-12-02', 40)] },
    },
  };
  const html = abaMetricas(dados, metricas, '2026-12-04');
  // botões: Todas + YouTube, Instagram e TikTok (nada de Facebook nem X, que não têm números)
  assert.ok(html.includes('data-mrede="todas"') && html.includes('data-mrede="youtube"') && html.includes('data-mrede="instagram"') && html.includes('data-mrede="tiktok"'));
  assert.ok(!html.includes('data-mrede="facebook"') && !html.includes('data-mrede="x"'));
  assert.ok(!/<button[^>]*data-rede=/.test(html), 'não usa data-rede (é da aba Seguir)');
  // tabela perfil × rede: TikTok do Giro = 500 com ▲ +400% contra os 100 da semana anterior
  assert.ok(html.includes('Perfil × rede: últimos 7 dias'));
  assert.ok(html.includes('<b>500</b><div class="variacao cor-verde">▲ +400%</div>'));
  // vista só do TikTok: tem o post do Giro, não tem o do Jararaca, e fica escondida até clicar
  const vistaTikTok = html.split('<div class="vista-rede" data-mrede="tiktok" hidden>')[1].split('<div class="vista-rede"')[0];
  assert.ok(vistaTikTok.includes('Post G1') && !vistaTikTok.includes('Post J2'));
  assert.ok(!vistaTikTok.includes('Separado por rede'));
  // soRede tira os outros números
  const so = require('../src/aba-metricas').soRede(metricas.perfis, 'youtube');
  assert.deepStrictEqual(so['giro-60'].posts.map(p => p.id), ['G2']);
  assert.deepStrictEqual(so['giro-60'].seguidores, [{ dia: '2026-12-04', rede: 'youtube', n: 16 }]);
  assert.deepStrictEqual(so.jararaca.posts, []);
});

// ------------------------------------------------------------------ ideias cruzadas (10/12/2026)
const { ideiasCruzadas, mediana } = require('../src/ideias');

// post de mentira: saiu em "dia" ao meio-dia de Brasília
const post = (id, rede, dia, vis) => ({ id, rede, titulo: 'Post ' + id, publicado: dia + 'T15:00:00.000Z', link: '', visualizacoes: vis });

test('ideias cruzadas: post com 2× o normal vira ideia para os parecidos', () => {
  const perfis = {
    'giro-60': { posts: [
      post('G1', 'youtube', '2026-12-01', 100), post('G2', 'youtube', '2026-12-03', 80), post('G3', 'youtube', '2026-12-05', 120),
      post('G4', 'youtube', '2026-12-07', 90), post('G5', 'youtube', '2026-12-08', 400),   // 400 ÷ normal 100 = 4×
      post('G5', 'tiktok', '2026-12-08', 999),                                               // TikTok com poucos posts: não conta
    ] },
    fafito: { posts: [post('F1', 'tiktok', '2026-12-01', 10), post('F2', 'tiktok', '2026-12-02', 10), post('F3', 'tiktok', '2026-12-03', 10), post('F4', 'tiktok', '2026-12-04', 900)] },
  };
  const ideias = ideiasCruzadas(perfis, { 'giro-60': ['varzeiro', 'giro-60'], fafito: [] }, '2026-12-10');
  assert.strictEqual(ideias.length, 1, 'Fafito tem lista vazia: não sugere');
  const i = ideias[0];
  assert.strictEqual(i.id, 'G5');
  assert.strictEqual(i.rede, 'youtube');
  assert.strictEqual(i.normal, 100);
  assert.strictEqual(i.vezes, 4);
  assert.deepStrictEqual(i.para, ['varzeiro'], 'o próprio perfil sai da lista');
});

test('ideias cruzadas: post antigo, número pequeno e perfil sem parecidos ficam de fora', () => {
  const perfis = { 'e-voce': { posts: [
    post('E1', 'instagram', '2026-11-20', 400),  // forte, mas saiu há mais de 14 dias
    post('E2', 'instagram', '2026-12-02', 10), post('E3', 'instagram', '2026-12-03', 12), post('E4', 'instagram', '2026-12-04', 11),
    post('E5', 'instagram', '2026-12-05', 40),   // 3,6× o normal, mas menos de 50 visualizações
  ] } };
  assert.deepStrictEqual(ideiasCruzadas(perfis, { 'e-voce': ['giro-60'] }, '2026-12-10'), []);
  assert.deepStrictEqual(ideiasCruzadas(perfis, {}, '2026-12-10'), []);
  assert.strictEqual(mediana([5, 1, 3]), 3);
  assert.strictEqual(mediana([1, 2, 3, 4]), 2.5);
});

test('aba Métricas mostra o cartão de ideias cruzadas', () => {
  const dados = carregarDados(path.join(__dirname, 'fixos', 'dados'));
  dados.config.parecidos = { 'giro-60': ['varzeiro'] };
  const posts = [100, 80, 120, 90].map((v, n) => post('G' + n, 'youtube', '2026-12-0' + (n + 2), v)).concat(post('GX', 'youtube', '2026-12-08', 500));
  const html = abaMetricas(dados, { lido_em: '2026-12-10T12:00:00Z', perfis: { 'giro-60': { ok: true, coleta: true, redes: ['youtube'], posts, seguidores: [] } } }, '2026-12-10');
  assert.ok(html.includes('Ideias cruzadas'));
  assert.ok(html.includes('Post GX'));
  assert.ok(html.includes('tente o tema em: <b>VARzeiro</b>'));
});
