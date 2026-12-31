// Testes do escritório dos cinco canais (src/escritorio.js). Sem chaves e sem internet.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../src/escritorio');
const L = require('../src/leitura');

const AGORA = '2026-12-30T18:00:00Z'; // quarta, 15h de Brasília
const hist = (...l) => l.map(([ts, acao]) => ({ ts, acao }));
const run = (id, name, status, conclusion, created_at) => ({ id, name, status, conclusion, created_at, updated_at: created_at, html_url: 'https://github.com/x/' + id });
const passos = (feitos, atual, faltam = []) => [{ status: 'in_progress', steps: [
  ...feitos.map(name => ({ name, status: 'completed' })), { name: atual, status: 'in_progress' }, ...faltam.map(name => ({ name, status: 'queued' }))] }];
// pauta dos robôs "motor" (Sabia, Giro, VARzeiro, E Você?) e do Jararaca
const M = (id, status, ts, x = {}) => ({ id, status, criada_em: ts, roteiro: { titulo: 'Título ' + id + ' | Giro 60', cenas: [] }, historico: hist([ts, 'criada']), ...x });
const J = (id, status, ts, x = {}) => ({ id, status, criado: ts, formato: 'reel_narrado', pauta: { titulo_curto: 'P&atilde;o ' + id }, historico: hist([ts, 'criado']), ...x });
const motor = (perfil, pautas, videos = [], x = {}) => E.montarCanal(perfil, { pautas, posts: L.interpretarMotor(perfil, videos.map(v => JSON.stringify(v)).join('\n'), pautas, AGORA), agora: AGORA, ...x });
const jara = (pautas, x = {}) => E.montarCanal('jararaca', { pautas, posts: L.interpretarJararaca(pautas, AGORA), agora: AGORA, ...x });
const tipos = (c, agora = AGORA) => E.montarEscritorio({ canais: [c], agora }).alertas.map(a => a.tipo);

test('escritório: cada status vai para a etapa certa da linha', () => {
  const c = motor('varzeiro', [M('V261230-1', 'aguardando', '2026-12-30T14:00:00Z'), M('V261230-2', 'aprovada', '2026-12-30T14:00:00Z'), M('V261230-3', 'com_video', '2026-12-30T14:00:00Z'),
    M('V261230-4', 'video_aprovado', '2026-12-30T14:00:00Z'), M('V261230-5', 'descartada', '2026-12-30T14:00:00Z'), M('V261230-6', 'guardada', '2026-12-30T14:00:00Z')]);
  assert.deepStrictEqual(c.linha.map(v => [v.id.slice(-1), v.etapa, v.estado]).sort(), [['1', 1, 'normal'], ['2', 2, 'normal'], ['3', 3, 'normal'], ['4', 4, 'normal']]);
  assert.strictEqual(c.linha[0].titulo.includes('|'), false, 'título sem o nome do canal');
  assert.strictEqual(c.proxima, 'hoje, 16:43');
});

test('escritório: só no Jararaca a pauta pendente espera o ok do Igor, mesmo velha', () => {
  const c = jara([J('J261220-1', 'pendente', '2026-12-20T17:00:00Z')]);
  assert.deepStrictEqual([c.linha[0].estado, c.linha[0].etapa, c.linha[0].titulo], ['espera', 1, 'Pão J261220-1']);
  assert.strictEqual(E.montarEscritorio({ canais: [c], agora: AGORA }).resumo.espera, 1);
  assert.strictEqual(motor('giro-60', [M('G261230-1', 'aguardando', '2026-12-30T14:00:00Z')]).linha[0].estado, 'normal');
});

test('escritório: 24 h sem andar = parado, com o prazo vencido; depois de 7 dias some', () => {
  const c = motor('varzeiro', [M('V261229-2', 'com_video', '2026-12-29T14:00:00Z', { vence_em: '2026-12-30T05:00:00Z' }), M('V261219-3', 'com_video', '2026-12-19T14:00:00Z')],
    [{ video_id: 'V261230-1', rede: 'youtube', status: 'publicado', data: '2026-12-30T15:30:00Z', titulo: 'x' }]);
  assert.deepStrictEqual(c.linha.map(v => [v.id, v.estado]), [['V261229-2', 'parado']]);
  const r = E.montarEscritorio({ canais: [c], agora: AGORA });
  assert.deepStrictEqual(r.alertas.map(a => a.texto), ['Parado há 28 h. Vídeo pronto, falta a conferência, e o prazo já passou.']);
  assert.strictEqual(r.resumo.parados, 1);
});

test('escritório: o registro de vídeos corrige a pauta velha guardada pelo Painel', () => {
  const abertas = [E.resumir(M('G261227-1', 'com_video', '2026-12-30T10:00:00Z')), E.resumir(M('G261227-2', 'aprovada', '2026-12-30T10:00:00Z')), E.resumir(M('G261227-3', 'video_aprovado', '2026-12-30T10:00:00Z', { reserva: true, vence_em: '2027-02-01T00:00:00Z' }))];
  const c = motor('giro-60', [], [
    { video_id: 'G261227-1', rede: 'youtube', status: 'publicado', data: '2026-12-30T11:00:00Z', titulo: 'a' },
    { video_id: 'G261227-2', rede: 'tiktok', status: 'agendado', publica_em: '2026-12-30T21:30:00Z', data: AGORA, titulo: 'b' }], { abertas });
  assert.deepStrictEqual(c.linha, []);
  assert.deepStrictEqual(c.agenda.map(a => a.id), ['G261227-2'], 'agendado aparece uma vez só');
  assert.deepStrictEqual(c.ar.map(a => a.id), ['G261227-1']);
  assert.deepStrictEqual(c.reserva.map(a => a.id), ['G261227-3']);
});

test('escritório: texto que envelhece é avisado; "hoje em dia" e pauta de hoje não', () => {
  const r = (fala) => E.palavraQueEnvelhece({ conteudo: { roteiro: [{ fala }], linha_motivo: 'hoje' } });
  assert.deepStrictEqual([r('Hoje o item tem alíquota zero'), r('Hoje em dia é assim'), r('Sai nesta semana.'), r('Só fatos')], ['hoje', '', 'nesta semana', '']);
  const texto = { conteudo: { roteiro: [{ fala: 'Hoje é zero' }] } };
  const post = J('J261229-9', 'publicado', '2026-12-29T22:00:00Z');
  assert.ok(tipos(jara([post, J('J261224-54', 'pendente', '2026-12-25T01:58:00Z', texto)])).includes('texto'));
  assert.ok(!tipos(jara([post, J('J261230-1', 'pendente', '2026-12-30T17:00:00Z', texto)])).includes('texto'));
});

test('escritório: buraco de hoje e agenda de amanhã, sem alarme falso para quem faz o vídeo no dia', () => {
  assert.deepStrictEqual(tipos(motor('giro-60', [])), ['buraco'], '7h30 passou e nada saiu');
  assert.deepStrictEqual(tipos(motor('giro-60', [], [{ video_id: 'G261230-1', rede: 'youtube', status: 'publicado', data: '2026-12-30T10:31:00Z' }])), [], '18h30 ainda não chegou');
  assert.deepStrictEqual(tipos(jara([])), [], 'Jararaca só posta às 19h');
  const amanha = (c) => E.montarEscritorio({ canais: [c], agora: AGORA }).amanha[0];
  assert.strictEqual(amanha(motor('giro-60', [])).buraco, false);
  assert.strictEqual(amanha(motor('sabia-nao', [])).buraco, true);
  assert.strictEqual(amanha(jara([])).buraco, true);
  const ok = amanha(jara([J('J261230-51', 'aprovado', AGORA, { agendado: '2026-12-31T22:00:00Z' })]));
  assert.deepStrictEqual([ok.buraco, ok.marcados[0].hora], [false, '19:00']);
});

test('escritório: o que roda agora diz quem trabalha; falha recente aparece', () => {
  const p = [M('E261230-1', 'aprovada', '2026-12-30T17:00:00Z')];
  let c = motor('e-voce', p, [], { runs: [run(1, 'Produzir vídeo', 'in_progress', null, AGORA), run(2, 'Pautas da edição', 'completed', 'failure', '2026-12-30T12:00:00Z')], jobs: { 1: passos(['a', 'b', 'c'], 'Produzir o vídeo', ['d']) } });
  assert.deepStrictEqual([c.trabalho[0].k, c.trabalho[0].tarefa, c.trabalho[0].etapa, c.trabalho[0].etapas, c.trabalho[0].progresso], [2, 'Produzindo vídeo: Título E261230-1', 4, 5, 60]);
  assert.strictEqual(c.linha[0].rodando, true);
  assert.deepStrictEqual([c.falhas[0].k, c.falhas[0].texto], [0, 'Falhou: Pautas da edição']);
  c = motor('e-voce', [...p, M('E261230-2', 'aprovada', '2026-12-30T17:00:00Z')], [], { runs: [run(1, 'Produzir vídeo', 'in_progress', null, AGORA)], jobs: { 1: passos([], 'Produzir o vídeo') } });
  assert.strictEqual(c.trabalho[0].tarefa, 'Produzindo vídeo', 'duas candidatas: não chuta o título');
  c = motor('e-voce', [], [], { runs: [run(3, 'Workflow que não conheço', 'queued', null, AGORA)] });
  assert.strictEqual(c.trabalho[0].tarefa, 'Na fila do GitHub: Workflow que não conheço');
});

test('escritório: lê pela API (GitHub de mentira), cabe no teto da Cloudflare e nada privado sai', async () => {
  const perfis = { 'sabia-nao': 'S', 'giro-60': 'G', varzeiro: 'V', 'e-voce': 'E', jararaca: 'J' };
  const base = { dados: { config: { robos: Object.keys(perfis).map(perfil => ({ perfil, repo: 'x/' + perfil })) } }, robos: { robos: {
    jararaca: { posts: [], abertas: [E.resumir(J('J261201-1', 'pendente', '2026-12-01T17:00:00Z'))] } } } };
  const antes = global.fetch; let pedidos = [], fora = [];
  global.fetch = async (url) => {
    const [, perfil, c] = /repos\/(?:x|igorsantanaadm-hub)\/([^/]+)\/(.*)/.exec(url); pedidos.push(perfil + '/' + c);
    if (fora.includes(perfil) || perfil === 'jararaca-midia') return { ok: false, status: 500 };
    const l = perfis[perfil], id = /pautas\/(.*)\.json/.exec(c);
    const d = c === 'contents/pautas' ? [...Array(30)].map((_, i) => ({ name: l + '2612' + (30 - (i / 10 | 0)) + '-' + (i % 10 + 1) + '.json' })).concat({ name: l + '261201-1.json' }, { name: l + '261222-1-arte' })
      : id ? { ...(l === 'J' ? J(id[1], 'pendente', AGORA) : M(id[1], 'aprovada', AGORA)), telegram: 'SEGREDO', video: { file_id: 'SEGREDO' } }
        : c.includes('/jobs') ? { jobs: passos([], 'Produzir o vídeo') }
          : c.startsWith('actions') ? { workflow_runs: [1, 2, 3].map(i => run(i, 'Produzir vídeo', 'in_progress', null, AGORA)) } : '';
    const t = typeof d === 'string' ? d : JSON.stringify(d);
    return { ok: true, status: 200, json: async () => JSON.parse(t), text: async () => t };
  };
  try {
    let r = await E.lerEscritorio(base, 'token-falso', AGORA);
    assert.ok(pedidos.length + 3 <= 50, 'pedidos: ' + pedidos.length + ' + vivo.json e cache');
    assert.deepStrictEqual(r.canais.map(c => c.id), Object.keys(perfis));
    assert.ok(r.canais[4].linha.some(v => v.id === 'J261201-1'), 'pauta velha guardada pelo Painel continua na mesa');
    assert.strictEqual(r.avisos.length, 1, 'mídia fora do ar vira aviso');
    assert.ok(!/SEGREDO|token-falso/.test(JSON.stringify(r)));
    fora = ['giro-60'];
    r = await E.lerEscritorio(base, 'x', AGORA);
    assert.deepStrictEqual(r.alertas.filter(a => a.canal === 'giro-60').map(a => a.tipo), ['leitura'], 'robô fora do ar: avisa, sem inventar buraco');
    fora = Object.keys(perfis);
    await assert.rejects(() => E.lerEscritorio(base, 'x', AGORA), /500/, 'nenhum robô respondeu: erro, nunca dado inventado');
    await assert.rejects(() => E.lerEscritorio(null, 'x', AGORA), /config/);
  } finally { global.fetch = antes; }
});

test('escritório: a página tem os cinco canais e não dispara nada nos robôs', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'escritorio.html'), 'utf8');
  for (const id of Object.keys(E.CANAIS)) assert.ok(html.includes("{id:'" + id + "'"), id);
  assert.ok(html.includes('noindex'));
  assert.ok(!/dispatches|method:\s*'POST'/.test(html));
});

// ------------------------------------------------------------------ salas e telões (31/12/2026)
const N = require('../src/numeros');

test('telões: views na semana = posts dos últimos 7 dias; sem número fica null, nunca zero inventado', () => {
  const p = (publicado, visualizacoes) => ({ publicado, visualizacoes });
  const m = { perfis: { varzeiro: { ultima_coleta: '2026-12-30T09:00:00Z', posts: [p('2026-12-24T12:00:00Z', 10), p('2026-12-30T12:00:00Z', 5), p('2026-12-30T12:00:00Z', null), p('2026-12-24T02:00:00Z', 900)] }, jararaca: { posts: [p('2026-12-30T12:00:00Z', null)] } } };
  const r = N.numerosDaSemana(m, { robos: { fafito: { ofertas: 492 } } }, '2026-12-30');
  assert.deepStrictEqual(r, { de: '2026-12-24', ate: '2026-12-30', coleta: '2026-12-30T09:00:00Z', views: { varzeiro: 15, jararaca: null }, ofertas: 492, metas: {}, tops: {} });
  assert.strictEqual(N.numerosDaSemana(null, null, '2026-12-30').ofertas, null);
});

test('telões: a mesma oferta em dois canais do Fafito conta uma vez; data vazia é ignorada', () => {
  const o = (itemId, postado_em) => ({ itemId, postado_em });
  assert.strictEqual(N.contarOfertas([[o(1, '2026-12-30T10:00:00Z'), o(2, '2026-12-20T10:00:00Z')], [o('1', '2026-12-29T10:00:00Z'), o(3, '2026-12-24T03:00:00Z'), o(4, '')], null], '2026-12-30'), 2);
});

test('escritório: falha do Fafito aparece; teste rodado à mão não conta; sem leitura não vira "sem erro"', () => {
  const r = E.montarFafito([run(1, 'Testar classificador (não posta)', 'completed', 'failure', '2026-12-30T10:00:00Z'), run(2, 'Postar ofertas', 'completed', 'failure', '2026-12-30T11:00:00Z')], AGORA);
  assert.deepStrictEqual([r.lido, r.falhas.map(f => f.texto)], [true, ['Falhou: Postar ofertas']]);
  assert.deepStrictEqual(E.montarFafito(null, AGORA), { lido: false, falhas: [] });
});

test('escritório: aniversário do canal só no dia, a partir do primeiro ano', () => {
  assert.deepStrictEqual(E.aniversarios('2027-11-15'), [{ canal: 'jararaca', anos: 1 }]);
  assert.deepStrictEqual([E.aniversarios('2026-11-15'), E.aniversarios('2027-11-16'), E.aniversarios('2028-11-27')], [[], [], [{ canal: 'fafito', anos: 2 }]]);
});

test('escritório: a TV da copa usa o código do vídeo no YouTube', () => {
  const c = motor('varzeiro', [], [{ video_id: 'V261230-1', rede: 'youtube', status: 'publicado', data: '2026-12-30T15:30:00Z', titulo: 'x', url: 'https://www.youtube.com/shorts/abcdefghi_1' }]);
  assert.strictEqual(c.ar[0].capa, 'abcdefghi_1');
});

test('escritório: o código da página não tem erro de escrita', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/app/escritorio.html'), 'utf8');
  assert.doesNotThrow(() => new Function(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))));
});

// ------------------------------------------------------------------ meta, quadros, placar e aprovar pela mesa (31/12/2026)
test('quadros: o mais visto de todos os tempos soma as redes; Fafito fica fora; capa só se o arquivo existe', () => {
  const p = (id, visualizacoes, titulo = '') => ({ id, visualizacoes, titulo });
  const m = { perfis: { 'giro-60': { posts: [p('G261128-1', 400, 'Vila'), p('G261128-1', 256), p('G261218-2', 607, 'Pix'), p('G261219-1', null)] }, varzeiro: { posts: [p('V261210-1', 0)] }, fafito: { posts: [p('abc', 999)] } } };
  const r = N.numerosDaSemana(m, null, '2026-12-30', { metas: { 'giro-60': 1000 }, capas: ['G261128-1.jpg'] });
  assert.deepStrictEqual(r.tops, { 'giro-60': { id: 'G261128-1', titulo: 'Vila', views: 656, capa: 'capas/G261128-1.jpg' } });
  assert.strictEqual(r.metas['giro-60'], 1000);
  assert.strictEqual(N.numerosDaSemana(m, null, '2026-12-30').tops['giro-60'].capa, '');
});

test('quadros: a capa só sai do vídeo da própria pauta', () => {
  const { fonteDoVideo, ehJpg } = require('../src/capas'), url = 'https://raw.githubusercontent.com/igorsantanaadm-hub/jararaca-midia/main/posts/J261227-1/reel.mp4';
  assert.deepStrictEqual(fonteDoVideo({ publicacao: { imagens: [url] } }), { url });
  assert.deepStrictEqual(fonteDoVideo({ video: { file_id: 'x', tamanho_mb: 5 } }), { file_id: 'x' });
  assert.strictEqual(fonteDoVideo({ video: { file_id: 'x', tamanho_mb: 25 } }), null);
  assert.strictEqual(fonteDoVideo({ arte: { video_url: 'https://outro.site/v.mp4' } }), null);
  assert.strictEqual(fonteDoVideo(null), null);
  assert.strictEqual(ehJpg(Buffer.from('<!doctype html>'.repeat(100))), false);
});

test('placar: dias sem erro pelo calendário de Brasília; teste não conta; sem leitura fica sem número', () => {
  const erro = (quando, nome = 'Diário') => ({ created_at: quando, name: nome, conclusion: 'failure', html_url: 'u' });
  const L = require('../src/leitura'), agora = '2026-12-31T12:00:00Z', todos = Object.fromEntries(Object.keys(E.NASCEU).map(c => [c, { ultimo_erro: { quando: '' }, runs: [] }]));
  assert.strictEqual(L.ultimaFalha([erro('2026-12-31T10:00:00Z', 'Jararaca Reel (teste)'), erro('2026-12-30T10:00:00Z', 'Testar voz'), { ...erro('2026-12-31T11:00:00Z'), conclusion: 'cancelled' }]), null);
  // 01h58 UTC do dia 31 ainda é dia 30 em Brasília
  let r = E.semErro({ ...todos, jararaca: { ultimo_erro: { quando: '2026-12-31T01:58:00Z', nome: 'Cliques' }, runs: [] } }, agora);
  assert.strictEqual(r.dias, 1);
  assert.strictEqual(r.robos.jararaca.nome, 'Cliques');
  assert.strictEqual(r.robos.varzeiro.dias, 27, 'nunca errou: conta desde o nascimento');
  r = E.semErro({ ...todos, 'e-voce': { ultimo_erro: { quando: '2026-12-01T10:00:00Z' }, runs: [erro('2026-12-31T10:00:00Z')] } }, agora);
  assert.strictEqual(r.dias, 0, 'o erro lido agora vale mais que o do Painel');
  r = E.semErro({ ...todos, fafito: {} }, agora);
  assert.strictEqual(r.dias, null);
  assert.strictEqual(r.robos.fafito.dias, null);
});

test('aprovar pela mesa: a página só abre o Telegram com o texto que o robô do Jararaca entende', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'escritorio.html'), 'utf8');
  assert.ok(html.includes("'https://t.me/'+c.d.bot+'?text='+encodeURIComponent('/pauta '+verbo.toLowerCase()+' '+v.id)"));
  assert.ok(html.includes("noTelegram(c,v,'Aprovar'") && html.includes("noTelegram(c,v,'Descartar'"));
});
