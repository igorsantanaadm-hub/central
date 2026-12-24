// 🏢 Escritório virtual do Jararaca: transforma o que o robô fez e está fazendo em 8 "agentes".
// Roda na Cloudflare (functions/api/escritorio.js) quando a página escritorio.html está aberta.
// SÓ LEITURA (token GH_LEITURA). Nunca escreve no robô nem dispara nada.
//
// Nada aqui é inventado: cada informação sai de um destes lugares:
//   • execuções do GitHub Actions (o que está rodando agora, em qual passo, e o que falhou);
//   • pautas/J….json, campo "historico" (o que já foi entregue) e "agendado" (o próximo post).

const D = require('./datas');
const L = require('./leitura');
const { semSegredo } = require('./riscos');

const ROBO = 'igorsantanaadm-hub/Jararaca';
const MIDIA = 'igorsantanaadm-hub/jararaca-midia'; // onde o vídeo é montado (workflow Render)
const DIAS = 4;          // pautas dos últimos X dias
const MAX_PAUTAS = 20;   // teto de arquivos por leitura (a Cloudflare grátis aceita 50 pedidos por acesso)
const AGENTES = ['coordenacao', 'pesquisa', 'roteiro', 'arte', 'narracao', 'edicao', 'publicacao', 'metricas'];

// Quem trabalha em cada workflow. "passo" = o passo principal (os outros são preparo e salvamento: Coordenação).
// Quando o robô faz várias coisas no MESMO passo, o GitHub não diz qual delas está acontecendo:
// por isso todos os envolvidos aparecem trabalhando juntos.
const WORKFLOWS = {
  'Jararaca Diário': { passo: /^Rodar o robô/, quem: ['pesquisa', 'roteiro'], texto: 'Pauta do dia: pesquisa, checagem e roteiro' },
  'Jararaca Especiais': { passo: /^Preparar o especial/, quem: ['pesquisa', 'roteiro'], texto: 'Especial da semana: pesquisa, checagem e roteiro' },
  'Pauta sob encomenda': { passo: /^Montar a pauta/, quem: ['pesquisa', 'roteiro'], texto: 'Sua encomenda: pesquisa, checagem e roteiro' },
  'Jararaca Cliques': { passo: /^Ler e processar/, quem: ['publicacao'], texto: 'Seus cliques do Telegram, artes e posts' },
  Render: { passo: /^Montar o vídeo/, quem: ['edicao', 'narracao', 'arte'], texto: 'Vídeo: voz, cenas e montagem', video: true },
  'Prévia Reel (HyperFrames)': { passo: /^Montar a prévia/, quem: ['edicao', 'narracao', 'arte'], texto: 'Prévia de Reel: voz, cenas e montagem' },
  'Jararaca Reel (teste)': { passo: /^Gerar o Reel/, quem: ['edicao', 'narracao', 'arte'], texto: 'Reel de teste: voz, cenas e montagem' },
  'Jararaca Trilhas': { passo: /^Buscar trilhas/, quem: ['edicao'], texto: 'Buscando trilhas novas' },
  'Jararaca Métricas': { passo: /^Ler os números/, quem: ['metricas'], texto: 'Lendo os números das redes' },
  'Jararaca Instagram': { passo: /^(Rodar|Métricas da semana)/, quem: ['metricas'], texto: 'Conferindo o Instagram' },
};
// Execução que terminou bem e conta como entrega (as outras entregas saem do histórico das pautas)
const ENTREGA_DA_EXECUCAO = {
  'Jararaca Diário': ['coordenacao', 'Rodada do dia concluída'],
  'Jararaca Especiais': ['coordenacao', 'Rodada do especial concluída'],
  'Jararaca Métricas': ['metricas', 'Números do dia guardados'],
};
// Horários do despertador do robô (cloudflare/wrangler.toml e metricas.yml do Jararaca), em Brasília.
// Mudou lá? Mude aqui.
const RODADAS = [['14:07', 'rodada do dia'], ['20:07', 'especial ou reserva']];
const HORA_METRICAS = ['22:21', 'números das redes'];

const tituloDa = (p) => L.limparTitulo((p.pauta && (p.pauta.titulo_curto || (p.pauta.noticia && p.pauta.noticia.titulo))) || p.id);

// Uma linha do "historico" da pauta → { quem: [...], texto } ou null (cliques seus não são entrega de agente)
function traduzirAcao(acao, pauta) {
  const a = String(acao || '');
  if (a === 'criado') return { quem: ['roteiro', 'pesquisa'], texto: 'Pauta pronta' };
  if (/^reescrito/.test(a)) return { quem: ['roteiro'], texto: 'Texto reescrito' };
  if (/^arte do story/.test(a)) return { quem: ['arte'], texto: 'Arte do story' };
  if (/^arte gerada/.test(a)) return { quem: ['arte'], texto: 'Arte pronta' };
  if (/^vídeo gerado/.test(a)) return { quem: ['edicao', 'arte'].concat(/reel_narrado|youtube/.test(pauta.formato || '') ? ['narracao'] : []), texto: 'Vídeo pronto' };
  if (/^story publicado/.test(a)) return { quem: ['publicacao'], texto: 'Story no ar' };
  const pub = /^publicado no ([A-ZÀ-Ú][\wÀ-ú]*)/.exec(a);
  if (pub) return { quem: ['publicacao'], texto: 'No ar no ' + pub[1] };
  if (/^falha ao publicar/.test(a)) return { quem: ['publicacao'], texto: 'Falha ao publicar', falha: true };
  return null;
}

// Todas as entregas, das mais novas para as mais velhas: { quem: [...], texto, quando, falha }
function entregasDe(pautas, runs) {
  const saida = [];
  for (const p of pautas) {
    for (const h of p.historico || []) {
      const t = traduzirAcao(h.acao, p);
      if (t && !isNaN(Date.parse(h.ts))) saida.push({ ...t, texto: t.texto + ': ' + tituloDa(p), quando: h.ts });
    }
  }
  for (const r of runs) {
    const e = ENTREGA_DA_EXECUCAO[r.name];
    if (e && r.status === 'completed' && r.conclusion === 'success') saida.push({ quem: [e[0]], texto: e[1], quando: r.updated_at || r.created_at });
  }
  return saida.sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando));
}

// O que uma execução em andamento diz: { quem, tarefa, etapa, etapas, progresso, url, desde }
function trabalhoDa(run, jobs, pautas) {
  const w = WORKFLOWS[run.name] || { passo: /$^/, quem: [], texto: run.name };
  const base = { url: run.html_url || '', desde: run.run_started_at || run.created_at };
  const job = (jobs || []).find(j => j.status !== 'completed') || (jobs || [])[0];
  const passos = (job && job.steps) || [];
  if (run.status !== 'in_progress' || !passos.length) {
    return { ...base, quem: ['coordenacao'], tarefa: 'Na fila do GitHub: ' + w.texto, etapa: 0, etapas: 0, progresso: 0 };
  }
  const feitos = passos.filter(s => s.status === 'completed').length;
  const atual = passos.find(s => s.status === 'in_progress') || passos.find(s => s.status !== 'completed') || passos[passos.length - 1];
  let tarefa = w.texto;
  // Render: o GitHub não mostra o ID da pauta. O robô anota "vídeo pedido" na hora em que chama o Render:
  // se UMA pauta tem esse pedido a até 10 min do começo desta execução, é ela. Na dúvida, fica o texto geral.
  if (w.video) {
    const perto = (ts) => Math.abs(Date.parse(ts) - Date.parse(run.created_at)) <= 10 * 60000;
    const pedidas = pautas.filter(p => (p.historico || []).some(h => /^vídeo pedido/.test(String(h.acao)) && perto(h.ts)));
    if (pedidas.length === 1) tarefa = 'Vídeo: ' + tituloDa(pedidas[0]);
  }
  const noPrincipal = w.passo.test(atual.name);
  const envia = /^Mandar no Telegram/.test(atual.name);
  return {
    ...base,
    quem: noPrincipal ? w.quem : envia ? ['publicacao'] : ['coordenacao'],
    tarefa: noPrincipal ? tarefa : envia ? 'Mandando a pauta no seu Telegram' : 'Preparando e salvando: ' + tarefa,
    etapa: Math.min(feitos + 1, passos.length), etapas: passos.length, progresso: Math.round(feitos / passos.length * 100),
  };
}

// Próxima vez que um horário de Brasília acontece: "hoje 14:07" ou "amanhã 14:07"
function proxima(horarios, agora) {
  const h = D.horaDoInstante(agora);
  const hoje = horarios.find(x => x[0] > h);
  return hoje ? 'Hoje às ' + hoje[0] + ', ' + hoje[1] : 'Amanhã às ' + horarios[0][0] + ', ' + horarios[0][1];
}
function quandoTexto(iso, agora) {
  const hoje = D.diaDoInstante(agora), dia = D.diaDoInstante(iso);
  return (dia === hoje ? 'hoje' : dia === D.somarDias(hoje, 1) ? 'amanhã' : D.dataBR(dia)) + ' às ' + D.horaDoInstante(iso);
}

// Junta tudo. runs/runsMidia = execuções (API); jobs = { id da execução: [jobs] }; agora = ISO.
function montarEscritorio({ pautas = [], runs = [], runsMidia = [], jobs = {}, agora = new Date().toISOString(), avisos = [] }) {
  const todas = runs.concat(runsMidia);
  const entregas = entregasDe(pautas, runs);
  const posts = L.interpretarJararaca(pautas, agora);
  const espera = posts.filter(p => p.estado === 'esperando');
  const agendados = posts.filter(p => p.estado === 'agendado').sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
  const rodada = proxima(RODADAS, agora);

  const agentes = {};
  for (const id of AGENTES) agentes[id] = { estado: 'livre', tarefa: '', etapa: 0, etapas: 0, progresso: 0, url: '', falha: null, seguir: '',
    hist: entregas.filter(e => e.quem.includes(id)).slice(0, 8).map(({ texto, quando, falha }) => ({ texto, quando, falha: !!falha })) };
  agentes.coordenacao.seguir = agentes.pesquisa.seguir = agentes.roteiro.seguir = rodada;
  agentes.arte.seguir = agentes.narracao.seguir = agentes.edicao.seguir = 'Quando você aprovar uma pauta no Telegram';
  agentes.publicacao.seguir = agendados.length ? 'Post ' + quandoTexto(agendados[0].quando, agora) + ': ' + agendados[0].titulo : 'Nenhum post agendado';
  agentes.metricas.seguir = proxima([HORA_METRICAS], agora);

  // Trabalhando agora (a execução mais antiga primeiro; um agente fica com um trabalho só)
  const ativas = todas.filter(r => r.status !== 'completed').sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  for (const r of ativas) {
    const t = trabalhoDa(r, jobs[r.id], pautas);
    for (const id of t.quem) if (agentes[id].estado === 'livre') Object.assign(agentes[id], { estado: 'trabalhando', tarefa: t.tarefa, etapa: t.etapa, etapas: t.etapas, progresso: t.progresso, url: t.url, desde: t.desde });
  }
  // Falhas das últimas 48 h que ainda não foram seguidas de um sucesso (mesma regra da aba Robôs)
  for (const lista of [runs, runsMidia]) {
    for (const w of L.interpretarSaude(lista, agora).workflows.filter(x => x.falhando)) {
      const id = ((WORKFLOWS[w.nome] || {}).quem || ['coordenacao'])[0];
      agentes[id].falha = { texto: 'Falhou: ' + w.nome, url: w.ultima_falha.url, quando: w.ultima_falha.quando };
    }
  }
  return {
    ok: true, lido_em: agora, rodando: ativas.length > 0, agentes,
    entregas: entregas.slice(0, 8).map(({ quem, texto, quando, falha }) => ({ quem: quem[0], texto, quando, falha: !!falha })),
    esperando: espera.map(p => ({ id: p.id, titulo: p.titulo, formato: p.tipo })),
    quadro: { espera: espera.length, agendado: posts.filter(p => ['agendado', 'fila'].includes(p.estado)).length, no_ar: posts.filter(p => p.estado === 'no_ar').length },
    dias: DIAS, avisos: avisos.map(semSegredo),
  };
}

// ------------------------------------------------------------------ leitura pela API do GitHub
async function lerJson(caminho, token) {
  const r = await fetch('https://api.github.com' + caminho, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'central-painel', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error('o GitHub respondeu ' + r.status);
  return r.json();
}

// Pautas dos últimos DIAS dias + as mais velhas que o painel viu esperando ou agendadas (idsPainel)
async function lerPautas(token, hoje, idsPainel) {
  const desde = D.somarDias(hoje, -DIAS);
  const nomes = (await lerJson('/repos/' + ROBO + '/contents/pautas', token)).map(x => x.name).filter(n => /^J\d{6}-\d+\.json$/.test(n));
  const quero = nomes.filter(n => L.dataDoId(n) >= desde || idsPainel.includes(n.slice(0, -5)))
    .sort((a, b) => b.localeCompare(a, 'pt', { numeric: true })).slice(0, MAX_PAUTAS);
  const pautas = await Promise.all(quero.map(async n => {
    try { return JSON.parse(await L.lerArquivo(ROBO, 'pautas/' + n, token)); } catch { return null; } // pauta quebrada: pula
  }));
  return pautas.filter(Boolean);
}

// base = vivo.json (pode ser null). Sem as pautas ou sem as execuções do robô não há o que mostrar: lança erro.
// O repositório de mídia é complemento: se falhar, vira aviso.
async function lerEscritorio(base, token, agora = new Date().toISOString()) {
  const avisos = [];
  const doPainel = (((((base || {}).robos || {}).robos || {}).jararaca || {}).posts || []).filter(p => p.estado !== 'no_ar').map(p => p.id);
  const execucoes = (repo) => lerJson('/repos/' + repo + '/actions/runs?per_page=40', token).then(j => j.workflow_runs || []);
  const [pautas, runs, runsMidia] = await Promise.all([
    lerPautas(token, D.hojeSP(new Date(agora)), doPainel),
    execucoes(ROBO),
    execucoes(MIDIA).catch(e => { avisos.push('Não deu para ler a montagem dos vídeos: ' + e.message); return []; }),
  ]);
  const jobs = {};
  await Promise.all([[ROBO, runs], [MIDIA, runsMidia]].flatMap(([repo, lista]) => lista.filter(r => r.status === 'in_progress').slice(0, 4).map(async r => {
    try { jobs[r.id] = (await lerJson('/repos/' + repo + '/actions/runs/' + r.id + '/jobs', token)).jobs; } catch (e) { avisos.push('Não deu para ler os passos de ' + r.name + ': ' + e.message); }
  })));
  return montarEscritorio({ pautas, runs, runsMidia, jobs, agora, avisos });
}

module.exports = { AGENTES, WORKFLOWS, traduzirAcao, entregasDe, trabalhoDa, montarEscritorio, lerEscritorio };
