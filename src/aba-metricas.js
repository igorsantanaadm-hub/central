// 📊 Aba "Métricas" (aprovada pelo Igor em 04/12/2026). Mostra os números que cada robô já coleta:
//   1. Coleta por robô     → o que cada robô coleta, de quais redes, e quando foi a última vez
//   2. Seguidores          → por perfil e rede, com a mudança na semana (cada robô grava dados/seguidores.jsonl)
//   3. Comparação          → últimos 7 dias, perfil ao lado de perfil (visualizações, curtidas, comentários…)
//   4. Por semana          → visualizações das últimas 8 semanas, em barrinhas
//   5. Melhores da semana  → os 3 posts com mais visualizações de cada perfil nos últimos 7 dias
//   6. Ideias cruzadas     → post muito acima do normal vira sugestão de tema para os perfis parecidos (10/12/2026)
// Por rede (pedido do Igor em 07/12/2026, opções 1 e 2 da conversa):
//   - botões de rede no topo (Todas · YouTube · Instagram · TikTok · Facebook · X): cada botão mostra os
//     cartões só com os números daquela rede (a página já vem com todas as vistas; o navegador só troca);
//   - tabela "Perfil × rede" na vista Todas: visualizações dos últimos 7 dias de cada perfil em cada rede.
// Os dados vêm de cache/metricas.json (gravado por src/robos.js com src/metricas.js).
// "Semana" de um post = a semana em que ele SAIU (os números dele continuam crescendo depois).

const R = require('./regras');
const D = require('./datas');
const { esc } = require('./html');
const { nomePerfil } = require('./hoje');
const { avatar } = require('./aba-agendados');
const { NUMEROS } = require('./metricas');
const { ideiasCruzadas, VEZES, DIAS_DESTAQUE } = require('./ideias');

// link do lápis do config.yml (mesmo endereço de src/pagina.js; repetido aqui para não criar um require circular)
const linkConfig = 'https://github.com/igorsantanaadm-hub/central/edit/main/dados/config.yml';

const SEMANAS = 8;
// redes que ganham botão e coluna, nesta ordem (as 5 redes em que os perfis publicam)
const REDES_METRICAS = ['youtube', 'instagram', 'tiktok', 'facebook', 'x'];
const NOME_NUM = {
  visualizacoes: 'Visualiz.', alcance: 'Alcance', curtidas: 'Curtidas', comentarios: 'Coment.',
  compartilhamentos: 'Compart.', salvamentos: 'Salvos',
};

// 1234 → "1.234"; 15300 → "15,3 mil"; null → "–"
function fmt(n) {
  if (n === null || n === undefined) return '–';
  if (Math.abs(n) >= 10000) return (Math.round(n / 100) / 10).toLocaleString('pt-BR') + ' mil';
  return Math.round(n).toLocaleString('pt-BR');
}
const pct = (x) => (x === null ? '–' : (Math.round(x * 1000) / 10).toLocaleString('pt-BR') + '%');

// Soma de um número numa lista de posts. null se nenhum post tem esse número (diferente de "0").
function soma(posts, campo) {
  const v = posts.map(p => p[campo]).filter(x => typeof x === 'number');
  return v.length ? v.reduce((s, x) => s + x, 0) : null;
}

// Engajamento = (curtidas + comentários + compartilhamentos + salvamentos) ÷ visualizações
function engajamento(posts) {
  const vis = soma(posts, 'visualizacoes');
  if (!vis) return null;
  const acoes = ['curtidas', 'comentarios', 'compartilhamentos', 'salvamentos'].map(c => soma(posts, c) || 0).reduce((s, x) => s + x, 0);
  return acoes / vis;
}

// Posts que saíram entre dois dias (inclusive), pelo horário de Brasília
const entre = (posts, de, ate) => posts.filter(p => p.publicado && D.diaDoInstante(p.publicado) >= de && D.diaDoInstante(p.publicado) <= ate);

function quandoColeta(iso, data) {
  if (!iso) return '';
  const dia = D.diaDoInstante(iso);
  return (dia === data ? 'hoje' : dia === D.somarDias(data, -1) ? 'ontem' : D.dataBR(dia)) + ' ' + D.horaDoInstante(iso);
}

const nomesRedes = (redes) => redes.map(r => R.REDE_NOME[r] || r).join(', ');

// ------------------------------------------------------------------ 1. coleta por robô
function cartaoColeta(dados, perfis, data) {
  const linhas = R.PERFIS.map(p => {
    const m = perfis[p];
    let texto, cor;
    if (!m || !m.coleta) { texto = 'o robô ainda não coleta métricas'; cor = 'cinza'; }
    else if (!m.ok) { texto = 'não deu para ler: ' + m.erro; cor = 'vermelho'; }
    else if (!m.posts.length) { texto = 'coleta ligada, mas ainda sem números' + (m.ultima_coleta ? ' (última tentativa: ' + quandoColeta(m.ultima_coleta, data) + ')' : ''); cor = 'amarelo'; }
    else { texto = nomesRedes(m.redes) + ' · ' + m.posts.length + ' posts · última coleta: ' + quandoColeta(m.ultima_coleta, data); cor = 'verde'; }
    return '<li><div class="linha-topo"><b>' + avatar(dados, p) + esc(nomePerfil(dados, p)) + '</b>' +
      '<span class="cor-' + cor + '">' + (cor === 'verde' ? '●' : cor === 'cinza' ? '○' : '⚠️') + '</span></div>' +
      '<div class="miudo">' + esc(texto) + '</div></li>';
  }).join('');
  return '<div class="cartao"><h2>Coleta de cada robô</h2><ul class="lista">' + linhas + '</ul>' +
    '<p class="miudo" style="margin:.4rem 0 0">Quem coleta é o robô de cada perfil (a central só lê). Redes que faltam aqui não estão sendo coletadas.</p></div>';
}

// ------------------------------------------------------------------ 2. seguidores
function cartaoSeguidores(dados, perfis, data) {
  const linhas = [];
  for (const p of R.PERFIS) {
    const pontos = (perfis[p] && perfis[p].seguidores) || [];
    for (const rede of [...new Set(pontos.map(x => x.rede))]) {
      const da = pontos.filter(x => x.rede === rede).sort((a, b) => a.dia.localeCompare(b.dia));
      const ult = da[da.length - 1];
      // compara com o ponto mais recente que tenha 7 dias ou mais; sem ele, com o mais antigo
      const ref = da.filter(x => D.diasEntre(x.dia, ult.dia) >= 7).pop() || (da.length > 1 ? da[0] : null);
      const dif = ref ? ult.n - ref.n : null;
      const difTxt = dif === null ? '<span class="miudo">–</span>'
        : '<span class="' + (dif > 0 ? 'cor-verde' : dif < 0 ? 'cor-vermelho' : 'miudo') + '">' + (dif > 0 ? '+' : '') + fmt(dif) + '</span>' +
          ' <span class="miudo">desde ' + esc(D.dataBR(ref.dia)) + '</span>';
      linhas.push('<tr><td>' + avatar(dados, p) + esc(nomePerfil(dados, p)) + '</td><td>' + esc(R.REDE_NOME[rede] || rede) + '</td>' +
        '<td class="num"><b>' + fmt(ult.n) + '</b></td><td>' + difTxt + '</td></tr>');
    }
  }
  const sem = R.PERFIS.filter(p => !((perfis[p] && perfis[p].seguidores) || []).length).map(p => nomePerfil(dados, p));
  return '<div class="cartao"><h2>Seguidores</h2>' +
    (linhas.length ? '<div class="grade-wrap"><table class="metricas"><tr><th>Perfil</th><th>Rede</th><th class="num">Seguidores</th><th>Na semana</th></tr>' + linhas.join('') + '</table></div>' : '') +
    (sem.length ? '<p class="miudo" style="margin:.4rem 0 0">Sem número de seguidores (o robô não grava): ' + esc(sem.join(', ')) + '.</p>' : '') + '</div>';
}

// Comparação escrita (sem precisar passar o mouse): "▲ +18%" e, embaixo, quanto foi nos 7 dias anteriores
function variacaoHtml(vis, visAntes) {
  let seta = '';
  if (vis !== null && visAntes) {
    const variacao = Math.round((vis - visAntes) / visAntes * 100) || 0; // || 0: nunca "-0%"
    const cor = variacao > 0 ? 'cor-verde' : variacao < 0 ? 'cor-vermelho' : '';
    seta = '<div class="variacao ' + cor + '">' + (variacao > 0 ? '▲ +' : variacao < 0 ? '▼ ' : '= ') + variacao.toLocaleString('pt-BR') + '%</div>';
  }
  if (vis !== null) seta += '<div class="antes">antes: ' + fmt(visAntes) + '</div>';
  return seta;
}

// ------------------------------------------------------------------ 3. comparação (últimos 7 dias)
// separarRede: false na vista de uma rede só (o "Separado por rede" repetiria a mesma tabela)
function cartaoComparacao(dados, perfis, data, separarRede = true) {
  const de = D.somarDias(data, -6), antesDe = D.somarDias(data, -13), antesAte = D.somarDias(data, -7);
  const comDados = R.PERFIS.filter(p => perfis[p] && perfis[p].posts && perfis[p].posts.length);
  if (!comDados.length) return '';
  const linha = (rotulo, posts, anteriores) => {
    const vis = soma(posts, 'visualizacoes'), visAntes = soma(anteriores, 'visualizacoes');
    const seta = variacaoHtml(vis, visAntes);
    const media = vis !== null && posts.length ? vis / posts.length : null;
    return '<tr><td>' + rotulo + '</td><td class="num">' + posts.length + '</td><td class="num"><b>' + fmt(vis) + '</b>' + seta + '</td>' +
      '<td class="num">' + fmt(media) + '</td>' +
      NUMEROS.filter(n => n !== 'visualizacoes').map(n => '<td class="num">' + fmt(soma(posts, n)) + '</td>').join('') +
      '<td class="num">' + pct(engajamento(posts)) + '</td></tr>';
  };
  const cab = '<tr><th>Perfil</th><th class="num">Posts</th><th class="num">Visualiz.</th><th class="num">Média/post</th>' +
    NUMEROS.filter(n => n !== 'visualizacoes').map(n => '<th class="num">' + NOME_NUM[n] + '</th>').join('') + '<th class="num">Engaj.</th></tr>';
  const linhas = comDados.map(p => {
    const todos = perfis[p].posts;
    return linha(avatar(dados, p) + esc(nomePerfil(dados, p)), entre(todos, de, data), entre(todos, antesDe, antesAte));
  }).join('');
  // a mesma conta, separada por rede (abre e fecha)
  const porRede = comDados.map(p => {
    const todos = perfis[p].posts;
    return perfis[p].redes.map(r => linha(esc(nomePerfil(dados, p)) + ' · ' + esc(R.REDE_NOME[r] || r),
      entre(todos.filter(x => x.rede === r), de, data), entre(todos.filter(x => x.rede === r), antesDe, antesAte))).join('');
  }).join('');
  return '<div class="cartao"><h2><span>Comparação: últimos 7 dias</span><span class="min">' + esc(D.dataBR(de)) + ' a ' + esc(D.dataBR(data)) + '</span></h2>' +
    '<div class="grade-wrap"><table class="metricas">' + cab + linhas + '</table></div>' +
    (separarRede ? '<details style="margin-top:.5rem"><summary class="miudo"><b>Separado por rede</b></summary><div class="grade-wrap"><table class="metricas">' + cab + porRede + '</table></div></details>' : '') +
    '<p class="miudo" style="margin:.4rem 0 0">Posts que saíram nesses 7 dias, com os números de hoje. ▲▼ % = visualizações contra os 7 dias anteriores ("antes"). ' +
    'Engaj. = (curtidas + comentários + compartilhamentos + salvos) ÷ visualizações. – = a rede não informa esse número.</p></div>';
}

// ------------------------------------------------------------------ 4. visualizações por semana
function cartaoSemanas(dados, perfis, data) {
  const seg = D.segundaDaSemana(data);
  const semanas = Array.from({ length: SEMANAS }, (_, i) => D.somarDias(seg, -7 * (SEMANAS - 1 - i)));
  const blocos = R.PERFIS.filter(p => perfis[p] && perfis[p].posts && perfis[p].posts.length).map(p => {
    const todos = perfis[p].posts;
    const valores = semanas.map(s => soma(entre(todos, s, D.somarDias(s, 6)), 'visualizacoes'));
    const max = Math.max(1, ...valores.map(v => v || 0));
    const barras = semanas.map((s, i) => {
      const v = valores[i];
      const altura = v ? Math.max(4, Math.round(v / max * 100)) : 0;
      return '<div class="barra-sem" title="semana de ' + esc(D.dataBR(s)) + ': ' + fmt(v) + ' visualizações">' +
        '<div class="valor">' + (v ? fmt(v) : '') + '</div><div class="area"><div class="coluna" style="height:' + altura + '%"></div></div>' +
        '<div class="rotulo">' + esc(D.dataBR(s)) + '</div></div>';
    }).join('');
    return '<div class="semanas-perfil"><div class="miudo"><b>' + avatar(dados, p) + esc(nomePerfil(dados, p)) + '</b></div>' +
      '<div class="barras-sem">' + barras + '</div></div>';
  }).join('');
  if (!blocos) return '';
  return '<div class="cartao"><h2>Visualizações por semana</h2>' + blocos +
    '<p class="miudo" style="margin:.4rem 0 0">Soma das visualizações dos posts que saíram em cada semana (segunda a domingo), em todas as redes coletadas.</p></div>';
}

// ------------------------------------------------------------------ 5. melhores da semana
function cartaoMelhores(dados, perfis, data) {
  const de = D.somarDias(data, -6);
  const blocos = R.PERFIS.map(p => {
    const posts = entre((perfis[p] && perfis[p].posts) || [], de, data)
      .filter(x => typeof x.visualizacoes === 'number' || typeof x.alcance === 'number')
      .sort((a, b) => (b.visualizacoes ?? b.alcance ?? 0) - (a.visualizacoes ?? a.alcance ?? 0)).slice(0, 3);
    if (!posts.length) return '';
    return '<h3>' + avatar(dados, p) + esc(nomePerfil(dados, p)) + '</h3><ol class="melhores">' + posts.map(x => {
      const titulo = esc(x.titulo || x.id);
      return '<li><div class="linha-topo"><b>' + (x.link ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener">' + titulo + '</a>' : titulo) + '</b>' +
        '<span class="miudo">' + esc(R.REDE_NOME[x.rede] || x.rede) + ' · ' + esc(D.dataBR(D.diaDoInstante(x.publicado))) + '</span></div>' +
        '<div class="miudo">👁️ ' + fmt(x.visualizacoes) + ' · ❤️ ' + fmt(x.curtidas) + ' · 💬 ' + fmt(x.comentarios) + ' · 🔁 ' + fmt(x.compartilhamentos) +
        (x.salvamentos !== null ? ' · 🔖 ' + fmt(x.salvamentos) : '') + (x.alcance !== null ? ' · alcance ' + fmt(x.alcance) : '') + '</div></li>';
    }).join('') + '</ol>';
  }).join('');
  if (!blocos) return '';
  return '<div class="cartao"><h2>Melhores da semana</h2>' + blocos +
    '<p class="miudo" style="margin:.4rem 0 0">Os 3 posts com mais visualizações de cada perfil entre os que saíram nos últimos 7 dias (cada rede conta separado).</p></div>';
}

// ------------------------------------------------------------------ 6. ideias cruzadas (10/12/2026)
// Post que foi muito acima do normal do perfil → sugestão de tema para os perfis parecidos (src/ideias.js)
function cartaoIdeias(dados, perfis, data) {
  const parecidos = (dados.config && dados.config.parecidos) || {};
  const ideias = ideiasCruzadas(perfis, parecidos, data);
  const vezesTxt = (v) => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + '×';
  const itens = ideias.map(x => {
    const titulo = esc(x.titulo || x.id);
    return '<li><div class="linha-topo"><b>' + (x.link ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener">' + titulo + '</a>' : titulo) + '</b>' +
      '<span class="cor-verde">' + vezesTxt(x.vezes) + '</span></div>' +
      '<div class="miudo">' + avatar(dados, x.perfil) + esc(nomePerfil(dados, x.perfil)) + ' · ' + esc(R.REDE_NOME[x.rede] || x.rede) + ' · ' +
      esc(D.dataBR(D.diaDoInstante(x.publicado))) + ' · 👁️ ' + fmt(x.visualizacoes) + ' (o normal é ' + fmt(x.normal) + ')</div>' +
      '<div>➡️ tente o tema em: <b>' + esc(x.para.map(p => nomePerfil(dados, p)).join(', ')) + '</b></div></li>';
  }).join('');
  return '<div class="cartao"><h2>💡 Ideias cruzadas</h2>' +
    (itens ? '<ul class="lista">' + itens + '</ul>'
      : '<p class="miudo">Nenhum post passou de ' + VEZES + '× o normal do perfil nos últimos ' + DIAS_DESTAQUE + ' dias.</p>') +
    '<p class="miudo" style="margin:.4rem 0 0">Posts dos últimos ' + DIAS_DESTAQUE + ' dias com pelo menos ' + VEZES + '× as visualizações normais do perfil naquela rede ' +
    '(normal = o post do meio dos últimos 30 dias). O tema que funcionou num perfil pode funcionar nos parecidos. ' +
    'Quem é parecido com quem: <a href="' + esc(linkConfig) + '" target="_blank" rel="noopener">parecidos no config.yml</a>.</p></div>';
}

// ------------------------------------------------------------------ por rede
// Os mesmos perfis, só com os posts e os seguidores de uma rede
function soRede(perfis, rede) {
  const out = {};
  for (const [p, m] of Object.entries(perfis || {})) {
    out[p] = Object.assign({}, m, {
      posts: (m.posts || []).filter(x => x.rede === rede),
      redes: (m.redes || []).filter(r => r === rede),
      seguidores: (m.seguidores || []).filter(x => x.rede === rede),
    });
  }
  return out;
}

// Redes que têm algum número (post ou seguidor) em algum perfil: só elas ganham botão
function redesComNumeros(perfis) {
  const tem = new Set();
  for (const m of Object.values(perfis || {})) {
    for (const x of (m.posts || [])) tem.add(x.rede);
    for (const x of (m.seguidores || [])) tem.add(x.rede);
  }
  return REDES_METRICAS.filter(r => tem.has(r));
}

// Tabela Perfil × rede: visualizações dos posts que saíram nos últimos 7 dias, com ▲▼ contra os 7 anteriores
function cartaoPerfilRede(dados, perfis, data) {
  const de = D.somarDias(data, -6), antesDe = D.somarDias(data, -13), antesAte = D.somarDias(data, -7);
  const redes = REDES_METRICAS.filter(r => R.PERFIS.some(p => ((perfis[p] && perfis[p].posts) || []).some(x => x.rede === r)));
  const comDados = R.PERFIS.filter(p => perfis[p] && perfis[p].posts && perfis[p].posts.length);
  if (!redes.length || !comDados.length) return '';
  const celula = (posts) => {
    if (!posts.length) return '<td class="num miudo">·</td>';            // o perfil não tem números nessa rede
    const agora = entre(posts, de, data), antes = entre(posts, antesDe, antesAte);
    if (!agora.length) return '<td class="num miudo">0 posts</td>';
    const vis = soma(agora, 'visualizacoes');
    return '<td class="num"><b>' + fmt(vis) + '</b>' + variacaoHtml(vis, soma(antes, 'visualizacoes')) +
      '<div class="antes">' + agora.length + (agora.length === 1 ? ' post' : ' posts') + '</div></td>';
  };
  const linhas = comDados.map(p => '<tr><td>' + avatar(dados, p) + esc(nomePerfil(dados, p)) + '</td>' +
    redes.map(r => celula(perfis[p].posts.filter(x => x.rede === r))).join('') + '</tr>').join('');
  const todos = R.PERFIS.flatMap(p => (perfis[p] && perfis[p].posts) || []);
  const total = '<tr><td><b>Todos</b></td>' + redes.map(r => celula(todos.filter(x => x.rede === r))).join('') + '</tr>';
  return '<div class="cartao"><h2><span>Perfil × rede: últimos 7 dias</span><span class="min">' + esc(D.dataBR(de)) + ' a ' + esc(D.dataBR(data)) + '</span></h2>' +
    '<div class="grade-wrap"><table class="metricas"><tr><th>Perfil</th>' + redes.map(r => '<th class="num">' + esc(R.REDE_NOME[r] || r) + '</th>').join('') + '</tr>' +
    linhas + total + '</table></div>' +
    '<p class="miudo" style="margin:.4rem 0 0">Visualizações dos posts que saíram nesses 7 dias, em cada rede. ▲▼ % = contra os 7 dias anteriores. ' +
    '· = o perfil não tem números nessa rede. Cada rede conta "visualização" do seu jeito: compare a mesma rede entre perfis.</p></div>';
}

// Cartões de uma vista (todas as redes ou uma só)
function cartoesDaVista(dados, perfis, data, rede) {
  if (rede === 'todas') {
    return cartaoPerfilRede(dados, perfis, data) + cartaoComparacao(dados, perfis, data) + cartaoSemanas(dados, perfis, data) +
      cartaoMelhores(dados, perfis, data) + cartaoIdeias(dados, perfis, data) + cartaoSeguidores(dados, perfis, data);
  }
  const so = soRede(perfis, rede);
  const temSeguidores = R.PERFIS.some(p => ((so[p] && so[p].seguidores) || []).length);
  const corpo = cartaoComparacao(dados, so, data, false) + cartaoSemanas(dados, so, data) + cartaoMelhores(dados, so, data) +
    (temSeguidores ? cartaoSeguidores(dados, so, data) : '');
  return corpo || '<div class="aviso amarelo">Ainda sem números do ' + esc(R.REDE_NOME[rede] || rede) + '.</div>';
}

// ------------------------------------------------------------------ aba inteira
function abaMetricas(dados, metricas, data) {
  const cab = '<div class="cab-aba"><h1>Métricas</h1><div></div></div>';
  if (!metricas || !metricas.perfis) {
    return '<section class="aba" id="metricas">' + cab +
      '<div class="aviso amarelo">As métricas ainda não foram lidas. Isso acontece quando falta o segredo GH_LEITURA ou quando a leitura falhou.</div></section>';
  }
  const perfis = metricas.perfis;
  const redes = redesComNumeros(perfis);
  // data-mrede (e não data-rede): os botões da aba Seguir já usam data-rede
  const botoes = redes.length ? '<div class="filtros filtro-mrede"><button class="ativo" data-mrede="todas">Todas</button>' +
    redes.map(r => '<button data-mrede="' + esc(r) + '">' + esc(R.REDE_NOME[r] || r) + '</button>').join('') + '</div>' : '';
  const vistas = ['todas', ...redes].map(r => '<div class="vista-rede" data-mrede="' + esc(r) + '"' + (r === 'todas' ? '' : ' hidden') + '>' +
    cartoesDaVista(dados, perfis, data, r) + '</div>').join('');
  return '<section class="aba" id="metricas">' + cab + botoes + vistas +
    cartaoColeta(dados, perfis, data) +
    '<p class="miudo">Números lidos dos robôs às ' + esc(D.horaDoInstante(metricas.lido_em)) + ' de ' + esc(D.dataBR(D.diaDoInstante(metricas.lido_em))) +
    '. Cada robô coleta 1 vez por dia, então os números de hoje podem ser de ontem à noite.</p></section>';
}

module.exports = { abaMetricas, soma, engajamento, fmt, soRede, redesComNumeros, REDES_METRICAS };
