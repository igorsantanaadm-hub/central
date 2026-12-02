// 🧪 Testes da aba Agendados: como cada robô é lido e como a aba aparece.
// Sem internet e sem chaves: os "arquivos dos robôs" são montados aqui mesmo.

const test = require('node:test');
const assert = require('node:assert');
const { interpretarMotor, interpretarJararaca, interpretarFafito, semEntidades } = require('../src/robos');
const { abaAgendados } = require('../src/aba-agendados');
const { carregarDados, gerar, versaoDaPagina } = require('../src/gerar');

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
  const dados = carregarDados();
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
  const dados = carregarDados();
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
