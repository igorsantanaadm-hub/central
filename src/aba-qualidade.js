// ⭐ Aba "Qualidade" = Análise da semana (pedido do Igor em 10/12/2026: "o que pode melhorar", olhando para trás).
// Para cada perfil com números:
//   🤖 Sugestões do Gemini   → 3 por perfil, escritas no sábado (analises/AAAA-MM-DD.json, src/analise-ia.js)
//   📈 Tendência e redes      → subindo/caindo em 4 semanas; cada rede nos 7 dias contra os 7 anteriores
//   ✅ Foi bem / ⚠️ Foi mal   → posts da semana mais acima e mais abaixo do normal do perfil
//   🎯 Radar de formatos      → em 60 dias, o que estoura (3×), o que fracassa e o que está cansando (src/radar.js)
//   🕐 Horário e dia          → quando o perfil rende mais e menos
//   💬 Engajamento            → posts que fizeram as pessoas reagir, não só assistir
// Tudo, menos as sugestões, é conta feita na hora (src/analise.js), sem IA.
// As notas manuais antigas (qualidade.yml) só aparecem se alguém escrever nelas.

const R = require('./regras');
const D = require('./datas');
const { esc } = require('./html');
const { nomePerfil } = require('./hoje');
const { avatar } = require('./aba-agendados');
const { fmt } = require('./aba-metricas');
const { analisarTudo } = require('./analise');

const vezes = (r) => (Math.round(r * 10) / 10).toLocaleString('pt-BR') + '×';
const pct = (v) => (v > 0 ? '+' : '') + Math.round(v * 100).toLocaleString('pt-BR') + '%';
const corVar = (v) => (v > 0.05 ? 'cor-verde' : v < -0.05 ? 'cor-vermelho' : '');
const SETA = { subindo: '📈 subindo', caindo: '📉 caindo', 'estável': '➡️ estável' };

// Lista de posts (foi bem / foi mal / engajamento)
function listaPosts(posts, extra) {
  return '<ul class="lista">' + posts.map(p => {
    const titulo = esc(p.titulo);
    return '<li><div class="linha-topo"><b>' + (p.link ? '<a href="' + esc(p.link) + '" target="_blank" rel="noopener">' + titulo + '</a>' : titulo) + '</b>' +
      '<span class="miudo">' + extra(p) + '</span></div>' +
      '<div class="miudo">' + esc(R.REDE_NOME[p.rede] || p.rede) + ' · ' + esc(D.dataBR(p.dia)) + ' · 👁️ ' + fmt(p.visualizacoes) + '</div></li>';
  }).join('') + '</ul>';
}

// "história rende 4× (9 posts); dia rende 0,3× (13 posts). ✅ sinal firme" — outro = o que mudou junto
function comparacao(nome, c, outro) {
  const g = (x) => '<b>' + esc(x.nome) + '</b> rende ' + vezes(x.razao) + ' (' + x.n + ' posts)';
  return nome + ': ' + g(c.melhor) + '; ' + g(c.pior) + '. ' + (c.firme ? '<span class="cor-verde">✅ sinal firme</span>' : '<span class="miudo">🔎 pista</span>') +
    (c.junto ? '<span class="miudo"> · ' + outro + ' também muda entre os dois: a causa pode ser essa</span>' : '');
}

// Radar de uma rede: quantos estouros de quantos posts, ritmo, formato e tema que rendem mais e menos
const RITMO = { crescendo: '<span class="cor-verde">📈 crescendo</span>', cansando: '<span class="cor-vermelho">📉 cansando</span>' };
function cartaoRadar(f) {
  const linhas = ['<b>' + f.estouros + ' de ' + f.posts + '</b> posts estouraram (' + fmt(Math.ceil(f.corte)) + ' visualizações ou mais; o normal é ' + fmt(Math.round(f.normal)) + ')'];
  if (f.ritmo) linhas.push('Ritmo: ' + (RITMO[f.ritmo.nome] || esc(f.ritmo.nome)) + ' (10 mais novos: ' + fmt(Math.round(f.ritmo.novos)) + '; 10 anteriores: ' + fmt(Math.round(f.ritmo.antes)) + ')');
  if (f.formato) linhas.push(comparacao('Formato', f.formato, 'o horário'));
  if (f.tema) linhas.push(comparacao('Tema', f.tema, 'o formato'));
  return '<p style="margin:.4rem 0 .2rem"><b>' + esc(R.REDE_NOME[f.rede] || f.rede) + '</b><br>' + linhas.join('<br>') + '</p>' +
    (f.top.length ? listaPosts(f.top, p => '<span class="cor-verde">' + vezes(p.razao) + '</span>') : '');
}

// Cartão de um perfil
function cartaoPerfil(dados, id, a, ia, aberto) {
  const partes = [];

  if (ia && ia.sugestoes && ia.sugestoes.length) {
    partes.push('<h3>🤖 Sugestões para a semana</h3><ol class="sugestoes">' + ia.sugestoes.map(s =>
      '<li><b>' + esc(s.sugestao) + '</b>' + (s.porque ? '<div class="miudo">por quê: ' + esc(s.porque) + '</div>' : '') + '</li>').join('') + '</ol>');
  }

  const t = a.tendencia;
  const redes = a.redes.map(r => '<li><div class="linha-topo"><b>' + esc(R.REDE_NOME[r.rede] || r.rede) + '</b>' +
    '<span class="' + (r.variacao === null ? 'miudo' : corVar(r.variacao)) + '">' + (r.variacao === null ? 'sem comparação' : pct(r.variacao)) + '</span></div>' +
    '<div class="miudo">' + r.posts + (r.posts === 1 ? ' post' : ' posts') + ' · 👁️ ' + fmt(r.vis) + ' (antes: ' + fmt(r.visAntes) + ')' +
    (r.normal ? ' · normal por post: ' + fmt(r.normal) : '') + '</div></li>').join('');
  partes.push('<h3>📈 Como está indo</h3><p style="margin:0 0 .4rem">' +
    (t.direcao ? 'Últimas 2 semanas contra as 2 anteriores: <b class="' + corVar(t.variacao) + '">' + SETA[t.direcao] + ' (' + pct(t.variacao) + ')</b>'
      : '<span class="miudo">Tendência: ainda sem 4 semanas de números.</span>') + '</p>' +
    (redes ? '<ul class="lista">' + redes + '</ul>' : ''));

  if (a.foiBem.length) partes.push('<h3>✅ Foi bem (acima do normal)</h3>' + listaPosts(a.foiBem, p => '<span class="cor-verde">' + vezes(p.razao) + '</span>'));
  if (a.foiMal.length) partes.push('<h3>⚠️ Foi mal (abaixo do normal)</h3>' + listaPosts(a.foiMal, p => '<span class="cor-vermelho">' + vezes(p.razao) + '</span>'));

  if ((a.radar || []).length) partes.push('<h3>🎯 Radar de formatos</h3>' + a.radar.map(cartaoRadar).join('') +
    '<p class="miudo" style="margin:.2rem 0 0">Últimos 60 dias, posts com 7 dias ou mais. Estouro = 3× o normal. 🔎 Pista = poucos posts ou diferença que pode ser sorte: serve para testar, não para mudar.</p>');

  const quando = [];
  if (a.horarios) quando.push(comparacao('Horário', a.horarios, 'o formato'));
  if (a.dias) quando.push(comparacao('Dia', a.dias));
  if (quando.length) partes.push('<h3>🕐 Quando rende mais</h3><p style="margin:0">' + quando.join('<br>') + '</p><p class="miudo" style="margin:.2rem 0 0">Últimos 30 dias; horário aproximado.</p>');

  if (a.engajamento.length) {
    partes.push('<h3>💬 Mais engajamento</h3>' + listaPosts(a.engajamento, p => (Math.round(p.engajamento * 1000) / 10).toLocaleString('pt-BR') + '%'));
  }

  return '<details class="cartao perfil"' + (aberto ? ' open' : '') + '><summary>' + avatar(dados, id) + '<b>' + esc(nomePerfil(dados, id)) + '</b>' +
    ' <span class="miudo">· ' + a.postsSemana + (a.postsSemana === 1 ? ' post' : ' posts') + ' na semana</span></summary><div class="corpo">' + partes.join('') + '</div></details>';
}

// Notas manuais antigas (qualidade.yml): o mesmo de antes, só aparece se houver alguma
function notasManuais(dados) {
  const regs = (dados.qualidade || []).slice().sort((a, b) => b.data.localeCompare(a.data));
  if (!regs.length) return '';
  const curto = { gancho: 'Gan.', legenda: 'Leg.', audio: 'Áudio', imagem: 'Img.', fonte: 'Fonte', variacao: 'Var.' };
  const itens = regs.slice(0, 15).map(q => '<li' + (q.erro_factual ? ' class="cor-vermelho"' : '') + '><div class="linha-topo"><b>' + esc(q.video) + '</b><span class="miudo">' +
    esc(D.dataBR(q.data)) + ' · ' + esc(nomePerfil(dados, q.perfil)) + '</span></div>' +
    '<div class="miudo">' + R.CRITERIOS.map(c => curto[c] + ' ' + q.notas[c]).join(' · ') + (q.erro_factual ? ' · ERRO FACTUAL' : '') + '</div>' +
    (q.observacao ? '<div class="miudo">' + esc(q.observacao) + '</div>' : '') + '</li>').join('');
  return '<details class="cartao"><summary><b>Notas manuais (qualidade.yml)</b></summary><ul class="lista">' + itens + '</ul></details>';
}

// dados.analiseIA = última analises/*.json (ou null); metricas = cache/metricas.json (ou null)
function abaQualidade(dados, metricas, data, perfilDoDia) {
  const cab = '<div class="cab-aba"><h1>Análise da semana</h1><div></div></div>';
  if (!metricas || !metricas.perfis) {
    return '<section class="aba" id="qualidade">' + cab +
      '<div class="aviso amarelo">Os números dos robôs ainda não foram lidos, então não há análise. Isso acontece quando a leitura dos robôs falha.</div>' +
      notasManuais(dados) + '</section>';
  }
  const analises = analisarTudo(metricas.perfis, data);
  const ia = dados.analiseIA || null;
  const comDados = R.PERFIS.filter(p => analises[p] && analises[p].temDados);
  const semDados = R.PERFIS.filter(p => !comDados.includes(p)).map(p => nomePerfil(dados, p));

  // sobre as sugestões: de quando são (velhas = mais de 10 dias)
  let sobreIA;
  if (!ia) sobreIA = '<div class="aviso amarelo">🤖 Ainda não há sugestões do Gemini: elas são escritas todo sábado de manhã.</div>';
  else {
    const dias = D.diasEntre(ia.data, data);
    sobreIA = '<p class="miudo">🤖 Sugestões escritas pelo Gemini em ' + esc(D.dataBR(ia.data, true)) + (dias > 10 ? ' <span class="cor-amarelo">(há ' + dias + ' dias: a deste sábado não saiu)</span>' : '') +
      '. São ideias para testar, não ordens: o Gemini pode errar. O resto da página é conta, sem IA.</p>';
  }

  // perfil do dia aberto; se ele não tiver números, o 1º com números
  const abrir = comDados.includes(perfilDoDia) ? perfilDoDia : comDados[0];
  const cartoes = comDados.map(p => cartaoPerfil(dados, p, analises[p], ia && ia.perfis && ia.perfis[p], p === abrir)).join('');

  return '<section class="aba" id="qualidade">' + cab + sobreIA +
    (cartoes || '<p class="miudo">Nenhum perfil com números ainda.</p>') +
    (semDados.length ? '<p class="miudo">Sem números ainda (o robô não coleta ou começou agora): ' + esc(semDados.join(', ')) + '.</p>' : '') +
    '<p class="miudo">"2×" = o dobro das visualizações normais do perfil naquela rede (normal = o post do meio dos últimos 30 dias). ' +
    'Posts com menos de 2 dias ainda não são julgados.</p>' +
    notasManuais(dados) + '</section>';
}

module.exports = { abaQualidade };
