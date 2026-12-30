// Testes do radar de formatos (src/radar.js). Sem internet.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const D = require('../src/datas');
const { radar } = require('../src/radar');
const { analisarPerfil } = require('../src/analise');
const { interpretarJsonl } = require('../src/metricas');
const { resumoPerfil } = require('../src/analise-ia');
const { abaQualidade } = require('../src/aba-qualidade');
const { carregarDados } = require('../src/gerar');

const HOJE = '2026-12-30';
// i = quantos dias atrás o post saiu
const post = (i, vis, extra = {}) => Object.assign({ id: 'P' + i, rede: 'youtube', titulo: 'Post ' + i, link: '', visualizacoes: vis,
  publicado: D.somarDias(HOJE, -i) + 'T15:00:00.000Z' }, extra);
const serie = (n, vis, extra) => Array.from({ length: n }, (_, k) => post(k + 7, vis(k), extra && extra(k)));

test('radar: estouro a partir de 3×, fracasso até 0,3×; post com menos de 7 dias fica de fora', () => {
  const posts = serie(12, k => (k === 0 ? 300 : k === 1 ? 30 : k === 2 ? 299 : 100)).concat(post(6, 9999));
  const [f] = radar(posts, HOJE);
  assert.strictEqual(f.posts, 12);
  assert.strictEqual(f.normal, 100);
  assert.deepStrictEqual([f.estouros, f.fracassos], [1, 1]);
  assert.deepStrictEqual(f.top.map(p => p.id), ['P7']);
  assert.strictEqual(f.ritmo, null, 'menos de 20 posts: não diz se cansou');
});

test('radar: amostra pequena, público minúsculo e post com mais de 60 dias não dizem nada', () => {
  assert.deepStrictEqual(radar(serie(9, () => 100), HOJE), []);
  assert.deepStrictEqual(radar(serie(15, () => 2), HOJE), []);
  assert.deepStrictEqual(radar(serie(9, () => 100).concat(post(60, 100)), HOJE), []);
  assert.deepStrictEqual(radar(undefined, HOJE), []);
});

test('radar: cansando, estável e crescendo pelos 10 posts mais novos', () => {
  const ritmo = (novos) => radar(serie(30, k => (k < 10 ? novos : 100)), HOJE)[0].ritmo.nome;
  assert.deepStrictEqual([ritmo(40), ritmo(100), ritmo(200)], ['cansando', 'estável', 'crescendo']);
});

test('radar: formato que rende mais e menos, com o nome que cada robô grava', () => {
  const linhas = Array.from({ length: 16 }, (_, k) => JSON.stringify({ data: HOJE + 'T10:00:00.000Z', id: 'E' + k, rede: 'youtube', horas_no_ar: 24 * (k + 8),
    edicao: k % 2 ? 'história' : 'dia', editoria: 'economia', numeros: { visualizacoes: k % 2 ? 400 : 100 } }));
  const m = interpretarJsonl(linhas.join('\n'));
  const [f] = radar(m.posts, HOJE);
  assert.deepStrictEqual([f.formato.melhor.nome, f.formato.pior.nome, f.formato.melhor.n], ['história', 'dia', 8]);
  assert.strictEqual(f.tema, null, 'um tema só: nada para comparar');
  const sabia = interpretarJsonl(JSON.stringify({ data: HOJE + 'T10:00:00.000Z', video_id: 'S1', rede: 'tiktok', idade_horas: 9, modelo: 'mito', categoria: 'animais', views: 3 }));
  assert.deepStrictEqual([sabia.posts[0].formato, sabia.posts[0].tema], ['mito', 'animais']);
});

test('radar aparece na aba Qualidade (sem deixar passar HTML) e no resumo do Gemini, para qualquer canal', () => {
  const dados = Object.assign(carregarDados(path.join(__dirname, 'fixos', 'dados')), { analiseIA: null });
  const posts = serie(24, k => (k === 0 ? 900 : k % 2 ? 200 : 100), k => ({ formato: k % 2 ? '<b>história' : 'dia' }));
  const ids = ['sabia-nao', 'giro-60', 'varzeiro', 'e-voce', 'jararaca', 'fafito'];
  const html = abaQualidade(dados, { perfis: Object.fromEntries(ids.map(p => [p, { posts }])) }, HOJE, 'e-voce');
  assert.strictEqual(html.split('🎯 Radar de formatos').length - 1, 6);
  assert.ok(html.includes('&lt;b&gt;história') && !html.includes('<b>história'));
  const texto = resumoPerfil('e-voce', {}, analisarPerfil({ posts }, HOJE));
  assert.ok(texto.includes('Radar de 60 dias, YouTube (24 posts): 1 estouro (3×'));
});
