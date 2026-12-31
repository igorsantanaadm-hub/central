// 🧪 Testes da aba Agendados: como cada robô é lido e como a aba aparece.
// Sem internet e sem chaves: os "arquivos dos robôs" são montados aqui mesmo.

const test = require('node:test');
const assert = require('node:assert');
const { interpretarMotor, interpretarJararaca, interpretarFafito, semEntidades } = require('../src/robos');
const { abaAgendados } = require('../src/aba-agendados');
const { carregarDados, gerar, versaoDaPagina } = require('../src/gerar');
const FIXOS = require('node:path').join(__dirname, 'fixos', 'dados'); // cópia fixa: não quebra quando o Igor muda dados/

const AGORA = '2026-12-02T15:00:00Z'; // 02/12/2026, 12h de Brasília
const linhas = (...l) => l.map(x => JSON.stringify(x)).join('\n');

test('motor: vídeo esperando, na fila, agendado e já publicado', () => {
  const texto = linhas(
    { video_id: 'S261202-1', data: '2026-12-02T10:00:00Z', status: 'aguardando_aprovacao', rede: null, titulo: 'Polvo | Arquivo Bichos #3' },
    { video_id: 'S261202-2', data: '2026-12-02T10:00:00Z', status: 'aprovado', rede: null, titulo: 'Lua' },
    { video_id: 'S261202-3', data: '2026-12-02T10:00:00Z', status: 'agendado', rede: 'youtube', publica_em: '2026-12-03T15:00:00Z', titulo: 'Sal' },
    { video_id: 'S261201-1', data: '2026-12-01T22:00:00Z', status: 'publicado', rede: 'youtube', url: 'https://youtu.be/x' },
    'linha quebrada {',
  );
  const posts = interpretarMotor('sabia-nao', texto, [], AGORA);
  const por = Object.fromEntries(posts.map(p => [p.id, p]));
  assert.strictEqual(por['S261202-1'].estado, 'esperando');
  assert.strictEqual(por['S261202-1'].titulo, 'Polvo', 'tira o "| Arquivo … #n" do título');
  assert.strictEqual(por['S261202-2'].estado, 'fila');
  assert.strictEqual(por['S261202-3'].estado, 'agendado');
  assert.strictEqual(por['S261201-1'].estado, 'no_ar');
  assert.strictEqual(por['S261201-1'].redes[0].url, 'https://youtu.be/x');
});

test('motor: agendamento com horário passado conta como "no ar" (o Buffer não volta para avisar)', () => {
  const texto = linhas({ video_id: 'G261202-1', data: '2026-12-02T09:00:00Z', status: 'agendado', rede: 'tiktok', publica_em: '2026-12-02T11:00:00Z' });
  const [p] = interpretarMotor('giro-60', texto, [], AGORA);
  assert.strictEqual(p.estado, 'no_ar');
});

test('motor: pauta aguardando vira "esperando" e "agendado" da pauta põe Instagram e Facebook', () => {
  const texto = linhas({ video_id: 'S261202-3', data: '2026-12-02T10:00:00Z', status: 'agendado', rede: 'youtube', publica_em: '2026-12-03T15:00:00Z' });
  const pautas = [
    { id: 'S261202-4', status: 'aguardando', criada_em: '2026-12-02T12:00:00Z', tema: 'Abelhas' },
    { id: 'S261202-3', status: 'video_aprovado', agendado: '2026-12-03T15:00:00Z' },
  ];
  const posts = interpretarMotor('sabia-nao', texto, pautas, AGORA);
  const pauta = posts.find(p => p.id === 'S261202-4');
  assert.strictEqual(pauta.estado, 'esperando');
  assert.strictEqual(pauta.tipo, 'pauta');
  const video = posts.find(p => p.id === 'S261202-3');
  assert.deepStrictEqual(video.redes.map(r => r.rede).sort(), ['facebook', 'instagram', 'youtube']);
});

test('jararaca: publicado, agendado, pendente, aprovado e descartado', () => {
  const posts = interpretarJararaca([
    { id: 'J261201-1', status: 'publicado', criado: '2026-12-01T10:00:00Z', publicacao: { permalink: 'https://instagram.com/p/x', quando: '2026-12-01T12:00:00Z' }, pauta: { titulo_curto: 'Imposto &amp; voc&ecirc;' } },
    { id: 'J261202-1', status: 'aprovado', agendado: '2026-12-03T12:00:00Z', criado: '2026-12-02T10:00:00Z' },
    { id: 'J261202-2', status: 'pendente', criado: '2026-12-02T10:00:00Z' },
    { id: 'J261202-3', status: 'aprovado_com_alertas', criado: '2026-12-02T10:00:00Z' },
    { id: 'J261202-4', status: 'descartado', criado: '2026-12-02T10:00:00Z' },
  ], AGORA);
  const est = Object.fromEntries(posts.map(p => [p.id, p.estado]));
  assert.deepStrictEqual(est, { 'J261201-1': 'no_ar', 'J261202-1': 'agendado', 'J261202-2': 'esperando', 'J261202-3': 'fila' });
  assert.strictEqual(posts[0].titulo, 'Imposto & você');
});

test('fafito: toda oferta gerada já está no ar', () => {
  const posts = interpretarFafito([{ itemId: '1', canal: 'tiktok', nome: 'Fone', gerado_em: '2026-12-02T10:00:00Z' }, { nome: 'sem data' }]);
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].estado, 'no_ar');
  assert.strictEqual(semEntidades('a &quot;b&quot; &#39;c&#39;'), 'a "b" \'c\'');
});

test('aba Agendados: cartões, lista de "esperando" só dos últimos 3 dias e aviso de erro', () => {
  const dados = carregarDados(FIXOS);
  const robos = { lido_em: AGORA, robos: {
    'sabia-nao': { ok: true, posts: [
      { id: 'S261202-1', titulo: 'Polvo novo', quando: '2026-12-02T10:00:00Z', estado: 'esperando', tipo: 'vídeo', redes: [] },
      { id: 'S261120-1', titulo: 'Pauta esquecida', quando: '2026-11-20T10:00:00Z', estado: 'esperando', tipo: 'pauta', redes: [] },
      { id: 'S261203-1', titulo: 'Sal agendado', quando: '2026-12-03T15:00:00Z', estado: 'agendado', tipo: 'vídeo', redes: [{ rede: 'youtube', estado: 'agendado', url: '' }] },
    ] },
    jararaca: { ok: false, erro: 'não deu para ler pautas/', posts: [] },
  } };
  const html = abaAgendados(dados, robos, '2026-12-02');
  const esperando = html.split('Esperando seu ok no Telegram')[1].split('filtro-semana')[0];
  assert.ok(esperando.includes('Polvo novo'));
  assert.ok(!esperando.includes('Pauta esquecida'), 'pauta de 12 dias atrás não pede mais ação');
  assert.ok(html.includes('Sal agendado'));
  assert.ok(html.includes('aviso vermelho') && html.includes('não deu para ler pautas/'));
});

test('aba Agendados sem leitura dos robôs mostra o aviso, e a página sai do mesmo jeito', () => {
  const r = gerar({ data: '2026-12-02', agoraTexto: '02/12/2026 12:00', robos: null });
  assert.ok(r.ok);
  assert.ok(r.html.includes('id="agendados"'));
  assert.ok(r.html.includes('Os robôs ainda não foram lidos'));
});

test('versão da página ignora o rodapé (hora de atualização)', () => {
  const a = '<main>x</main><footer>atualizado em 02/12 10:00</footer>';
  const b = '<main>x</main><footer>atualizado em 02/12 11:00</footer>';
  assert.strictEqual(versaoDaPagina(a), versaoDaPagina(b));
  assert.notStrictEqual(versaoDaPagina(a), versaoDaPagina('<main>y</main><footer></footer>'));
});

test('aba Agendados: logotipo (ou iniciais), partes que abrem/fecham e link da prévia', () => {
  const dados = carregarDados(FIXOS);
  dados.logos = { 'sabia-nao': 'logos/sabia-nao.png' };
  const robos = { lido_em: AGORA, robos: {
    'sabia-nao': { ok: true, posts: [{ id: 'S261203-1', titulo: 'Sal', quando: '2026-12-03T15:00:00Z', estado: 'agendado', tipo: 'vídeo', redes: [], previa: 'previas/sabia-nao-S261203-1.mp4' }] },
    jararaca: { ok: true, posts: [{ id: 'J261203-1', titulo: 'Arte', quando: '2026-12-03T15:00:00Z', estado: 'agendado', tipo: 'imagem', redes: [], previa: 'previas/jararaca-J261203-1.jpg' }] },
  } };
  const html = abaAgendados(dados, robos, '2026-12-02');
  assert.ok(html.includes('<img class="avatar" src="logos/sabia-nao.png"'));
  assert.ok(html.includes('>G6</span>'), 'Giro 60 sem logo aparece com as iniciais');
  assert.ok(html.includes('data-dobra="calendario"'));
  assert.ok(html.includes('href="previas/sabia-nao-S261203-1.mp4"') && html.includes('▶️ ver vídeo'));
  assert.ok(html.includes('🖼️ ver arte'));
});

test('prévias: só de quem ainda vai sair; arte do GitHub em .jpg; link público direto', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { buscarPrevias } = require('../src/robos');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'previas-'));
  const fetchAntes = global.fetch;
  const pedidos = [];
  global.fetch = async (url) => { pedidos.push(url); return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }; };
  try {
    const posts = [
      { id: 'J1', quando: '2026-12-03T15:00:00Z', estado: 'agendado', fonte_previa: { tipo: 'github', caminho: 'pautas/J1-arte/arte.png' } },
      { id: 'J2', quando: '2026-12-03T15:00:00Z', estado: 'fila', fonte_previa: { tipo: 'url', url: 'https://exemplo.com/v.mp4' } },
      { id: 'J3', quando: '2026-12-01T15:00:00Z', estado: 'no_ar', fonte_previa: { tipo: 'github', caminho: 'x.png' } },
      { id: 'J4', quando: '2026-11-20T15:00:00Z', estado: 'fila', fonte_previa: { tipo: 'github', caminho: 'y.png' } },
    ];
    await buscarPrevias('jararaca', 'dono/Jararaca', posts, 'token-falso', '2026-12-02', pasta);
    assert.strictEqual(posts[0].previa, 'previas/jararaca-J1.jpg');
    assert.ok(fs.existsSync(path.join(pasta, 'jararaca-J1.jpg')));
    assert.ok(pedidos[0].endsWith('pautas/J1-arte/arte.jpg'), 'tenta a .jpg (mais leve) primeiro');
    assert.strictEqual(posts[1].previa, 'https://exemplo.com/v.mp4');
    assert.strictEqual(posts[2].previa, undefined, 'já no ar: tem o link do post, sem prévia');
    assert.strictEqual(posts[3].previa, undefined, 'fila velha: não baixa');
    assert.ok(posts.every(p => !('fonte_previa' in p)), 'a fonte (file_id etc.) não vai para a página');
    assert.strictEqual(pedidos.length, 1);
  } finally {
    global.fetch = fetchAntes;
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test('prévias: arquivo acima do limite do Cloudflare fica de fora (não derruba a publicação)', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { buscarPrevias, PREVIA_MAX_BYTES } = require('../src/robos');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'previas-'));
  const fetchAntes = global.fetch;
  // a .jpg não existe; o vídeo existe e passa do limite em 1 byte
  global.fetch = async (url) => url.endsWith('.jpg')
    ? { ok: false, status: 404 }
    : { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(PREVIA_MAX_BYTES + 1) };
  try {
    const posts = [{ id: 'J9', quando: '2026-12-03T15:00:00Z', estado: 'agendado', fonte_previa: { tipo: 'github', caminho: 'pautas/J9/video.mp4' } }];
    await buscarPrevias('jararaca', 'dono/Jararaca', posts, 'token-falso', '2026-12-02', pasta);
    assert.strictEqual(posts[0].previa, undefined, 'sem prévia');
    assert.strictEqual(fs.readdirSync(pasta).length, 0, 'nada gravado em previas/');
    assert.ok(PREVIA_MAX_BYTES < 25 * 1024 * 1024, 'abaixo do limite de 25 MiB do Cloudflare Pages');
  } finally {
    global.fetch = fetchAntes;
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------------ saúde dos robôs (Etapa 5)
const { interpretarSaude } = require('../src/robos');
const { abaRobos } = require('../src/aba-robos');
const { alertasRobos } = require('../src/manha');
// Execução de exemplo, no formato da API do GitHub
const exec = (name, conclusion, quando, status = 'completed') => ({ name, status, conclusion, created_at: quando, updated_at: quando, html_url: 'https://github.com/x/y/actions/runs/1', event: 'schedule' });

test('saúde: tudo certo, falha recente, falha antiga, cancelado e parado', () => {
  const ok = interpretarSaude([exec('Pautas', 'success', '2026-12-02T14:00:00Z'), exec('Pautas', 'failure', '2026-12-01T14:00:00Z')], AGORA, 26);
  assert.strictEqual(ok.estado, 'ok', 'falha seguida de sucesso já foi resolvida');
  assert.strictEqual(ok.workflows[0].ultima_falha.quando, '2026-12-01T14:00:00Z');

  const falha = interpretarSaude([exec('Cliques', 'success', '2026-12-02T14:30:00Z'), exec('Produzir', 'failure', '2026-12-02T13:00:00Z')], AGORA, 26);
  assert.strictEqual(falha.estado, 'falha');
  assert.strictEqual(falha.workflows[0].nome, 'Produzir', 'com falha aparece primeiro');

  const antiga = interpretarSaude([exec('Cliques', 'success', '2026-12-02T14:30:00Z'), exec('Teste', 'failure', '2026-11-29T10:00:00Z')], AGORA, 26);
  assert.strictEqual(antiga.estado, 'ok', 'falha de mais de 48 h não acende o vermelho');

  const cancelado = interpretarSaude([exec('Cliques', 'cancelled', '2026-12-02T14:30:00Z'), exec('Cliques', 'success', '2026-12-02T12:00:00Z')], AGORA, 26);
  assert.strictEqual(cancelado.estado, 'ok', 'cancelado não é falha');

  const parado = interpretarSaude([exec('Cliques', 'success', '2026-11-30T10:00:00Z')], AGORA, 26);
  assert.strictEqual(parado.estado, 'parado');
  assert.strictEqual(parado.horas_parado, 53);

  assert.strictEqual(interpretarSaude([], AGORA).estado, 'sem_execucao');
  assert.strictEqual(interpretarSaude([exec('Produzir', null, '2026-12-02T14:50:00Z', 'in_progress')], AGORA).workflows[0].ultimo.conclusao, 'in_progress');
});

test('aba Robôs: robô com falha em vermelho, erro de leitura em amarelo; e o alerta da manhã', () => {
  const dados = carregarDados(FIXOS);
  const robos = { lido_em: AGORA, robos: {
    'sabia-nao': { ok: true, posts: [], saude: { ok: true, repo: 'dono/sabia-nao', ...interpretarSaude([exec('Pautas', 'success', '2026-12-02T14:00:00Z')], AGORA) } },
    'giro-60': { ok: true, posts: [], saude: { ok: true, repo: 'dono/giro60', ...interpretarSaude([exec('Produzir vídeo', 'failure', '2026-12-02T13:00:00Z')], AGORA) } },
    jararaca: { ok: true, posts: [], saude: { ok: true, repo: 'dono/Jararaca', ...interpretarSaude([exec('Diário', 'success', '2026-11-30T09:00:00Z')], AGORA, 26) } },
    fafito: { ok: false, posts: [], saude: { ok: false, erro: 'o GitHub respondeu 404', repo: 'dono/fafito', estado: 'erro', workflows: [] } },
  } };
  const html = abaRobos(dados, robos, '2026-12-02');
  assert.ok(html.includes('robo-verde') && html.includes('robo-vermelho') && html.includes('robo-amarelo'));
  assert.ok(html.includes('class="falhando"><td>Produzir vídeo'));
  assert.ok(html.includes('https://github.com/dono/giro60/actions'));
  assert.ok(html.includes('o GitHub respondeu 404'));

  const linhas = alertasRobos(dados, robos, '2026-12-02');
  assert.ok(linhas.some(l => l.startsWith('🔴 Robô Giro 60: falhou "Produzir vídeo" (hoje 10:00)')), linhas.join('\n'));
  assert.ok(linhas.some(l => l.startsWith('🟠 Robô Jararaca: parado há')));
  assert.ok(linhas.some(l => l.includes('Fafito') && l.includes('não deu para ler')));
  assert.ok(!linhas.some(l => l.includes('Sabia')), 'robô em dia não aparece');
  assert.deepStrictEqual(alertasRobos(dados, null, '2026-12-02'), ['⚠️ Não deu para ler a saúde dos robôs hoje']);
  assert.ok(gerar({ data: '2026-12-02', agoraTexto: 'x', robos: null }).html.includes('id="robos"'));
});

// ------------------------------------------------------------------ leitura ao vivo (Cloudflare)
test('ao vivo: junta a leitura de agora com a do painel, sem perder prévia nem pauta velha', () => {
  const { juntarPosts } = require('../src/vivo');
  const agora = [{ id: 'S2', estado: 'agendado' }, { id: 'S3', estado: 'no_ar' }];
  const painel = [
    { id: 'S1', estado: 'esperando' },                        // pauta velha: a leitura de agora não conferiu → fica
    { id: 'S2', estado: 'fila', previa: 'previas/s2.mp4' },   // virou agendado: fica a versão nova, com a prévia
    { id: 'S3', estado: 'agendado', previa: 'previas/s3.mp4' }, // já saiu: sem prévia
    { id: 'S4', estado: 'esperando' },                        // conferido agora e descartado → some
  ];
  const r = juntarPosts(agora, new Set(['S2', 'S3', 'S4']), painel);
  assert.deepStrictEqual(r.map(p => p.id + ':' + p.estado + ':' + (p.previa || '')), ['S2:agendado:previas/s2.mp4', 'S3:no_ar:', 'S1:esperando:']);
});

test('ao vivo: lê os robôs pela API (GitHub de mentira), devolve as duas abas e não vaza file_id', async () => {
  const { montarAoVivo, dadosParaVivo } = require('../src/vivo');
  const dados = carregarDados(FIXOS);
  dados.config.robos = [{ perfil: 'sabia-nao', repo: 'dono/sabia-nao' }, { perfil: 'jararaca', repo: 'dono/Jararaca' }];
  const base = { dados: dadosParaVivo(dados), robos: { robos: { jararaca: { ok: true, posts: [{ id: 'J261120-1', titulo: 'Velha', quando: '2026-12-01T12:00:00Z', estado: 'no_ar', redes: [] }], saude: { ok: true, estado: 'ok', workflows: [] } } } } };
  const respostas = {
    '/repos/dono/sabia-nao/contents/dados/videos.jsonl': '{"video_id":"S261202-1","data":"2026-12-02T10:00:00Z","status":"agendado","rede":"youtube","publica_em":"2026-12-03T15:00:00Z","titulo":"Polvo ao vivo"}',
    '/repos/dono/sabia-nao/contents/pautas': JSON.stringify([{ name: 'S261202-1.json' }, { name: 'S261101-1.json' }]),
    '/repos/dono/sabia-nao/contents/pautas/S261202-1.json': JSON.stringify({ id: 'S261202-1', status: 'video_aprovado', video: { file_id: 'SEGREDO-FILE-ID' } }),
    '/repos/dono/sabia-nao/actions/runs?per_page=100': JSON.stringify({ workflow_runs: [exec('Pautas', 'success', '2026-12-02T14:00:00Z')] }),
  };
  const fetchAntes = global.fetch;
  const pedidos = [];
  global.fetch = async (url) => {
    const c = url.replace('https://api.github.com', ''); pedidos.push(c);
    return c in respostas ? { ok: true, status: 200, text: async () => respostas[c] } : { ok: false, status: 500, text: async () => '' };
  };
  try {
    const r = await montarAoVivo(base, 'token-falso', AGORA);
    assert.ok(r.ok);
    assert.ok(r.html.agendados.includes('Polvo ao vivo'), 'post lido agora aparece');
    assert.ok(r.html.agendados.includes('Velha'), 'jararaca não respondeu: mostra a leitura do painel');
    assert.ok(r.html.agendados.includes('mostrando a leitura do painel'));
    assert.ok(r.html.robos.includes('robo-verde'), 'saúde do Jararaca vem do painel quando a de agora falha');
    assert.ok(!JSON.stringify(r).includes('SEGREDO-FILE-ID'), 'file_id não vai para o navegador');
    assert.ok(!pedidos.includes('/repos/dono/sabia-nao/contents/pautas/S261101-1.json'), 'pauta velha não é lida ao vivo');
    assert.ok(r.erros.some(e => e.startsWith('jararaca')));
  } finally {
    global.fetch = fetchAntes;
  }
});

test('ao vivo (09/12): a aba Hoje sai com a data de agora, igual à da página; vivo.json antigo fica sem ela', () => {
  const { abaDeHoje, topoDeHoje, dadosParaVivo } = require('../src/vivo');
  const { montarPagina } = require('../src/pagina');
  const dados = carregarDados(FIXOS);
  const base = dadosParaVivo(dados);
  const aba = abaDeHoje(base, '2026-12-09');
  assert.ok(aba.startsWith('<section class="aba" id="hoje">'));
  assert.ok(aba.includes('09/12'), 'lista com a data de hoje');
  // a mesma aba que a página gerada pelo Painel teria nesse dia
  const pagina = montarPagina(dados, '2026-12-09', 'agora');
  assert.ok(pagina.includes(aba), 'igual à aba da página do Painel');
  assert.ok(topoDeHoje(base, '2026-12-09').titulo.includes('09/12'));
  // vivo.json publicado antes desta mudança (sem tarefas): não troca nada
  assert.strictEqual(abaDeHoje({ config: { robos: [] }, perfis: {} }, '2026-12-09'), null);
  assert.ok(!JSON.stringify(base).match(/senha|token|password/i), 'nada secreto no vivo.json');
});

test('aba Agendados no celular: só o dia de hoje começa aberto', () => {
  const posts = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d, i) => ({ id: 'J' + i, titulo: 'T' + i, quando: d + 'T15:00:00Z', estado: 'agendado', redes: [] }));
  const { html } = gerar({ data: '2026-12-02', agoraTexto: 'x', robos: { robos: { jararaca: { ok: true, posts, saude: { ok: true, estado: 'ok', workflows: [] } } } } });
  const abertos = [...html.matchAll(/data-dia="([\d-]+)" open/g)].map(m => m[1]);
  assert.strictEqual([...html.matchAll(/data-dia="/g)].length, 14);
  assert.deepStrictEqual(abertos, ['2026-12-02']);
});
