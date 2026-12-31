// 🧪 Testes dos arquivos de dados/ (rodam com "npm test", sem chaves e sem internet).
// 1º teste: os arquivos de verdade estão certos.
// Os outros: estragam uma cópia de propósito e conferem que o erro aponta o lugar certo.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validarTudo, PASTA_PADRAO } = require('../src/validar');
const MODELOS = path.join(__dirname, 'modelos');

// Copia dados/ para uma pasta temporária e aplica uma troca de texto num arquivo.
function copiaEstragada(arquivo, de, para) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'central-teste-'));
  // parte da cópia fixa (test/fixos/dados): o teste não quebra quando o Igor muda os dados de verdade
  fs.cpSync(path.join(__dirname, 'fixos', 'dados'), pasta, { recursive: true });
  // As listas reais podem estar vazias: os testes usam os exemplos guardados em test/modelos/
  for (const n of fs.readdirSync(MODELOS)) fs.copyFileSync(path.join(MODELOS, n), path.join(pasta, n));
  if (arquivo) {
    const alvo = path.join(pasta, arquivo);
    const texto = fs.readFileSync(alvo, 'utf8');
    assert.ok(texto.includes(de), 'o teste procurou "' + de + '" em ' + arquivo + ' e não achou');
    fs.writeFileSync(alvo, texto.replace(de, para));
  }
  return pasta;
}

// Confere que apareceu um erro contendo todos os pedaços de texto pedidos
function esperaErro(erros, ...pedacos) {
  const achou = erros.some(e => pedacos.every(p => e.includes(p)));
  assert.ok(achou, 'esperava um erro com ' + JSON.stringify(pedacos) + '\nerros encontrados:\n' + (erros.join('\n') || '(nenhum)'));
}

test('os arquivos de dados/ de verdade estão todos certos', () => {
  const erros = validarTudo();
  assert.deepStrictEqual(erros, [], '\n❌ Problemas em dados/:\n  • ' + erros.join('\n  • ') + '\n');
});

test('contas.yml: status errado aponta perfil, rede e campo', () => {
  const pasta = copiaEstragada('contas.yml',
    '{ status: criada,      usuario: "@canalgiro60"',
    '{ status: criadaa, usuario: "@canalgiro60"');
  esperaErro(validarTudo(pasta), 'contas.yml → giro-60 → tiktok → status', '"criadaa" não é permitido', 'falta_criar');
});

test('contas.yml: rede faltando e rede com nome errado', () => {
  const pasta = copiaEstragada('contas.yml', '  kwai:      { status: falta_criar, usuario: "",',
    '  kwaii:     { status: falta_criar, usuario: "",');
  const erros = validarTudo(pasta);
  esperaErro(erros, 'contas.yml → sabia-nao', 'falta o campo "kwai"');
  esperaErro(erros, 'contas.yml → sabia-nao → kwaii', 'rede desconhecida');
});

test('contas.yml: principal precisa ser true ou false', () => {
  const pasta = copiaEstragada('contas.yml', '"@giro.60",                  principal: true', '"@giro.60",                  principal: sim');
  esperaErro(validarTudo(pasta), 'giro-60 → instagram → principal', 'true ou false');
});

test('YAML quebrado diz o arquivo e a linha', () => {
  const pasta = copiaEstragada('contas.yml', 'giro-60:\n', 'giro-60\n');
  esperaErro(validarTudo(pasta), 'contas.yml', 'linha');
});

test('config.yml: perfil inexistente no rodízio', () => {
  const pasta = copiaEstragada('config.yml', 'qua: varzeiro', 'qua: varzero');
  esperaErro(validarTudo(pasta), 'config.yml → rodizio → qua', '"varzero" não é permitido');
});

test('tarefas.yml: id repetido, semanal sem dia e frequência errada', () => {
  let pasta = copiaEstragada('tarefas.yml', '{ id: T04,', '{ id: T01,');
  esperaErro(validarTudo(pasta), 'tarefas.yml', 'id "T01" aparece mais de uma vez');

  pasta = copiaEstragada('tarefas.yml', 'frequencia: semanal, dia: sab, registrar_em: qualidade.yml', 'frequencia: semanal, registrar_em: qualidade.yml');
  esperaErro(validarTudo(pasta), '(T20)', 'falta o campo "dia"');

  pasta = copiaEstragada('tarefas.yml', 'id: T13, titulo: "Revisar pendências e ficha do perfil", frequencia: perfil_do_dia',
    'id: T13, titulo: "Revisar pendências e ficha do perfil", frequencia: diario');
  esperaErro(validarTudo(pasta), '(T13) → frequencia', '"diario" não é permitido');
});

test('tarefas.yml: registrar_em precisa ser um arquivo de dados/', () => {
  const pasta = copiaEstragada('tarefas.yml', 'registrar_em: qualidade.yml', 'registrar_em: qualidad.yml');
  esperaErro(validarTudo(pasta), '(T20) → registrar_em', 'qualidad.yml');
});

test('datas: formato errado e data que não existe', () => {
  let pasta = copiaEstragada('calendario.yml', 'data: 2026-12-25', 'data: 25/12/2026');
  esperaErro(validarTudo(pasta), 'calendario.yml → item 1 (Natal) → data', 'ano-mês-dia');

  pasta = copiaEstragada('vencimentos.yml', 'vence: 2027-01-30', 'vence: 2027-02-31');
  esperaErro(validarTudo(pasta), 'vencimentos.yml', 'vence', '2027-02-31 não existe');
});

test('perfis: id diferente do arquivo, cor errada, duração invertida, ficha faltando', () => {
  let pasta = copiaEstragada('perfis/giro-60.yml', 'id: giro-60', 'id: giro60');
  esperaErro(validarTudo(pasta), 'perfis/giro-60.yml → id', 'igual ao nome do arquivo');

  pasta = copiaEstragada('perfis/sabia-nao.yml', 'primaria: "#19B5A9"', 'primaria: "turquesa"');
  esperaErro(validarTudo(pasta), 'perfis/sabia-nao.yml → cores → primaria', '#19B5A9');

  pasta = copiaEstragada('perfis/sabia-nao.yml', 'duracao_s: { min: 25, max: 45 }', 'duracao_s: { min: 45, max: 25 }');
  esperaErro(validarTudo(pasta), 'perfis/sabia-nao.yml → duracao_s', 'maior que max');

  pasta = copiaEstragada(null);
  fs.rmSync(path.join(pasta, 'perfis', 'varzeiro.yml'));
  esperaErro(validarTudo(pasta), 'perfis/varzeiro.yml', 'arquivo não encontrado');
});

test('ids de perfil citados em outros arquivos precisam existir', () => {
  let pasta = copiaEstragada('aprendizados.yml', 'perfil: sabia-nao', 'perfil: sabianao');
  esperaErro(validarTudo(pasta), 'aprendizados.yml → item 1 (A001) → perfil', '"sabianao"');

  pasta = copiaEstragada('contas-alvo.yml', 'jararaca:', 'jararacca:');
  esperaErro(validarTudo(pasta), 'contas-alvo.yml → jararacca', 'não é permitido');
});

test('qualidade.yml: nota fora de 1 a 5', () => {
  const pasta = copiaEstragada('qualidade.yml', 'gancho: 4,', 'gancho: 7,');
  esperaErro(validarTudo(pasta), 'qualidade.yml → item 1 (EXEMPLO) → notas → gancho', 'no máximo 5');
});

test('campo com nome digitado errado é apontado', () => {
  const pasta = copiaEstragada('vencimentos.yml', 'avisar_dias_antes: 7', 'avisar_dias_antes: 7\n  como_renova: ""');
  esperaErro(validarTudo(pasta), 'vencimentos.yml', 'como_renova', 'campo desconhecido');
});

test('página pública: e-mail ou token em qualquer arquivo é barrado', () => {
  let pasta = copiaEstragada('perfis/giro-60.yml', 'bio_padrao: ""', 'bio_padrao: "login: fulano@gmail.com"');
  esperaErro(validarTudo(pasta), 'perfis/giro-60.yml → bio_padrao', 'parece um e-mail');

  pasta = copiaEstragada('vencimentos.yml', 'como_renovar: "docs/meta.md do robô Sabia Não?"', 'como_renovar: "ghp_abc123"');
  esperaErro(validarTudo(pasta), 'vencimentos.yml', 'como_renovar', 'parece um token');
});

test('listas com o exemplo apagado (só comentários) continuam válidas', () => {
  const pasta = copiaEstragada(null);
  const listas = ['vencimentos.yml', 'calendario.yml', 'contas-alvo.yml', 'aprendizados.yml', 'qualidade.yml'];
  for (const n of listas) fs.writeFileSync(path.join(pasta, n), '# vazio por enquanto\n');
  // Olha só os erros desses arquivos (erro em outro arquivo já aparece no 1º teste)
  const erros = validarTudo(pasta).filter(e => listas.some(n => e.startsWith(n)));
  assert.deepStrictEqual(erros, []);
});

test('contas.yml vazio não passa (é o coração da página)', () => {
  const pasta = copiaEstragada(null);
  fs.writeFileSync(path.join(pasta, 'contas.yml'), '# vazio\n');
  esperaErro(validarTudo(pasta), 'contas.yml', 'deveria ser um bloco');
});

test('config.yml: parecidos com perfil inexistente ou o próprio perfil', () => {
  const pasta = copiaEstragada('config.yml', 'parado_apos_horas:', 'parecidos:\n  giro-60: [giro-60, gir0-60]\nparado_apos_horas:');
  const erros = validarTudo(pasta);
  esperaErro(erros, 'config.yml', 'parecidos', 'giro-60', 'ele mesmo');
  esperaErro(erros, 'config.yml', 'parecidos', 'gir0-60');
});

test('config.yml: analise.modelo precisa ser um nome de modelo do Gemini', () => {
  const pasta = copiaEstragada('config.yml', 'parado_apos_horas:', 'analise:\n  modelo: chatgpt\nparado_apos_horas:');
  esperaErro(validarTudo(pasta), 'config.yml', 'analise', 'modelo', 'Gemini');
});

test('config.yml: vigia com campo errado e número inválido', () => {
  const pasta = copiaEstragada('config.yml', 'parado_apos_horas:', 'vigia:\n  sabia-nao: { estoque_hora: 24 }\n  giro-60: { sem_post_horas: -3 }\nparado_apos_horas:');
  const erros = validarTudo(pasta);
  esperaErro(erros, 'config.yml', 'vigia', 'sabia-nao', 'estoque_hora');
  esperaErro(erros, 'config.yml', 'vigia', 'giro-60', 'sem_post_horas');
});

test('config.yml: bot do Telegram vai sem @ e termina em "bot"', () => {
  const pasta = copiaEstragada('config.yml', 'parado_apos_horas:', 'parado_apos_horas:'); // base certa
  const arq = path.join(pasta, 'config.yml');
  const limpo = fs.readFileSync(arq, 'utf8').replace(/, bot: \w+/g, '');
  fs.writeFileSync(arq, limpo.replace(/(repo: igorsantanaadm-hub\/[\w-]+)/, '$1, bot: "@giro60bot"'));
  esperaErro(validarTudo(pasta), 'config.yml', 'robos', 'bot', 'sem @');
  fs.writeFileSync(arq, limpo.replace(/(repo: igorsantanaadm-hub\/[\w-]+)/, '$1, bot: giro60bot'));
  assert.deepStrictEqual(validarTudo(pasta), []);
});
