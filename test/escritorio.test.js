// Testes do escritório do Jararaca (src/escritorio.js). Sem chaves e sem internet.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../src/escritorio');

const AGORA = '2026-12-24T18:00:00Z'; // 15h de Brasília
const hist = (...l) => l.map(([ts, acao]) => ({ ts, acao }));
const PAUTAS = [
  { id: 'J261224-1', status: 'pendente', criado: '2026-12-24T17:12:00Z', formato: 'reel_narrado', pauta: { titulo_curto: 'P&atilde;o caro' }, historico: hist(['2026-12-24T17:12:00Z', 'criado']) },
  { id: 'J261223-1', status: 'aprovado', criado: '2026-12-23T17:12:00Z', formato: 'reel_narrado', agendado: '2026-12-24T22:00:00Z', pauta: { titulo_curto: 'Imposto do sal' },
    historico: hist(['2026-12-23T17:12:00Z', 'criado'], ['2026-12-23T18:00:00Z', 'aprovado'], ['2026-12-23T18:00:02Z', 'vídeo pedido ao render remoto (x)']) },
];
const run = (id, name, status, conclusion, created_at) => ({ id, name, status, conclusion, created_at, updated_at: created_at, html_url: 'https://github.com/x/' + id });
const passos = (feitos, atual, faltam) => [{ status: 'in_progress', steps: [
  ...feitos.map(name => ({ name, status: 'completed' })), { name: atual, status: 'in_progress' }, ...faltam.map(name => ({ name, status: 'queued' }))] }];

test('escritório: nada rodando, todos livres, com o próximo horário e o que já entregaram', () => {
  const r = E.montarEscritorio({ pautas: PAUTAS, agora: AGORA });
  assert.deepStrictEqual(Object.keys(r.agentes), E.AGENTES);
  assert.ok(Object.values(r.agentes).every(a => a.estado === 'livre'));
  assert.strictEqual(r.rodando, false);
  assert.strictEqual(r.agentes.roteiro.hist[0].texto, 'Pauta pronta: Pão caro', 'título sem &atilde;');
  assert.strictEqual(r.agentes.roteiro.seguir, 'Hoje às 20:07, especial ou reserva', 'a rodada das 14h07 já passou');
  assert.strictEqual(r.agentes.publicacao.seguir, 'Post hoje às 19:00: Imposto do sal');
  assert.deepStrictEqual(r.esperando.map(p => p.id), ['J261224-1']);
  assert.deepStrictEqual(r.quadro, { espera: 1, agendado: 1, no_ar: 0 });
  assert.strictEqual(E.montarEscritorio({ agora: '2026-12-25T02:00:00Z' }).agentes.metricas.seguir, 'Amanhã às 22:21, números das redes');
});

test('escritório: o passo que está rodando diz quem trabalha', () => {
  const montar = (r, job) => E.montarEscritorio({ pautas: PAUTAS, runs: [r], jobs: { [r.id]: job }, agora: AGORA }).agentes;
  const diario = run(1, 'Jararaca Diário', 'in_progress', null, AGORA);
  let a = montar(diario, passos(['Baixar o código', 'Preparar o Node', 'Instalar dependências'], 'Rodar o robô', ['Salvar memória e pautas']));
  assert.ok(a.pesquisa.estado === 'trabalhando' && a.roteiro.estado === 'trabalhando' && a.coordenacao.estado === 'livre');
  assert.deepStrictEqual([a.roteiro.etapa, a.roteiro.etapas, a.roteiro.progresso], [4, 5, 60]);
  a = montar(diario, passos(['Baixar o código'], 'Preparar o Node', ['Rodar o robô']));
  assert.ok(a.coordenacao.estado === 'trabalhando' && a.pesquisa.estado === 'livre', 'preparo é da Coordenação');
  a = montar(run(2, 'Pauta sob encomenda', 'in_progress', null, AGORA), passos(['Montar a pauta'], 'Mandar no Telegram', []));
  assert.strictEqual(a.publicacao.estado, 'trabalhando');
  a = montar(run(3, 'Jararaca Diário', 'queued', null, AGORA), undefined);
  assert.ok(a.coordenacao.tarefa.startsWith('Na fila do GitHub'));
  a = montar(run(4, 'Workflow que não conheço', 'in_progress', null, AGORA), passos([], 'Qualquer', []));
  assert.ok(a.coordenacao.tarefa.includes('Workflow que não conheço'), 'workflow novo não quebra a página');
});

test('escritório: o Render mostra o título da pauta que espera vídeo; falha recente aparece', () => {
  const r = E.montarEscritorio({ pautas: PAUTAS, agora: AGORA,
    runsMidia: [run(5, 'Render', 'in_progress', null, '2026-12-23T18:00:10Z')], jobs: { 5: passos(['Conferir o pedido'], 'Montar o vídeo', []) },
    runs: [run(6, 'Jararaca Métricas', 'completed', 'failure', '2026-12-24T01:21:00Z')] });
  for (const id of ['edicao', 'narracao', 'arte']) assert.strictEqual(r.agentes[id].tarefa, 'Vídeo: Imposto do sal');
  // Render à mão, sem pedido por perto: não chuta o título (o vídeo longo nunca anota "vídeo gerado")
  const manual = E.montarEscritorio({ pautas: PAUTAS, agora: AGORA, runsMidia: [run(5, 'Render', 'in_progress', null, AGORA)], jobs: { 5: passos([], 'Montar o vídeo', []) } });
  assert.strictEqual(manual.agentes.edicao.tarefa, 'Vídeo: voz, cenas e montagem');
  assert.strictEqual(r.agentes.metricas.falha.texto, 'Falhou: Jararaca Métricas');
  assert.ok(r.rodando);
});

test('escritório: lê pela API (GitHub de mentira); mídia fora do ar vira aviso; nada privado sai', async () => {
  const J = '/repos/igorsantanaadm-hub/Jararaca';
  const respostas = {
    [J + '/contents/pautas']: [{ name: 'J261224-1.json' }, { name: 'J261101-1.json' }, { name: 'J261102-1.json' }, { name: 'J261222-1-arte' }],
    [J + '/contents/pautas/J261224-1.json']: { ...PAUTAS[0], telegram: { message_ids: ['SEGREDO'] }, checagem: 'SEGREDO' },
    [J + '/contents/pautas/J261102-1.json']: { ...PAUTAS[0], id: 'J261102-1' },
    [J + '/actions/runs?per_page=40']: { workflow_runs: [run(1, 'Jararaca Cliques', 'in_progress', null, AGORA)] },
    [J + '/actions/runs/1/jobs']: { jobs: passos([], 'Ler e processar os cliques', []) },
  };
  const antes = global.fetch, pedidos = [];
  global.fetch = async (url) => {
    const c = url.replace('https://api.github.com', ''); pedidos.push(c);
    return c in respostas ? { ok: true, status: 200, json: async () => respostas[c], text: async () => JSON.stringify(respostas[c]) } : { ok: false, status: 500 };
  };
  try {
    const base = { robos: { robos: { jararaca: { posts: [{ id: 'J261102-1', estado: 'esperando' }, { id: 'J261101-1', estado: 'no_ar' }] } } } };
    const r = await E.lerEscritorio(base, 'token-falso', AGORA);
    assert.strictEqual(r.agentes.publicacao.estado, 'trabalhando');
    assert.deepStrictEqual(r.esperando.map(p => p.id).sort(), ['J261102-1', 'J261224-1'], 'pauta velha que o painel viu esperando também entra');
    assert.ok(!pedidos.some(p => p.includes('J261101-1')), 'pauta velha já publicada não é lida');
    assert.strictEqual(r.avisos.length, 1);
    assert.ok(!/SEGREDO|token-falso/.test(JSON.stringify(r)));
    await assert.rejects(() => { delete respostas[J + '/contents/pautas']; return E.lerEscritorio(null, 'x', AGORA); }, /500/, 'sem as pautas: erro, nunca dado inventado');
  } finally { global.fetch = antes; }
});

test('escritório: a página existe, tem os 8 agentes e não dispara nada no robô', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'escritorio.html'), 'utf8');
  for (const id of E.AGENTES) assert.ok(html.includes("{id:'" + id + "'"), id);
  assert.ok(html.includes('noindex'));
  assert.ok(!/dispatches|method:\s*'POST'/.test(html));
});
