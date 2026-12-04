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
