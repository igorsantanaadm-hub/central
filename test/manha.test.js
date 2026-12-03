// 🧪 Testes da mensagem da manhã (Etapa 4). Sem internet: só monta o texto, não manda nada.
//   02/12/2026 = quarta (VARzeiro) · 05/12/2026 = sábado (Fafito) · 06/12/2026 = domingo (folga)

const test = require('node:test');
const assert = require('node:assert');
const { carregarDados } = require('../src/gerar');
const FIXOS = require('node:path').join(__dirname, 'fixos', 'dados'); // cópia fixa: não quebra quando o Igor muda dados/
const { montarMensagem, textoTempo } = require('../src/manha');

const dadosReais = () => structuredClone(carregarDados(FIXOS));

test('manhã: perfil certo do dia, tarefas, tempo e link da página', () => {
  const m = montarMensagem(dadosReais(), '2026-12-02', 'https://exemplo.pages.dev');
  assert.ok(m.startsWith('☀️ Bom dia! Quarta, 02/12'), m);
  assert.ok(m.includes('Perfil do dia: VARzeiro'));
  assert.match(m, /📋 \d+ tarefas · ~/);
  assert.ok(m.trim().endsWith('👉 https://exemplo.pages.dev'));
  assert.ok(montarMensagem(dadosReais(), '2026-12-05').includes('Perfil do dia: Fafito'));
  assert.ok(montarMensagem(dadosReais(), '2026-12-06').includes('Folga'));
});

test('manhã: alerta de vencimento (vencido e perto) e de data do calendário em até 3 dias', () => {
  const dados = dadosReais();
  dados.vencimentos = [
    { item: 'Token velho', vence: '2026-11-30', avisar_dias_antes: 7, como_renovar: 'segredo do passo a passo' },
    { item: 'Token perto', vence: '2026-12-06', avisar_dias_antes: 7 },
    { item: 'Token longe', vence: '2027-06-01', avisar_dias_antes: 7 },
  ];
  dados.calendario = [{ data: '2026-12-04', titulo: 'Dia de teste', perfis: ['todos'] }, { data: '2026-12-20', titulo: 'Longe', perfis: ['todos'] }];
  const m = montarMensagem(dados, '2026-12-02');
  assert.ok(m.includes('🔴 Renovar: Token velho'), m);
  assert.ok(m.includes('🟡 Renovar: Token perto'));
  assert.ok(!m.includes('Token longe') && !m.includes('Longe ('));
  assert.ok(m.includes('📅 Dia de teste (04/12'));
  assert.ok(!m.includes('segredo do passo a passo'), 'o "como renovar" fica só na página, a mensagem é curta');
});

test('manhã: sem alertas não mostra o título "Alertas"', () => {
  const dados = dadosReais();
  dados.vencimentos = []; dados.calendario = [];
  for (const contas of Object.values(dados.contas)) for (const c of Object.values(contas)) if (c && c.status === 'falta_criar') c.status = 'so_reservar';
  assert.ok(!montarMensagem(dados, '2026-12-02').includes('Alertas'));
  assert.strictEqual(textoTempo(45), '45 min');
  assert.strictEqual(textoTempo(125), '2h05');
});
