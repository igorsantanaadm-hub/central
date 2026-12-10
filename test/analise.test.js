// Testes da análise da semana (aba Qualidade). Sem internet: o Gemini é de mentira.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { analisarPerfil, mediana } = require('../src/analise');
const IA = require('../src/analise-ia');
const { abaQualidade } = require('../src/aba-qualidade');
const { carregarDados } = require('../src/gerar');

const FIXOS = path.join(__dirname, 'fixos', 'dados');
// post de mentira: saiu em "dia" às "hora" de Brasília (UTC−3)
const post = (id, rede, dia, vis, hora = 12, extra = {}) => Object.assign({
  id, rede, titulo: 'Post ' + id, link: '', visualizacoes: vis,
  publicado: dia + 'T' + String(hora + 3).padStart(2, '0') + ':00:00.000Z',
  curtidas: null, comentarios: null, compartilhamentos: null, salvamentos: null,
}, extra);

// Giro de mentira: normal do YouTube = 100; 18h rende mais que 7h
function giroDeMentira() {
  return { posts: [
    post('A', 'youtube', '2026-11-20', 100, 7), post('B', 'youtube', '2026-11-22', 90, 7), post('C', 'youtube', '2026-11-25', 160, 18),
    post('D', 'youtube', '2026-11-28', 100, 18), post('E', 'youtube', '2026-12-04', 300, 18, { curtidas: 30, comentarios: 6 }),
    post('F', 'youtube', '2026-12-05', 40, 7), post('G', 'youtube', '2026-12-09', 5, 7), // G: 1 dia no ar, não é julgado
  ] };
}

test('análise: foi bem, foi mal, post novo não é julgado, horário melhor e pior', () => {
  const a = analisarPerfil(giroDeMentira(), '2026-12-10');
  assert.ok(a.temDados);
  assert.deepStrictEqual(a.foiBem.map(p => [p.id, p.razao]), [['E', 3]]);
  assert.deepStrictEqual(a.foiMal.map(p => p.id), ['F'], 'G tem 1 dia: fica de fora');
  assert.strictEqual(a.horarios.melhor.nome, '18h');
  assert.strictEqual(a.horarios.pior.nome, '07h');
  assert.strictEqual(a.engajamento[0].id, 'E');
  assert.strictEqual(a.tendencia.direcao, null, 'sem 4 semanas de números, sem tendência');
  assert.strictEqual(mediana([3, 1, 2]), 2);
});

test('análise: tendência só com 4 semanas de números', () => {
  const posts = [];
  for (let s = 0; s < 4; s++) posts.push(post('S' + s, 'instagram', ['2026-12-08', '2026-12-01', '2026-11-24', '2026-11-17'][s], [300, 300, 100, 100][s]));
  const a = analisarPerfil({ posts }, '2026-12-10');
  assert.strictEqual(a.tendencia.direcao, 'subindo');
  assert.strictEqual(a.tendencia.variacao, 2);
});

test('pedido ao Gemini: só perfis com números, com nicho, títulos e "N×"', () => {
  const dados = carregarDados(FIXOS);
  const analises = { 'giro-60': analisarPerfil(giroDeMentira(), '2026-12-10'), varzeiro: analisarPerfil({ posts: [] }, '2026-12-10') };
  const { pedido, perfis } = IA.montarPedido(dados, analises, '2026-12-10');
  assert.deepStrictEqual(perfis, ['giro-60']);
  assert.ok(pedido.includes('Nicho:'));
  assert.ok(pedido.includes('"Post E" (YouTube, 3× o normal)'));
  assert.ok(!pedido.includes('VARzeiro'));
  assert.deepStrictEqual(IA.esquema(perfis).properties.perfis.items.properties.perfil.enum, ['giro-60']);
});

test('resposta do Gemini: perfil desconhecido sai, no máximo 3 sugestões, texto curto', () => {
  const longo = 'x'.repeat(500);
  const r = IA.interpretarResposta(JSON.stringify({ perfis: [
    { perfil: 'giro-60', sugestoes: [{ sugestao: 'a', porque: 'b' }, { sugestao: 'c', porque: longo }, { sugestao: 'd', porque: '' }, { sugestao: 'e', porque: '' }] },
    { perfil: 'inventado', sugestoes: [{ sugestao: 'z', porque: 'z' }] },
  ] }), ['giro-60']);
  assert.deepStrictEqual(Object.keys(r), ['giro-60']);
  assert.strictEqual(r['giro-60'].sugestoes.length, 3);
  assert.strictEqual(r['giro-60'].sugestoes[1].porque.length, 280);
  assert.throws(() => IA.interpretarResposta('não é json', ['giro-60']), /JSON/);
  assert.throws(() => IA.interpretarResposta('{"perfis":[]}', ['giro-60']), /nenhuma sugestão/);
});

// Gemini de mentira: devolve as respostas da lista, uma por pedido
function geminiFalso(respostas) {
  const pedidos = [];
  const buscar = async (url, opcoes) => {
    pedidos.push({ url, opcoes });
    const r = respostas.shift();
    return { ok: r.status === 200, status: r.status, json: async () => r.corpo, text: async () => JSON.stringify(r.corpo || '') };
  };
  return { buscar, pedidos, dormir: async () => {} };
}
const respostaOk = (texto) => ({ status: 200, corpo: { candidates: [{ content: { parts: [{ text: texto }] } }] } });

test('Gemini: chave vai no cabeçalho (nunca no endereço); sobrecarregado tenta de novo e depois o reserva', async () => {
  const g = geminiFalso([{ status: 503 }, { status: 503 }, { status: 503 }, respostaOk('{"perfis":[]}')]);
  const r = await IA.perguntarGemini({ chave: 'CHAVE-FALSA', modelos: ['gemini-a', 'gemini-b'], sistema: 's', pedido: 'p', schema: {}, buscar: g.buscar, dormir: g.dormir });
  assert.strictEqual(r.modelo, 'gemini-b');
  assert.strictEqual(g.pedidos.length, 4);
  for (const p of g.pedidos) {
    assert.ok(!p.url.includes('CHAVE-FALSA'), 'a chave não pode ir no endereço');
    assert.strictEqual(p.opcoes.headers['x-goog-api-key'], 'CHAVE-FALSA');
  }
});

test('Gemini: sem chave ou chave errada dá erro claro', async () => {
  await assert.rejects(IA.perguntarGemini({ chave: '', modelos: ['gemini-a'], sistema: '', pedido: '', schema: {} }), /GEMINI_API_KEY/);
  const g = geminiFalso([{ status: 400, corpo: { error: { message: 'API key not valid' } } }]);
  await assert.rejects(IA.perguntarGemini({ chave: 'x', modelos: ['gemini-a'], sistema: '', pedido: '', schema: {}, buscar: g.buscar, dormir: g.dormir }), /GEMINI_API_KEY/);
  const g2 = geminiFalso([{ status: 404 }]);
  await assert.rejects(IA.perguntarGemini({ chave: 'x', modelos: ['gemini-velho'], sistema: '', pedido: '', schema: {}, buscar: g2.buscar, dormir: g2.dormir }), /não existe mais/);
});

test('última análise: pega o arquivo mais novo e pula arquivo quebrado', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'central-analises-'));
  fs.writeFileSync(path.join(pasta, '2026-11-28.json'), JSON.stringify({ data: '2026-11-28' }));
  fs.writeFileSync(path.join(pasta, '2026-12-05.json'), '{ quebrado');
  fs.writeFileSync(path.join(pasta, 'LEIA-ME.md'), 'x');
  assert.strictEqual(IA.lerUltimaAnalise(pasta).data, '2026-11-28');
  assert.strictEqual(IA.lerUltimaAnalise(path.join(pasta, 'nao-existe')), null);
});

test('aba Qualidade: sugestões do Gemini aparecem como texto (nunca como código) e análise sem IA', () => {
  const dados = carregarDados(FIXOS);
  dados.analiseIA = { data: '2026-12-05', perfis: { 'giro-60': { sugestoes: [{ sugestao: 'Teste <script>alert(1)</script>', porque: 'porque sim' }] } } };
  const html = abaQualidade(dados, { lido_em: '2026-12-10T12:00:00Z', perfis: { 'giro-60': giroDeMentira() } }, '2026-12-10', 'giro-60');
  assert.ok(html.includes('Análise da semana'));
  assert.ok(html.includes('Sugestões para a semana'));
  assert.ok(html.includes('&lt;script&gt;'), 'texto do Gemini passa por esc()');
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('Foi bem'));
  assert.ok(html.includes('<b>18h</b>'));
  // sem sugestões e sem métricas: avisos, sem quebrar
  dados.analiseIA = null;
  assert.ok(abaQualidade(dados, { perfis: { 'giro-60': giroDeMentira() } }, '2026-12-10', 'giro-60').includes('Ainda não há sugestões'));
  assert.ok(abaQualidade(dados, null, '2026-12-10', 'giro-60').includes('ainda não foram lidos'));
});
