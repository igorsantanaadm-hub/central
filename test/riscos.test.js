// Testes da vigia de riscos (sem internet: posts e cotas de mentira).
// Caso real que motivou (05–09/12/2026): o Sabia ia ficar sem vídeo porque a cota de imagens da Cloudflare acabou,
// e a aba Robôs mostrava tudo verde.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { calcularRiscos, riscosDePosts, riscosDeCotas, contasCompartilhadas, semSegredo } = require('../src/riscos');
const { abaRobos } = require('../src/aba-robos');
const { alertasRobos } = require('../src/manha');
const { textoAlerta } = require('../src/avisar-riscos');
const { carregarDados } = require('../src/gerar');

const AGORA = '2026-12-08T20:00:00.000Z'; // 08/12 17h de Brasília
const post = (quando, estado) => ({ id: quando, titulo: 'x', quando, estado });
const saudeOk = { ok: true, estado: 'ok', workflows: [], repo: 'dono/robo' };

test('estoque: Sabia com vídeo agendado só até amanhã 19h (menos de 24 h) = 🔴 vai ficar sem vídeo', () => {
  const { riscos, info } = riscosDePosts('sabia-nao', [post('2026-12-09T22:00:00Z', 'agendado'), post('2026-12-08T15:00:00Z', 'no_ar')], { estoque_horas: 30 }, AGORA);
  assert.strictEqual(info.garantido_ate, '2026-12-09T22:00:00Z');
  assert.strictEqual(riscos.length, 1);
  assert.strictEqual(riscos[0].nivel, 'vermelho');
  assert.match(riscos[0].texto, /só até qua 09\/12 19:00 \(26 h\): vai ficar sem vídeo/);
});

test('estoque: entre 1× e 2× o limite = 🟠; folga grande = nada; nenhum agendado = 🔴', () => {
  const regra = { estoque_horas: 24 };
  assert.strictEqual(riscosDePosts('s', [post('2026-12-10T08:00:00Z', 'agendado')], regra, AGORA).riscos[0].nivel, 'amarelo'); // 36 h
  assert.strictEqual(riscosDePosts('s', [post('2026-12-12T08:00:00Z', 'agendado')], regra, AGORA).riscos.length, 0);
  const vazio = riscosDePosts('s', [post('2026-12-07T15:00:00Z', 'no_ar')], regra, AGORA).riscos;
  assert.strictEqual(vazio[0].nivel, 'vermelho');
  assert.match(vazio[0].texto, /nenhum vídeo agendado/);
});

test('silêncio: perfil do dia a dia sem post há mais de sem_post_horas = 🔴', () => {
  const regra = { sem_post_horas: 16 };
  const r = riscosDePosts('giro-60', [post('2026-12-07T21:30:00Z', 'no_ar'), post('2026-12-08T21:30:00Z', 'agendado')], regra, AGORA).riscos;
  assert.strictEqual(r.length, 1);
  assert.match(r[0].texto, /nenhum post há 23 h/);
  assert.strictEqual(riscosDePosts('giro-60', [post('2026-12-08T10:30:00Z', 'no_ar')], regra, AGORA).riscos.length, 0);
});

test('cotas: arquivo antigo do Sabia (cota esgotada nas últimas 24 h) = 🔴; mais velho = nada', () => {
  const r = riscosDeCotas('sabia-nao', { imagens: { esgotada_em: '2026-12-08T12:12:21Z' } }, AGORA);
  assert.strictEqual(r[0].nivel, 'vermelho');
  assert.match(r[0].texto, /cota de imagens \(Cloudflare\) esgotada/);
  assert.strictEqual(riscosDeCotas('sabia-nao', { imagens: { esgotada_em: '2026-12-06T12:00:00Z' } }, AGORA).length, 0);
});

test('cotas: arquivo padrão (esgotada, 80%, já voltou, falhas seguidas, arquivo parado)', () => {
  const padrao = {
    atualizado_em: '2026-12-08T19:00:00Z',
    cotas: [
      { nome: 'Imagens (Cloudflare)', usado: 10000, limite: 10000, zera_em: '2026-12-09T00:00:00Z', conta: 'cf-sabia' },
      { nome: 'Gemini', usado: 850, limite: 1000, conta: 'google' },
      { nome: 'Voz', usado: 9, limite: 10, zera_em: '2026-12-08T10:00:00Z', conta: 'google' }, // já zerou
    ],
    producao: { falhas_seguidas: 3, ultimo_erro: 'HTTP 429 chave AIzaSyD1234567890abcdef no log' },
  };
  const r = riscosDeCotas('sabia-nao', { padrao }, AGORA);
  assert.deepStrictEqual(r.map(x => x.nivel), ['vermelho', 'amarelo', 'vermelho']);
  assert.match(r[0].texto, /cota esgotada: Imagens \(Cloudflare\) \(volta/);
  assert.match(r[1].texto, /Gemini: 85% da cota/);
  assert.match(r[2].texto, /3 produções seguidas falharam/);
  assert.ok(!r[2].texto.includes('AIza'), 'nada com cara de chave vai para a página');
  const parado = riscosDeCotas('sabia-nao', { padrao: { ...padrao, atualizado_em: '2026-12-05T10:00:00Z' } }, AGORA);
  assert.deepStrictEqual(parado.map(x => x.nivel), ['amarelo']);
  assert.match(parado[0].texto, /não atualiza as cotas/);
});

test('contas compartilhadas e texto sem segredo', () => {
  const cota = (conta) => ({ cotas: { padrao: { cotas: [{ nome: 'Imagens', conta }] } } });
  assert.deepStrictEqual(contasCompartilhadas({ 'giro-60': cota('cf-geral'), varzeiro: cota('cf-geral'), 'sabia-nao': cota('cf-sabia') }),
    { 'cf-geral · Imagens': ['giro-60', 'varzeiro'] });
  assert.strictEqual(semSegredo('token ghp_abcdefghijklmnop e fulano@exemplo.com'), 'token [oculto] e [oculto]');
});

function leituraDeMentira() {
  return {
    lido_em: AGORA,
    robos: {
      'sabia-nao': { ok: true, posts: [post('2026-12-09T22:00:00Z', 'agendado')], saude: saudeOk, cotas: { imagens: { esgotada_em: '2026-12-08T12:00:00Z' } } },
      'giro-60': { ok: true, posts: [post('2026-12-08T10:30:00Z', 'no_ar')], saude: saudeOk, cotas: null },
    },
  };
}

test('tudo junto: 🔴 primeiro; aba Robôs mostra o cartão de riscos mesmo com o robô "verde"', () => {
  const dados = carregarDados(path.join(__dirname, 'fixos', 'dados'));
  dados.config.vigia = { 'sabia-nao': { estoque_horas: 24 }, 'giro-60': { sem_post_horas: 16 } };
  const v = calcularRiscos(dados, leituraDeMentira(), AGORA);
  assert.ok(v.riscos.length >= 1 && v.riscos[0].nivel === 'vermelho');
  assert.strictEqual(v.porPerfil['giro-60'].ultimo_post, '2026-12-08T10:30:00Z');
  const html = abaRobos(dados, leituraDeMentira(), '2026-12-08');
  assert.ok(html.includes('🚨 Riscos'));
  assert.ok(html.includes('cota de imagens (Cloudflare) esgotada'));
  assert.ok(html.includes('agendado até'));
  // mensagem da manhã leva os riscos
  assert.ok(alertasRobos(dados, leituraDeMentira(), '2026-12-08').some(l => l.startsWith('🔴 ') && l.includes('cota de imagens')));
});

test('alerta da tarde: só manda com 🔴', () => {
  const t = textoAlerta([{ perfil: 'sabia-nao', nivel: 'vermelho', texto: 'vai ficar sem vídeo' }, { perfil: 'giro-60', nivel: 'amarelo', texto: 'x' }],
    { 'sabia-nao': 'Sabia Não?' }, 'https://exemplo/');
  assert.match(t, /🔴 Sabia Não\?: vai ficar sem vídeo/);
  assert.ok(!t.includes('giro-60'));
  assert.strictEqual(textoAlerta([{ perfil: 'x', nivel: 'amarelo', texto: 'x' }], {}, ''), '');
});
