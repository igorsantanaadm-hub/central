// Testes do radar de formatos (src/radar.js). Sem internet.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const D = require('../src/datas');
const { radar } = require('../src/radar');
const { melhorEPior, firme } = require('../src/prova');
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
  assert.strictEqual(f.ritmo, null, 'menos de 20 posts: não fala de ritmo');
});

test('radar: amostra pequena, público minúsculo e post com mais de 60 dias não dizem nada', () => {
  assert.deepStrictEqual(radar(serie(9, () => 100), HOJE), []);
  assert.deepStrictEqual(radar(serie(15, () => 2), HOJE), []);
  assert.deepStrictEqual(radar(serie(9, () => 100).concat(post(60, 100)), HOJE), []);
  assert.deepStrictEqual(radar(undefined, HOJE), []);
});

test('radar: cansando, crescendo ou sem prova pelos 10 posts mais novos', () => {
  const ritmo = (novos) => radar(serie(30, k => (k < 10 ? novos : 100)), HOJE)[0].ritmo.nome;
  assert.deepStrictEqual([ritmo(40), ritmo(100), ritmo(200)], ['cansando', 'ainda não dá para dizer', 'crescendo']);
});

test('ritmo: o caso real do Instagram do Jararaca (30/12/2026) não é "crescendo"', () => {
  const vis = [52, 119, 87, 30, 54, 52, 17, 9, 452, 28, 38, 32, 75, 29, 10, 52, 19, 16, 32, 28];
  const [f] = radar(serie(20, k => vis[k]), HOJE);
  assert.deepStrictEqual(f.ritmo, { novos: 52, antes: 30.5, nome: 'ainda não dá para dizer' });
});

test('prova: firme só com 8 posts de cada lado e diferença clara; avisa quando horário e formato mudam juntos', () => {
  const grupo = (n, formato, razao, hora) => Array.from({ length: n }, (_, k) => ({ formato, razao: razao + k / 100, hora }));
  const c = (a, b) => melhorEPior(a.concat(b), p => p.formato, 4, p => p.hora);
  const forte = c(grupo(9, 'história', 4, '12h'), grupo(13, 'dia', 0.3, '19h'));
  assert.deepStrictEqual([forte.firme, forte.junto], [true, true]);
  const pouco = c(grupo(4, 'mito', 15, '10h'), grupo(5, 'porque', 0.3, '10h'));
  assert.deepStrictEqual([pouco.firme, pouco.junto], [false, false]);
  // um vídeo que estourou sozinho não vira prova
  assert.strictEqual(firme([1, 2, 3, 4, 5, 6, 7, 5000], [1, 2, 3, 4, 5, 6, 7, 8]), false);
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

test('radar: avisa que o horário muda junto com o formato, mesmo com a hora aproximada (18h ou 19h)', () => {
  const posts = Array.from({ length: 24 }, (_, k) => post(k + 7, k % 2 ? 400 + k : 50 + k, { formato: k % 2 ? 'história' : 'dia',
    publicado: D.somarDias(HOJE, -(k + 7)) + 'T' + (k % 2 ? '15' : k % 4 ? '21' : '22') + ':30:00.000Z' }));
  const f = radar(posts, HOJE)[0].formato;
  assert.deepStrictEqual([f.melhor.nome, f.firme, f.junto], ['história', true, true]);
});

test('radar aparece na aba Qualidade (sem deixar passar HTML) e no resumo do Gemini, para qualquer canal', () => {
  const dados = Object.assign(carregarDados(path.join(__dirname, 'fixos', 'dados')), { analiseIA: null });
  const posts = serie(24, k => (k === 0 ? 900 : k % 2 ? 200 : 100), k => ({ formato: k % 2 ? '<b>história' : 'dia' }));
  const ids = ['sabia-nao', 'giro-60', 'varzeiro', 'e-voce', 'jararaca', 'fafito'];
  const html = abaQualidade(dados, { perfis: Object.fromEntries(ids.map(p => [p, { posts }])) }, HOJE, 'e-voce');
  assert.strictEqual(html.split('🎯 Radar de formatos').length - 1, 6);
  assert.ok(html.includes('&lt;b&gt;história') && !html.includes('<b>história'));
  const texto = resumoPerfil('e-voce', {}, analisarPerfil({ posts }, HOJE));
  assert.ok(texto.includes('Radar de 60 dias, YouTube: 1 de 24 posts passaram de '));
});
