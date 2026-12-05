// 🧪 Testes da aba Hoje e da página gerada (rodam com "npm test", sem chaves e sem internet).
// Usam datas fixas, para o resultado não depender do dia em que o teste roda.
//   02/12/2026 = quarta · 05/12/2026 = sábado · 06/12/2026 = domingo · 07/12/2026 = segunda

const test = require('node:test');
const assert = require('node:assert');
const { carregarDados, gerar } = require('../src/gerar');
const FIXOS = require('node:path').join(__dirname, 'fixos', 'dados'); // cópia fixa: não quebra quando o Igor muda dados/
const { montarHoje } = require('../src/hoje');
const D = require('../src/datas');

// Cópia nova dos dados de verdade, para cada teste poder mexer sem atrapalhar o outro
const dadosReais = () => structuredClone(carregarDados(FIXOS));
const bloco = (h, id) => h.blocos.find(b => b.id === id);
const titulos = (b) => b.itens.map(i => i.titulo);
const temTitulo = (b, pedaco) => titulos(b).some(t => t.includes(pedaco));

test('datas: dia da semana, virada de ano, último dia do mês', () => {
  assert.strictEqual(D.diaSemana('2026-12-02'), 'qua');
  assert.strictEqual(D.diaSemana('2026-12-06'), 'dom');
  assert.strictEqual(D.somarDias('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(D.diasEntre('2026-12-02', '2026-12-25'), 23);
  assert.strictEqual(D.diasEntre('2026-12-02', '2026-11-30'), -2);
  assert.strictEqual(D.ultimoDiaDoMes('2027-02-10'), 28);
  assert.strictEqual(D.segundaDaSemana('2026-12-06'), '2026-11-30'); // domingo pertence à semana da segunda anterior
  // 02h UTC de 03/12 ainda é 02/12 em Brasília (23h)
  assert.strictEqual(D.hojeSP(new Date('2026-12-03T02:00:00Z')), '2026-12-02');
});

test('quarta: perfil do dia é o VARzeiro e a tarefa do X aparece quando ele tem X ativo', () => {
  const dados = dadosReais();
  dados.contas.varzeiro.x.status = 'criada';
  const h = montarHoje(dados, '2026-12-02');
  assert.strictEqual(h.perfilDoDia, 'varzeiro');
  const b = bloco(h, 'perfil');
  assert.strictEqual(b.titulo, 'Perfil do dia: VARzeiro');
  assert.ok(temTitulo(b, 'X: 2 a 3 posts'), 'esperava a tarefa do X. Veio: ' + titulos(b).join(' | '));
});

test('tarefa do X some quando o perfil do dia não tem X ativo (falta criar)', () => {
  const dados = dadosReais();
  dados.contas.varzeiro.x.status = 'falta_criar';
  assert.ok(!temTitulo(bloco(montarHoje(dados, '2026-12-02'), 'perfil'), 'X: 2 a 3 posts'));
  // segunda = Sabia Não?, que ainda não tem X
  assert.ok(!temTitulo(bloco(montarHoje(dados, '2026-12-07'), 'perfil'), 'X: 2 a 3 posts'));
});

test('rotina rápida: [todos] vira um ✅ por perfil; [geral] é uma tarefa só', () => {
  const h = montarHoje(dadosReais(), '2026-12-02');
  const rot = bloco(h, 'rotina');
  const t01 = rot.itens.find(i => i.chave === 'T01');
  assert.deepStrictEqual(t01.perfis.map(p => p.id), ['sabia-nao', 'giro-60', 'varzeiro', 'e-voce', 'jararaca', 'fafito']);
  const t05 = rot.itens.find(i => i.chave === 'T05');
  assert.strictEqual(t05.perfis.length, 0);
});

test('sábado é do Fafito e tem as semanais de sábado', () => {
  const h = montarHoje(dadosReais(), '2026-12-05');
  assert.strictEqual(h.perfilDoDia, 'fafito');
  assert.strictEqual(bloco(h, 'perfil').titulo, 'Perfil do dia: Fafito Ofertas');
  const per = bloco(h, 'periodicas');
  for (const id of ['T20', 'T21', 'T23']) assert.ok(per.itens.some(i => i.chave === id), 'faltou ' + id);
  assert.ok(!per.itens.some(i => i.chave === 'T24'), 'T24 é de domingo');
});

test('dia "geral" no rodízio: sem tarefas de perfil', () => {
  const dados = dadosReais();
  dados.config.rodizio.sab = 'geral';
  const h = montarHoje(dados, '2026-12-05');
  assert.strictEqual(h.perfilDoDia, 'geral');
  assert.strictEqual(bloco(h, 'perfil').itens.length, 0);
});

test('domingo é folga e tem a T24; dia 1º do mês tem as mensais', () => {
  const dom = montarHoje(dadosReais(), '2026-12-06');
  assert.strictEqual(dom.perfilDoDia, 'folga');
  assert.deepStrictEqual(bloco(dom, 'periodicas').itens.map(i => i.chave), ['T24']);
  const dia1 = montarHoje(dadosReais(), '2027-01-01');
  assert.deepStrictEqual(bloco(dia1, 'periodicas').itens.map(i => i.chave), ['T30', 'T31', 'T32', 'T33']);
});

test('mensal com dia 31 cai no último dia de um mês mais curto', () => {
  const dados = dadosReais();
  dados.tarefas.push({ id: 'T99', titulo: 'Fechar o mês', frequencia: 'mensal', dia_do_mes: 31, minutos: 5 });
  assert.ok(bloco(montarHoje(dados, '2026-11-30'), 'periodicas').itens.some(i => i.chave === 'T99'));
  assert.ok(!bloco(montarHoje(dados, '2026-11-29'), 'periodicas').itens.some(i => i.chave === 'T99'));
});

test('pendências: no máximo 3 contas a criar, principais primeiro, perfil do dia na frente', () => {
  // Cenário próprio (não depende de quais contas o Igor já criou de verdade)
  const dados = dadosReais();
  for (const contas of Object.values(dados.contas)) for (const c of Object.values(contas)) if (c && c.status === 'falta_criar') c.status = 'criada';
  const faltar = (perfil, rede, principal) => Object.assign(dados.contas[perfil][rede], { status: 'falta_criar', principal });
  faltar('e-voce', 'facebook', true);
  faltar('sabia-nao', 'kwai', false);
  faltar('giro-60', 'tiktok', true);
  faltar('varzeiro', 'kwai', false);
  faltar('sabia-nao', 'youtube', true);
  faltar('varzeiro', 'youtube', true);
  const h = montarHoje(dados, '2026-12-02'); // quarta = VARzeiro
  const criar = bloco(h, 'pendencias').itens.filter(i => i.chave.startsWith('criar:'));
  assert.strictEqual(criar.length, 3);
  // principais primeiro; entre elas, o perfil do dia na frente; depois a ordem de sempre
  assert.deepStrictEqual(criar.map(i => i.titulo), [
    'Criar YouTube — VARzeiro', 'Criar YouTube — Sabia Não?', 'Criar TikTok — Giro 60',
  ]);
  assert.ok(criar[0].detalhe.includes('faltam 6 contas'));
  // Kwai (não principal) não passa na frente das principais
  assert.ok(!criar.some(i => i.titulo.includes('Kwai')));
});

test('pendências: itens do contas.yml, vencimentos perto e calendário em até 3 dias', () => {
  const dados = dadosReais();
  dados.contas['sabia-nao'].youtube.pendencias = ['verificar canal'];
  dados.vencimentos = [
    { item: 'Token A', vence: '2026-12-08', avisar_dias_antes: 7, como_renovar: '' },  // 6 dias → amarelo
    { item: 'Token B', vence: '2026-11-30', avisar_dias_antes: 7, como_renovar: '' },  // vencido → vermelho
    { item: 'Token C', vence: '2027-03-01', avisar_dias_antes: 7, como_renovar: '' },  // longe → fora
  ];
  dados.calendario = [
    { data: '2026-12-05', titulo: 'Dia X', perfis: ['giro-60'], ideia: '' },   // 3 dias → entra
    { data: '2026-12-06', titulo: 'Dia Y', perfis: ['todos'], ideia: '' },     // 4 dias → fora
  ];
  const p = bloco(montarHoje(dados, '2026-12-02'), 'pendencias');
  assert.ok(temTitulo(p, 'YouTube: verificar canal'));
  assert.strictEqual(p.itens.find(i => i.titulo === 'Renovar: Token A').alerta, 'amarelo');
  assert.strictEqual(p.itens.find(i => i.titulo === 'Renovar: Token B').alerta, 'vermelho');
  assert.ok(!temTitulo(p, 'Token C'));
  assert.ok(temTitulo(p, 'Dia X'));
  assert.ok(!temTitulo(p, 'Dia Y'));
});

test('total de tarefas = número de ✅ (tarefa por perfil conta um para cada perfil)', () => {
  const h = montarHoje(dadosReais(), '2026-12-02');
  const n = h.blocos.reduce((s, b) => s + b.itens.reduce((x, i) => x + Math.max(1, i.perfis.length), 0), 0);
  assert.strictEqual(h.total, n);
  assert.ok(!('totalMin' in h), 'não existe mais conta de minutos');
});

test('página: gera com as abas, links de editar, rodapé e a data no corpo', () => {
  const r = gerar({ data: '2026-12-02', agoraTexto: '02/12/2026 às 07h00' });
  assert.ok(r.ok, r.erros.join('\n'));
  for (const id of ['hoje', 'contas', 'perfis', 'agenda', 'qualidade']) {
    assert.ok(r.html.includes('<section class="aba" id="' + id + '">'), 'faltou a aba ' + id);
  }
  // escondidas a pedido do Igor (05/12/2026)
  for (const id of ['seguir', 'aprendizados']) assert.ok(!r.html.includes('href="#' + id + '"'), 'a aba ' + id + ' devia estar escondida');
  assert.ok(!/\d+ min\b/.test(r.html.replace(/<style>[\s\S]*?<\/style>/, '')), 'não mostra mais minutos');
  assert.ok(r.html.includes('https://github.com/igorsantanaadm-hub/central/edit/main/dados/contas.yml'));
  assert.ok(r.html.includes('atualizado em 02/12/2026 às 07h00'));
  assert.ok(r.html.includes('data-hoje="2026-12-02"'));
});

test('página: texto com < e > vindo do YAML aparece como texto (não vira código)', () => {
  const { montarPagina } = require('../src/pagina');
  const dados = dadosReais();
  dados.contas['sabia-nao'].youtube.pendencias = ['<script>alert(1)</script>'];
  const html = montarPagina(dados, '2026-12-02', 'agora');
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('&lt;script&gt;alert(1)'));
});

test('página: com arquivo errado em dados/, não gera e diz onde está o erro', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { PASTA_PADRAO } = require('../src/validar');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'central-pagina-'));
  fs.cpSync(PASTA_PADRAO, pasta, { recursive: true });
  const arq = path.join(pasta, 'config.yml');
  fs.writeFileSync(arq, fs.readFileSync(arq, 'utf8').replace('qua: varzeiro', 'qua: varzeirro'));
  const r = gerar({ pasta, data: '2026-12-02', agoraTexto: 'agora' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.html, '');
  assert.ok(r.erros.some(e => e.includes('config.yml → rodizio → qua')));
});

test('página pública: nenhum e-mail nem token no HTML gerado', () => {
  const { html } = gerar({ data: '2026-12-02', agoraTexto: 'agora' });
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(html), 'achei algo com cara de e-mail');
  assert.ok(!/ghp_|github_pat_|gho_|EAA[A-Za-z0-9]{20,}/.test(html), 'achei algo com cara de token');
});

test('contas: só "criada" e "falta criar"; criada com pendência fica amarela', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'central-contas-'));
  fs.cpSync(FIXOS, pasta, { recursive: true });
  const arq = path.join(pasta, 'contas.yml');
  // Giro 60 · Instagram (@giro.60) ganha uma pendência: deve ficar amarelo
  const antes = fs.readFileSync(arq, 'utf8');
  const depois = antes.replace(/(instagram: \{ status: criada, +usuario: "@giro\.60", +principal: true, +pendencias: )\[\]/, '$1[mudar para conta profissional]');
  assert.notStrictEqual(depois, antes, 'não achei a linha do Instagram do Giro 60 nos dados de teste');
  fs.writeFileSync(arq, depois);
  const { ok, html, erros } = gerar({ pasta, data: '2026-12-02', agoraTexto: 'agora', robos: null, metricas: null });
  assert.ok(ok, erros.join(' | '));
  assert.ok(html.includes('class="st-pendente" title="@giro.60'), 'casa amarela na grade');
  assert.ok(html.includes('class="st-falta_criar"') && html.includes('class="st-criada"'));
  assert.ok(!/st-(configurada|verificada|monetizada|so_reservar|pausada)/.test(html), 'status antigos sumiram');
  // um status antigo no YAML agora é erro (o fiscal avisa onde está)
  fs.writeFileSync(arq, antes.replace('status: criada,', 'status: configurada,'));
  assert.strictEqual(gerar({ pasta, data: '2026-12-02', agoraTexto: 'agora', robos: null, metricas: null }).ok, false);
});
