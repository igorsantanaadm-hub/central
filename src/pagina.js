// 🧱 Monta o HTML da página inteira a partir dos dados.
// Cada aba tem a sua função (abaHoje, abaContas…). Todo texto que vem dos YAML passa por esc(),
// para um "<" ou "&" escrito no YAML aparecer como texto e não quebrar a página.

const fs = require('node:fs');
const path = require('node:path');
const R = require('./regras');
const D = require('./datas');
const { montarHoje, contasParaCriar, nomePerfil } = require('./hoje');
const { abaAgendados } = require('./aba-agendados');
const { abaRobos } = require('./aba-robos');
const { abaMetricas } = require('./aba-metricas');

// Endereço para editar um arquivo de dados/ no site do GitHub (abre direto no lápis)
const REPO_CENTRAL = 'igorsantanaadm-hub/central';
const linkEditar = (arquivo) => 'https://github.com/' + REPO_CENTRAL + '/edit/main/dados/' + arquivo;

// Abas, na ordem do CLAUDE.md. (Robôs entra na Etapa 5.) Agendados entrou em 02/12/2026; Métricas em 04/12/2026.
const ABAS = [
  ['hoje', 'Hoje'], ['agendados', 'Agendados'], ['contas', 'Contas'], ['perfis', 'Perfis'], ['robos', 'Robôs'], ['metricas', 'Métricas'], ['agenda', 'Agenda'],
  ['seguir', 'Seguir'], ['aprendizados', 'Aprendizados'], ['qualidade', 'Qualidade'],
];

const { esc } = require('./html');

// Cabeçalho de uma aba: título + link "editar" (um ou mais arquivos)
function cabecalho(titulo, arquivos) {
  const links = arquivos.map(a => '<a class="editar" href="' + esc(linkEditar(a)) + '" target="_blank" rel="noopener">✏️ editar ' + esc(a) + '</a>').join(' ');
  return '<div class="cab-aba"><h1>' + esc(titulo) + '</h1><div>' + links + '</div></div>';
}

// Texto ou "não definido" em cinza
const ouVazio = (v) => (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0))
  ? '<span class="vazio">não definido</span>' : esc(Array.isArray(v) ? v.join(', ') : v);

// ================================================================== aba Hoje
function itemTarefa(it) {
  const classe = it.alerta ? ' class="alerta-' + it.alerta + '"' : '';
  const detalhe = it.detalhe ? '<div class="miudo">' + esc(it.detalhe) + '</div>' : '';
  if (it.perfis.length === 0) {
    // tarefa única: um ✅ só
    return '<li' + classe + '><label class="marcar">' +
      '<input type="checkbox" data-chave="' + esc(it.chave) + '" data-min="' + it.minutos + '">' +
      '<span><span class="tarefa-titulo">' + esc(it.titulo) + '</span> <span class="min">' + it.minutos + ' min</span>' +
      detalhe + '</span></label></li>';
  }
  // tarefa por perfil: um ✅ para cada perfil
  const chips = it.perfis.map(p =>
    '<label class="chip"><input type="checkbox" data-chave="' + esc(p.chave) + '" data-min="' + p.minutos + '">' + esc(p.nome) + '</label>'
  ).join('');
  return '<li' + classe + '><div><span class="tarefa-titulo">' + esc(it.titulo) + '</span> ' +
    '<span class="min">' + it.perfis[0].minutos + ' min × ' + it.perfis.length + '</span></div>' +
    detalhe + '<div class="chips">' + chips + '</div></li>';
}

function abaHoje(h) {
  const blocos = h.blocos.map(b =>
    '<div class="cartao"><h2><span>' + esc(b.titulo) + '</span><span class="min">' + b.minutos + ' min</span></h2>' +
    (b.aviso ? '<p class="miudo" style="margin:0 0 .3rem">' + esc(b.aviso) + '</p>' : '') +
    (b.itens.length ? '<ul class="tarefas">' + b.itens.map(itemTarefa).join('') + '</ul>' : '') +
    '</div>'
  ).join('');

  const nomeDia = h.nomeDia.charAt(0).toUpperCase() + h.nomeDia.slice(1);
  const passou = h.passou
    ? '<div class="miudo cor-amarelo">⚠️ Passou do orçamento de ' + h.orcamento + ' min. Escolha o que pode ficar para amanhã.</div>'
    : '<div class="miudo">Orçamento do dia: ' + h.orcamento + ' min</div>';

  return '<section class="aba" id="hoje">' +
    cabecalho(nomeDia + ', ' + D.dataBR(h.data), ['tarefas.yml']) +
    '<div class="aviso amarelo" id="aviso-outro-dia" hidden>Esta lista é de ' + esc(D.dataBR(h.data)) +
    '. A página se refaz sozinha de tempos em tempos; recarregue mais tarde.</div>' +
    '<div class="cartao resumo-dia' + (h.passou ? ' passou' : '') + '">' +
    '<div class="numeros"><span><span class="grande" id="total-min" data-min="' + h.totalMin + '">' + h.totalMin + ' min</span> de tarefas hoje</span>' +
    '<span class="miudo">feito: <b id="feitos-min">0</b> min</span></div>' +
    passou + '<div class="barra"><div id="barra-feitos"></div></div></div>' +
    blocos +
    '<p class="miudo">Os ✅ ficam guardados só neste navegador e zeram amanhã. Tarefas de uma vez só (como criar conta) ' +
    'saem da lista quando você muda o arquivo, não pelo ✅.</p>' +
    '</section>';
}

// ================================================================== aba Contas
function abaContas(dados) {
  const contas = dados.contas;
  const faltam = contasParaCriar(dados, '');
  let nPend = 0;
  for (const p of R.PERFIS) for (const r of R.REDES) nPend += ((contas[p] && contas[p][r] && contas[p][r].pendencias) || []).length;

  // "Faltam criar", agrupado por perfil: é o que se procura primeiro
  const porPerfil = R.PERFIS.map(p => {
    const redes = faltam.filter(f => f.perfil === p).map(f => R.REDE_NOME[f.rede] + (f.principal ? ' ★' : ''));
    return redes.length ? '<li><b>' + esc(nomePerfil(dados, p)) + ':</b> ' + esc(redes.join(', ')) + '</li>' : '';
  }).join('');

  const cab = '<tr><th class="rede"></th>' + R.PERFIS.map(p => '<th>' + esc(nomePerfil(dados, p)) + '</th>').join('') + '</tr>';
  const linhas = R.REDES.map(r =>
    '<tr><th class="rede">' + esc(R.REDE_NOME[r]) + '</th>' + R.PERFIS.map(p => {
      const c = contas[p] && contas[p][r];
      if (!c) return '<td></td>';
      const dica = [c.usuario, c.principal ? 'rede principal' : '', (c.pendencias || []).join('; ')].filter(Boolean).join(' · ');
      return '<td class="' + classeConta(c) + '" title="' + esc(dica) + '">' + esc(R.STATUS_CURTO[c.status] || c.status) + ((c.pendencias || []).length ? ' •' : '') + '</td>';
    }).join('') + '</tr>'
  ).join('');

  const legenda = R.STATUS_CONTA.map(s => '<span class="st-' + s + '">' + esc(R.STATUS_CURTO[s]) +
    (R.STATUS_CURTO[s] !== R.STATUS_NOME[s] ? ' = ' + esc(R.STATUS_NOME[s]) : '') + '</span>').join('') +
    '<span class="st-pendente">criada • = falta ajustar algo</span>';

  // pendências escritas, por extenso
  const pendLista = [];
  for (const p of R.PERFIS) for (const r of R.REDES) {
    for (const x of ((contas[p] && contas[p][r] && contas[p][r].pendencias) || [])) {
      pendLista.push('<li>' + esc(nomePerfil(dados, p)) + ' · ' + esc(R.REDE_NOME[r]) + ': ' + esc(x) + '</li>');
    }
  }

  return '<section class="aba" id="contas">' + cabecalho('Contas', ['contas.yml']) +
    '<div class="cartao"><h2><span>Faltam criar: ' + faltam.length + ' contas</span><span class="min">pendências: ' + nPend + '</span></h2>' +
    (faltam.length ? '<ul class="falta-lista">' + porPerfil + '</ul><p class="miudo" style="margin:.3rem 0 0">★ = rede principal (aparece primeiro na aba Hoje)</p>'
      : '<p class="miudo">Nenhuma conta para criar. 🎉</p>') + '</div>' +
    '<div class="cartao"><div class="grade-wrap"><table class="grade">' + cab + linhas + '</table></div>' +
    '<div class="legenda">' + legenda + '</div>' +
    '<p class="miudo" style="margin:.5rem 0 0">• e amarelo = conta criada com pendência (ex.: mudar para conta profissional). No notebook, pare o mouse numa casa para ver o @ e as pendências.</p></div>' +
    (pendLista.length ? '<div class="cartao"><h2>Pendências das contas</h2><ul class="lista">' + pendLista.join('') + '</ul></div>' : '') +
    '</section>';
}

// Classe de cor de uma conta: vermelho = falta criar, azul = criada, amarelo = criada mas com pendência
function classeConta(c) {
  if (c.status === 'criada' && (c.pendencias || []).length) return 'st-pendente';
  return 'st-' + c.status;
}

// ================================================================== aba Perfis
function fichaPerfil(dados, id, perfilDoDia) {
  const f = dados.perfis[id];
  const cores = f.cores || {};
  const voz = (v) => !v || !v.motor ? '<span class="vazio">não definida</span>'
    : esc(v.motor + ' · ' + (v.id || '?') + (v.pitch ? ' · tom ' + (v.pitch > 0 ? '+' : '') + v.pitch + '%' : ''));
  const dur = f.duracao_s && f.duracao_s.min !== '' ? esc(f.duracao_s.min + ' a ' + f.duracao_s.max + ' s') : '<span class="vazio">não definida</span>';
  const amostras = ['primaria', 'secundaria', 'fundo', 'texto'].filter(n => cores[n]).map(n =>
    '<span><span class="bolinha" style="background:' + esc(cores[n]) + '"></span>' + esc(n) + '</span>').join('');
  const listaTextos = (l) => l && l.length ? '<ul style="margin:0;padding-left:1.1rem">' + l.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<span class="vazio">nenhuma</span>';

  // contas deste perfil (as que existem e as que faltam criar)
  const contas = (dados.contas[id] ? R.REDES.filter(r => dados.contas[id][r]) : [])
    .map(r => {
      const c = dados.contas[id][r];
      return '<span class="selo-conta ' + classeConta(c) + '" title="' + esc([R.STATUS_NOME[c.status]].concat(c.pendencias || []).join(' · ')) + '">' + esc(R.REDE_NOME[r]) + (c.usuario ? ' ' + esc(c.usuario) : '') + '</span>';
    }).join(' ');

  // aprendizados de OUTROS perfis que citam este em aplicar_em
  const deOutros = (dados.aprendizados || []).filter(a => a.perfil !== id && (a.aplicar_em || []).includes(id));
  const aprend = deOutros.length ? '<h3>Aprendizados de outros perfis para aplicar aqui</h3><ul class="lista">' +
    deOutros.map(a => '<li><b>' + esc(nomePerfil(dados, a.perfil)) + '</b> (' + esc(a.status.replace('_', ' ')) + '): ' + esc(a.hipotese) +
      (a.resultado ? '<div class="miudo">resultado: ' + esc(a.resultado) + '</div>' : '') + '</li>').join('') + '</ul>' : '';

  const hoje = id === perfilDoDia;
  return '<details class="cartao perfil"' + (hoje ? ' open' : '') + '><summary>' +
    '<span class="bolinha" style="background:' + esc(cores.primaria || '') + '"></span><b>' + esc(f.nome) + '</b>' +
    (hoje ? ' <span class="selo hoje">perfil do dia</span>' : '') + '</summary><div class="corpo">' +
    '<dl class="ficha">' +
    '<dt>Nicho</dt><dd>' + ouVazio(f.nicho) + '</dd>' +
    '<dt>Tom</dt><dd>' + ouVazio(f.tom) + '</dd>' +
    '<dt>Voz</dt><dd>' + voz(f.voz) + (f.voz_reserva ? '<div class="miudo">reserva: ' + voz(f.voz_reserva) + '</div>' : '') + '</dd>' +
    '<dt>Duração</dt><dd>' + dur + '</dd>' +
    '<dt>Horários</dt><dd>' + ouVazio(f.horarios) + '</dd>' +
    '<dt>Cores</dt><dd>' + (amostras ? '<div class="cores">' + amostras + '</div>' : '<span class="vazio">não definidas</span>') + '</dd>' +
    '<dt>Fontes</dt><dd>' + ouVazio([f.fontes && f.fontes.titulo, f.fontes && f.fontes.legenda].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i)) + '</dd>' +
    '<dt>Hashtags</dt><dd>' + ouVazio(f.hashtags_fixas) + '</dd>' +
    '<dt>Bio padrão</dt><dd>' + ouVazio(f.bio_padrao) + '</dd>' +
    '<dt>Robô</dt><dd>' + ouVazio(f.repo_robo) + '</dd>' +
    '<dt>Contas</dt><dd>' + (contas || '<span class="vazio">nenhuma</span>') + '</dd>' +
    '</dl>' +
    '<h3>Regras de conteúdo</h3>' + listaTextos(f.regras_conteudo) +
    '<h3>Proibido</h3>' + listaTextos(f.proibido) +
    aprend +
    '<p style="margin:.8rem 0 0"><a class="editar" href="' + esc(linkEditar('perfis/' + id + '.yml')) + '" target="_blank" rel="noopener">✏️ editar perfis/' + esc(id) + '.yml</a></p>' +
    '</div></details>';
}

function abaPerfis(dados, perfilDoDia) {
  return '<section class="aba" id="perfis">' + cabecalho('Perfis', []) +
    R.PERFIS.map(id => fichaPerfil(dados, id, perfilDoDia)).join('') + '</section>';
}

// ================================================================== aba Agenda
function abaAgenda(dados, data) {
  const venc = (dados.vencimentos || []).slice().sort((a, b) => a.vence.localeCompare(b.vence)).map(v => {
    const dias = D.diasEntre(data, v.vence);
    const aviso = Number.isInteger(v.avisar_dias_antes) ? v.avisar_dias_antes : 7;
    const cor = dias < 0 ? 'vermelho' : dias <= aviso ? 'amarelo' : 'verde';
    const prazo = dias < 0 ? 'venceu há ' + (-dias) + (dias === -1 ? ' dia' : ' dias') : dias === 0 ? 'vence hoje' : 'faltam ' + dias + (dias === 1 ? ' dia' : ' dias');
    return '<li><div class="linha-topo"><b>' + esc(v.item) + '</b><span class="cor-' + cor + '">' + (cor === 'verde' ? '● ' : '⚠️ ') + esc(prazo) + '</span></div>' +
      '<div class="miudo">vence ' + esc(D.dataBR(v.vence, true)) + (v.como_renovar ? ' · como renovar: ' + esc(v.como_renovar) : '') + '</div></li>';
  }).join('');

  const limite = D.somarDias(data, 30);
  const cal = (dados.calendario || []).filter(e => e.data >= data && e.data <= limite)
    .sort((a, b) => a.data.localeCompare(b.data)).map(e => {
      const dias = D.diasEntre(data, e.data);
      const quem = (e.perfis || []).includes('todos') ? 'todos os perfis' : (e.perfis || []).map(p => nomePerfil(dados, p)).join(', ');
      return '<li><div class="linha-topo"><b>' + esc(D.dataBR(e.data)) + ' · ' + esc(e.titulo) + '</b><span class="miudo">' +
        (dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : 'em ' + dias + ' dias') + '</span></div>' +
        '<div class="miudo">' + esc(quem) + (e.ideia ? ' · ideia: ' + esc(e.ideia) : '') + '</div></li>';
    }).join('');

  return '<section class="aba" id="agenda">' + cabecalho('Agenda', ['vencimentos.yml', 'calendario.yml']) +
    '<div class="cartao"><h2>Vencimentos</h2>' + (venc ? '<ul class="lista">' + venc + '</ul>' : '<p class="miudo">Nada cadastrado.</p>') + '</div>' +
    '<div class="cartao"><h2>Calendário: próximos 30 dias</h2>' + (cal ? '<ul class="lista">' + cal + '</ul>' : '<p class="miudo">Nenhuma data até ' + esc(D.dataBR(limite)) + '.</p>') + '</div>' +
    '</section>';
}

// ================================================================== aba Seguir
function abaSeguir(dados, perfilDoDia) {
  const alvo = dados.contasAlvo || {};
  // perfil do dia primeiro, depois a ordem de sempre
  const ordem = R.PERFIS.slice().sort((a, b) => (a === perfilDoDia ? -1 : 0) - (b === perfilDoDia ? -1 : 0));
  const redesUsadas = R.REDES.filter(r => ordem.some(p => (alvo[p] || []).some(a => a.rede === r)));

  const blocos = ordem.filter(p => (alvo[p] || []).length).map(p => {
    const lista = alvo[p].slice().sort((a, b) => Number(a.seguindo) - Number(b.seguindo)); // "ainda não sigo" primeiro
    const faltam = lista.filter(a => !a.seguindo).length;
    return '<div class="cartao"><h2><span>' + esc(nomePerfil(dados, p)) + (p === perfilDoDia ? ' <span class="selo hoje">hoje</span>' : '') + '</span>' +
      '<span class="min">ainda não sigo: ' + faltam + '</span></h2><ul class="lista">' +
      lista.map(a => '<li data-rede="' + esc(a.rede) + '"><div class="linha-topo"><b>' + esc(a.usuario) + '</b>' +
        '<span class="miudo">' + esc(R.REDE_NOME[a.rede]) + ' · ' + (a.seguindo ? '<span class="cor-verde">sigo</span>' : '<span class="cor-amarelo">ainda não sigo</span>') + '</span></div>' +
        (a.por_que ? '<div class="miudo">' + esc(a.por_que) + '</div>' : '') + '</li>').join('') +
      '</ul></div>';
  }).join('');

  const filtros = redesUsadas.length > 1 ? '<div class="filtros"><button class="ativo" data-rede="todas">Todas</button>' +
    redesUsadas.map(r => '<button data-rede="' + r + '">' + esc(R.REDE_NOME[r]) + '</button>').join('') + '</div>' : '';

  return '<section class="aba" id="seguir">' + cabecalho('Seguir', ['contas-alvo.yml']) + filtros +
    (blocos || '<p class="miudo">Nenhuma conta-alvo cadastrada.</p>') + '</section>';
}

// ================================================================== aba Aprendizados
function abaAprendizados(dados) {
  const lista = (dados.aprendizados || []).slice().sort((a, b) => b.data.localeCompare(a.data));
  const item = (a) => '<li' + (a.status === 'confirmado' ? ' class="confirmado" style="padding-left:.5rem"' : '') + '>' +
    '<div class="linha-topo"><b>' + esc(a.hipotese) + '</b><span class="selo">' + esc(a.variavel) + '</span></div>' +
    '<div class="miudo">' + esc(a.id) + ' · ' + esc(nomePerfil(dados, a.perfil)) + ' · ' + esc(D.dataBR(a.data, true)) +
    ((a.aplicar_em || []).length ? ' · aplicar em: ' + esc(a.aplicar_em.map(p => nomePerfil(dados, p)).join(', ')) : '') + '</div>' +
    (a.resultado ? '<div>resultado: ' + esc(a.resultado) + '</div>' : '') + '</li>';
  const grupo = (titulo, st) => {
    const g = lista.filter(a => a.status === st);
    return g.length ? '<div class="cartao"><h2><span>' + titulo + '</span><span class="min">' + g.length + '</span></h2><ul class="lista">' + g.map(item).join('') + '</ul></div>' : '';
  };
  const descartados = lista.filter(a => a.status === 'descartado');
  return '<section class="aba" id="aprendizados">' + cabecalho('Aprendizados', ['aprendizados.yml']) +
    (lista.length ? '' : '<p class="miudo">Nenhum aprendizado ainda.</p>') +
    grupo('✅ Confirmados', 'confirmado') + grupo('🧪 Em teste', 'em_teste') +
    (descartados.length ? '<details class="cartao"><summary><b>Descartados (' + descartados.length + ')</b></summary><ul class="lista">' + descartados.map(item).join('') + '</ul></details>' : '') +
    '</section>';
}

// ================================================================== aba Qualidade
function abaQualidade(dados) {
  const regs = (dados.qualidade || []).slice().sort((a, b) => b.data.localeCompare(a.data));
  const media = (l) => l.length ? Math.round(l.reduce((s, x) => s + x, 0) / l.length * 10) / 10 : null;
  const fmt = (m) => m === null ? '–' : '<span' + (m < 3 ? ' class="nota-baixa"' : '') + '>' + String(m).replace('.', ',') + '</span>';
  const curto = { gancho: 'Gan.', legenda: 'Leg.', audio: 'Áudio', imagem: 'Img.', fonte: 'Fonte', variacao: 'Var.' };

  // Média por semana (segunda a domingo), por perfil e por critério
  const semanas = [...new Set(regs.map(q => D.segundaDaSemana(q.data)))].sort().reverse();
  const tabelas = semanas.map(sem => {
    const daSemana = regs.filter(q => D.segundaDaSemana(q.data) === sem);
    const linhas = R.PERFIS.filter(p => daSemana.some(q => q.perfil === p)).map(p => {
      const qs = daSemana.filter(q => q.perfil === p);
      const porCrit = R.CRITERIOS.map(c => media(qs.map(q => q.notas[c])));
      const geral = media(porCrit.filter(x => x !== null));
      return '<tr><td>' + esc(nomePerfil(dados, p)) + ' <span class="miudo">(' + qs.length + ')</span></td>' + porCrit.map(fmt).map(x => '<td>' + x + '</td>').join('') + '<td><b>' + fmt(geral) + '</b></td></tr>';
    }).join('');
    return '<div class="cartao"><h2>Semana de ' + esc(D.dataBR(sem)) + ' a ' + esc(D.dataBR(D.somarDias(sem, 6))) + '</h2>' +
      '<div class="grade-wrap"><table class="notas"><tr><th>Perfil</th>' + R.CRITERIOS.map(c => '<th>' + curto[c] + '</th>').join('') + '<th>Méd.</th></tr>' + linhas + '</table></div></div>';
  }).join('');

  const erros = regs.filter(q => q.erro_factual);
  const listaErros = erros.length ? '<div class="aviso vermelho"><b>❌ Erro factual em ' + erros.length + ' vídeo(s):</b><ul style="margin:.3rem 0 0;padding-left:1.1rem">' +
    erros.map(q => '<li>' + esc(D.dataBR(q.data)) + ' · ' + esc(nomePerfil(dados, q.perfil)) + ' · ' + esc(q.video) + (q.observacao ? ': ' + esc(q.observacao) : '') + '</li>').join('') + '</ul></div>' : '';

  const ultimos = regs.slice(0, 15).map(q => '<li' + (q.erro_factual ? ' class="cor-vermelho"' : '') + '><div class="linha-topo"><b>' + esc(q.video) + '</b><span class="miudo">' +
    esc(D.dataBR(q.data)) + ' · ' + esc(nomePerfil(dados, q.perfil)) + '</span></div>' +
    '<div class="miudo">' + R.CRITERIOS.map(c => curto[c] + ' ' + q.notas[c]).join(' · ') + (q.erro_factual ? ' · ERRO FACTUAL' : '') + '</div>' +
    (q.observacao ? '<div class="miudo">' + esc(q.observacao) + '</div>' : '') + '</li>').join('');

  return '<section class="aba" id="qualidade">' + cabecalho('Qualidade', ['qualidade.yml']) +
    (regs.length ? '' : '<p class="miudo">Nenhuma checagem registrada.</p>') +
    listaErros + tabelas +
    (ultimos ? '<div class="cartao"><h2>Últimas checagens</h2><ul class="lista">' + ultimos + '</ul>' +
      '<p class="miudo" style="margin:.4rem 0 0">Notas de 1 a 5. Em vermelho: média abaixo de 3. Var. = quanto o vídeo difere dos anteriores.</p></div>' : '') +
    '</section>';
}

// ================================================================== página inteira
// dados = tudo de dados/ já lido; data = "2026-12-02"; agoraTexto = "02/12/2026 às 14h05"
// robos = cache/robos.json lido (null = sem leitura dos robôs); metricas = cache/metricas.json lido (null = sem)
function montarPagina(dados, data, agoraTexto, robos = null, metricas = null) {
  const h = montarHoje(dados, data);
  const perfilDoDia = h.perfilDoDia;
  const css = fs.readFileSync(path.join(__dirname, 'pagina.css'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, 'navegador.js'), 'utf8');
  const nomeDoDia = R.PERFIS.includes(perfilDoDia) ? nomePerfil(dados, perfilDoDia) : perfilDoDia;

  return '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta name="robots" content="noindex, nofollow">\n' +
    '<title>Central de Planejamento</title>\n<style>\n' + css + '</style>\n</head>\n' +
    '<body data-hoje="' + esc(data) + '">\n' +
    '<header class="topo"><div class="titulo"><h1>Central · ' + esc(D.dataBR(data)) + '</h1>' +
    '<div class="miudo">perfil do dia: <b>' + esc(nomeDoDia) + '</b> · ' + h.totalMin + ' min de tarefas</div></div>' +
    '<nav class="abas">' + ABAS.map(([id, nome]) => '<a href="#' + id + '">' + nome + '</a>').join('') + '</nav></header>\n' +
    '<main>\n' +
    abaHoje(h) + '\n' +
    abaAgendados(dados, robos, data) + '\n' +
    abaContas(dados) + '\n' +
    abaPerfis(dados, perfilDoDia) + '\n' +
    abaRobos(dados, robos, data) + '\n' +
    abaMetricas(dados, metricas, data) + '\n' +
    abaAgenda(dados, data) + '\n' +
    abaSeguir(dados, perfilDoDia) + '\n' +
    abaAprendizados(dados) + '\n' +
    abaQualidade(dados) + '\n' +
    '</main>\n<footer>atualizado em ' + esc(agoraTexto) + ' (horário de Brasília)' +
    '<span id="lidos">' + (robos && robos.lido_em ? ' · robôs lidos às ' + esc(D.horaDoInstante(robos.lido_em)) : '') + '</span></footer>\n' +
    '<script>\n' + js + '</script>\n</body>\n</html>\n';
}

module.exports = { montarPagina, esc, linkEditar };
