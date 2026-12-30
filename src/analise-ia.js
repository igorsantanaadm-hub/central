// 🤖 Análise da semana — camada 2, COM IA (aprovada pelo Igor em 10/12/2026).
// Uma vez por semana (workflow analise.yml, sábado de manhã): pega a análise sem IA de cada perfil (src/analise.js),
// manda um resumo para o Gemini e pede 3 sugestões práticas por perfil. Grava analises/AAAA-MM-DD.json,
// que o gerador mostra na aba Qualidade.
//
// É a ÚNICA parte da central que usa IA. Se o Gemini falhar, a página continua com a camada 1 (sem IA).
// Segredo: GEMINI_API_KEY (Google AI Studio, grátis, sem cartão). Vai no cabeçalho do pedido, nunca no endereço nem no registro.
// Modelos: config.yml → analise.modelo e analise.modelo_reserva.
//
// Uso (no Actions, depois de "node src/robos.js --so-metricas"):  node src/analise-ia.js

const fs = require('node:fs');
const path = require('node:path');
const D = require('./datas');
const R = require('./regras');
const { analisarTudo } = require('./analise');

const PASTA_ANALISES = path.join(__dirname, '..', 'analises');
const MODELO_PADRAO = 'gemini-3.6-flash';
const MAX_SUGESTOES = 3;
const MAX_TEXTO = 280; // tamanho máximo de cada sugestão e de cada "por quê" na página

const x2 = (r) => (Math.round(r * 10) / 10).toLocaleString('pt-BR') + '×';
const pct = (v) => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';

// "história" rende 4× (9 posts); "dia" rende 0,3× (13 posts) [SINAL FIRME] — outro = o que mudou junto, se mudou
const comparacao = (c, outro) => [c.melhor, c.pior].map(g => '"' + g.nome + '" rende ' + x2(g.razao) + ' o normal (' + g.n + ' posts)').join('; ') +
  (c.firme ? ' [SINAL FIRME]' : ' [PISTA]') + (c.junto ? ' [atenção: ' + outro + ' também muda entre os dois, a causa pode ser essa]' : '');

// Resumo em texto de um perfil, para o Gemini. Só números e títulos (nada de segredo: é o mesmo que a página mostra).
function resumoPerfil(id, ficha, a) {
  const l = ['## ' + (ficha.nome || id) + ' (id: ' + id + ')'];
  if (ficha.nicho) l.push('Nicho: ' + ficha.nicho);
  if (ficha.tom) l.push('Tom: ' + ficha.tom);
  if (ficha.horarios && ficha.horarios.length) l.push('Horários de publicação: ' + [].concat(ficha.horarios).join(', '));
  l.push('Posts nos últimos 7 dias (somando as redes): ' + a.postsSemana);
  if (a.tendencia.direcao) l.push('Tendência de 4 semanas: ' + a.tendencia.direcao + ' (' + pct(a.tendencia.variacao) + ')');
  for (const r of a.redes) {
    l.push('Rede ' + (R.REDE_NOME[r.rede] || r.rede) + ': ' + r.posts + ' posts e ' + r.vis + ' visualizações nos 7 dias' +
      (r.variacao !== null ? ' (' + pct(r.variacao) + ' contra os 7 anteriores)' : '') + (r.normal ? '; normal por post: ' + Math.round(r.normal) : ''));
  }
  const lista = (titulo, posts) => {
    if (!posts.length) return;
    l.push(titulo);
    for (const p of posts) l.push('- "' + p.titulo + '" (' + (R.REDE_NOME[p.rede] || p.rede) + ', ' + x2(p.razao) + ' o normal)');
  };
  lista('Foram MELHOR que o normal:', a.foiBem);
  lista('Foram PIOR que o normal:', a.foiMal);
  if (a.horarios) l.push('Horário: ' + comparacao(a.horarios, 'o formato'));
  if (a.dias) l.push('Dia da semana: ' + comparacao(a.dias));
  // radar de 60 dias: só os formatos e estouros que se repetem interessam para a próxima semana
  for (const f of a.radar || []) {
    const rede = R.REDE_NOME[f.rede] || f.rede;
    l.push('Radar de 60 dias, ' + rede + ': ' + f.estouros + ' de ' + f.posts + ' posts passaram de ' + Math.round(f.corte) + ' visualizações (3× o normal, que é ' + Math.round(f.normal) + ')' +
      (f.ritmo ? '; ritmo: ' + f.ritmo.nome + ' (10 mais novos: ' + Math.round(f.ritmo.novos) + '; 10 anteriores: ' + Math.round(f.ritmo.antes) + ')' : '') + '.');
    if (f.formato) l.push('- formato: ' + comparacao(f.formato, 'o horário'));
    if (f.tema) l.push('- tema: ' + comparacao(f.tema, 'o formato'));
    for (const p of f.top) l.push('- estouro: "' + p.titulo + '" (' + x2(p.razao) + ')');
  }
  for (const p of a.engajamento) l.push('Mais engajamento: "' + p.titulo + '" (' + (Math.round(p.engajamento * 1000) / 10).toLocaleString('pt-BR') + '% de curtidas/comentários/compartilhamentos sobre as visualizações)');
  return l.join('\n');
}

const SISTEMA = 'Você é um analista de redes sociais que ajuda o dono de vários perfis automáticos de vídeos curtos ' +
  '(feitos por robôs com IA) a melhorar. Ele tem pouca experiência e pouco tempo. Escreva em português do Brasil, simples e direto. ' +
  'Para CADA perfil do pedido, dê exatamente ' + MAX_SUGESTOES + ' sugestões práticas para a próxima semana, cada uma com uma ação concreta ' +
  '(o que mudar no tema, no título, no gancho, no horário, na duração ou na rede) e o "por quê" apoiado nos números do resumo. ' +
  'Não invente números nem fatos que não estão no resumo. Se os dados forem poucos, diga isso numa das sugestões e sugira o que observar. ' +
  'Só o que está marcado [SINAL FIRME] pode virar mudança. O que está marcado [PISTA] tem poucos posts: sugira um teste e diga que é teste. ' +
  'Com "ainda não dá para dizer", não afirme que o canal cresce nem que cai. ' +
  'Respeite o nicho e o tom de cada perfil. Nada de sugestões genéricas como "poste com constância" ou "use hashtags".';

// Monta o pedido. Só entram perfis com números. Devolve { pedido, perfis: [ids] } (perfis vazio = nada para pedir).
function montarPedido(dados, analises, data) {
  const ids = R.PERFIS.filter(p => analises[p] && analises[p].temDados);
  const blocos = ids.map(p => resumoPerfil(p, (dados.perfis && dados.perfis[p]) || {}, analises[p]));
  const pedido = 'Semana de ' + D.dataBR(D.somarDias(data, -6)) + ' a ' + D.dataBR(data) + '. ' +
    '"N×" = quantas vezes o post teve as visualizações normais do perfil naquela rede (normal = mediana dos últimos 30 dias).\n\n' +
    blocos.join('\n\n');
  return { pedido, perfis: ids };
}

// Formato da resposta (o Gemini devolve JSON nesse molde; tipos em maiúsculas, padrão da API do Gemini)
function esquema(ids) {
  return {
    type: 'OBJECT',
    properties: {
      perfis: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            perfil: { type: 'STRING', enum: ids },
            sugestoes: {
              type: 'ARRAY',
              items: { type: 'OBJECT', properties: { sugestao: { type: 'STRING' }, porque: { type: 'STRING' } }, required: ['sugestao', 'porque'] },
            },
          },
          required: ['perfil', 'sugestoes'],
        },
      },
    },
    required: ['perfis'],
  };
}

const limpar = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);

// Confere a resposta do Gemini e guarda só o que vale: perfis conhecidos, até 3 sugestões, textos curtos.
// Resposta que não dá para usar = erro (o workflow avisa no Telegram).
function interpretarResposta(texto, ids) {
  let j;
  try { j = JSON.parse(texto); } catch { throw new Error('o Gemini não devolveu um JSON válido'); }
  const out = {};
  for (const x of (j && Array.isArray(j.perfis) ? j.perfis : [])) {
    if (!x || !ids.includes(x.perfil) || out[x.perfil]) continue;
    const sugestoes = (Array.isArray(x.sugestoes) ? x.sugestoes : [])
      .map(s => ({ sugestao: limpar(s && s.sugestao), porque: limpar(s && s.porque) }))
      .filter(s => s.sugestao).slice(0, MAX_SUGESTOES);
    if (sugestoes.length) out[x.perfil] = { sugestoes };
  }
  if (!Object.keys(out).length) throw new Error('a resposta do Gemini veio sem nenhuma sugestão');
  return out;
}

// Pergunta ao Gemini. Tenta o modelo principal (até 3 vezes se estiver sobrecarregado) e depois o reserva.
// buscar e dormir podem ser trocados nos testes (sem internet).
async function perguntarGemini({ chave, modelos, sistema, pedido, schema, buscar = fetch, dormir = (ms) => new Promise(r => setTimeout(r, ms)) }) {
  if (!chave) throw new Error('falta o segredo GEMINI_API_KEY (Settings → Secrets and variables → Actions)');
  let ultimo = '';
  for (const modelo of modelos.filter(Boolean)) {
    for (let t = 1; t <= 3; t++) {
      let resp;
      try {
        resp = await buscar('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sistema }] },
            contents: [{ role: 'user', parts: [{ text: pedido }] }],
            generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
          }),
        });
      } catch (e) { ultimo = modelo + ': sem conexão (' + e.message + ')'; await dormir(20000 * t); continue; }
      if (resp.ok) {
        const j = await resp.json();
        const texto = (((j.candidates || [])[0] || {}).content || {}).parts;
        const junto = (texto || []).map(p => p.text || '').join('');
        if (junto) return { texto: junto, modelo };
        ultimo = modelo + ': resposta vazia';
        break;
      }
      ultimo = modelo + ': HTTP ' + resp.status;
      if (resp.status === 400 || resp.status === 403) {
        const corpo = (await resp.text()).slice(0, 200);
        if (/API key|API_KEY|PERMISSION_DENIED/i.test(corpo)) throw new Error(ultimo + ' → confira o segredo GEMINI_API_KEY');
        break;
      }
      if (resp.status === 404) { ultimo += ' (o modelo não existe mais: troque em config.yml → analise)'; break; }
      if ([429, 500, 502, 503, 504].includes(resp.status) && t < 3) { await dormir(30000 * t); continue; }
      break;
    }
  }
  throw new Error('o Gemini não respondeu (' + ultimo + ')');
}

// A análise com IA mais recente (analises/AAAA-MM-DD.json). null = nenhuma ainda.
function lerUltimaAnalise(pasta = PASTA_ANALISES) {
  let arquivos = [];
  try { arquivos = fs.readdirSync(pasta).filter(a => /^\d{4}-\d{2}-\d{2}\.json$/.test(a)).sort(); } catch { return null; }
  for (const a of arquivos.reverse()) {
    try { return JSON.parse(fs.readFileSync(path.join(pasta, a), 'utf8')); } catch { /* arquivo quebrado: tenta o anterior */ }
  }
  return null;
}

// Rodando direto (workflow analise.yml)
if (require.main === module) {
  (async () => {
    const { carregarDados } = require('./gerar');
    const { lerCacheMetricas } = require('./robos');
    const data = D.hojeSP();
    const dados = carregarDados();
    const metricas = lerCacheMetricas();
    if (!metricas || !metricas.perfis) throw new Error('sem cache/metricas.json (a leitura dos robôs falhou?)');
    const analises = analisarTudo(metricas.perfis, data);
    const { pedido, perfis } = montarPedido(dados, analises, data);
    if (!perfis.length) { console.log('Nenhum perfil com números: nada para analisar.'); return; }
    const cfg = (dados.config && dados.config.analise) || {};
    const r = await perguntarGemini({
      chave: process.env.GEMINI_API_KEY, modelos: [cfg.modelo || MODELO_PADRAO, cfg.modelo_reserva],
      sistema: SISTEMA, pedido, schema: esquema(perfis),
    });
    const saida = { data, gerado_em: new Date().toISOString(), modelo: r.modelo, perfis: interpretarResposta(r.texto, perfis) };
    fs.mkdirSync(PASTA_ANALISES, { recursive: true });
    fs.writeFileSync(path.join(PASTA_ANALISES, data + '.json'), JSON.stringify(saida, null, 2) + '\n');
    console.log('✅ Sugestões de ' + Object.keys(saida.perfis).length + ' perfis (' + r.modelo + ') em analises/' + data + '.json');
  })().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
}

module.exports = { resumoPerfil, montarPedido, esquema, interpretarResposta, perguntarGemini, lerUltimaAnalise, SISTEMA, PASTA_ANALISES };
