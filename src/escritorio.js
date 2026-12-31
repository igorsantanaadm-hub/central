// 🏢 Escritório (página escritorio.html): o que os robôs dos 5 canais de vídeo fizeram e estão fazendo.
// Roda na Cloudflare (functions/api/escritorio.js) quando a página está aberta. Desde 31/12/2026 vale para
// Sabia Não?, Giro 60, VARzeiro, E Você? e Jararaca (antes era só o Jararaca).
// SÓ LEITURA (token GH_LEITURA). Nunca escreve nos robôs nem dispara nada.
//
// Nada aqui é inventado: cada informação sai de um destes lugares:
//   • execuções do GitHub Actions (o que está rodando agora, em qual passo, e o que falhou);
//   • pautas/*.json (status, prazo, agendamento e "historico");
//   • dados/videos.jsonl (o que foi agendado e publicado em cada rede);
//   • vivo.json, a última leitura completa do Painel (pautas mais velhas que ainda estão abertas e os números
//     da semana dos telões, src/numeros.js; mudam cerca de uma vez por dia, quando os robôs coletam).
//
// Etapas da linha: 0 pauta · 1 revisão (no Jararaca, o seu ok) · 2 produção · 3 conferência · 4 agenda
// Equipe de cada canal (k): 0 redação · 1 revisão · 2 produção

const D = require('./datas');
const L = require('./leitura');
const { semSegredo } = require('./riscos');

const MIDIA = 'igorsantanaadm-hub/jararaca-midia'; // onde o vídeo do Jararaca é montado (workflow Render)

// Rotina de cada canal, em horário de Brasília. Mudou no robô? Mude aqui.
//   rodadas = quando o robô procura pauta (com lista de dias = só nesses dias) · posta = horários de publicação
//   estoque = agenda dias à frente (os outros fazem o vídeo no próprio dia: véspera vazia é normal)
//   humano  = quem aprova é o Igor, no Telegram (nos outros, o agente revisor do robô)
const CANAIS = {
  'sabia-nao': { rodadas: [['06:07']], posta: ['10:00', '19:00'], estoque: true },
  'giro-60': { rodadas: [['05:37'], ['10:37', ['ter', 'qui', 'sab']], ['15:37']], posta: ['07:30', '18:30'] },
  varzeiro: { rodadas: [['10:37'], ['16:43']], posta: ['12:30'] },
  'e-voce': { rodadas: [['09:37'], ['16:37']], posta: ['12:00', '19:00'] },
  jararaca: { rodadas: [['06:08'], ['14:07'], ['20:07']], posta: ['19:00'], humano: true },
};

// Primeiro post de cada canal (datas confirmadas pelo Igor em 31/12/2026): no aniversário tem bolo na copa.
const NASCEU = { 'sabia-nao': '2026-11-21', 'giro-60': '2026-11-25', varzeiro: '2026-12-04', 'e-voce': '2026-12-04', jararaca: '2026-11-15', fafito: '2026-11-27' };

const HORA = 3600000;
const HORAS_PARADO = 24;       // sem andar há mais que isto = parado
const DIAS_ESQUECE = 7;        // parado há mais que isto: o robô já desistiu dele, some da tela (menos os que esperam o seu ok)
const DIAS_ABERTA = 45;        // validade das pautas de reserva dos robôs
const GRACA_POST = 2;          // horas de tolerância depois do horário do post
// Teto de pedidos: a Cloudflare grátis aceita 50 por acesso. Conta: 5 canais × 2 (lista + execuções) + 4 videos.jsonl
// + mídia + Fafito + vivo.json + cache (2) = 19; pautas 4 × 4 + 8 = 24; passos do que está rodando = 4. Total 47.
const MAX_PAUTAS = { motor: 4, jararaca: 8 };
const MAX_JOBS = 4;

// Quem trabalha em cada workflow. "passo" = o passo principal (os outros são preparo e salvamento).
const WORKFLOWS = {
  'Pautas do dia': [0, /^Gerar as pautas/, 'Procurando pautas e escrevendo'],
  'Pautas da edição': [0, /^Montar o giro/, 'Montando a pauta da edição'],
  'História do dia': [0, /^(Montar|Escrever|Criar|Gerar)/, 'Escrevendo a história do dia'],
  'Pauta sob encomenda': [0, /^Montar a pauta/, 'Sua encomenda: pesquisa, checagem e roteiro'],
  'Notícia sob encomenda': [0, /^Buscar e checar/, 'Sua encomenda: buscando e checando'],
  'Estoque de reserva': [0, /^Completar o estoque/, 'Completando o estoque de reserva'],
  'Cliques do Telegram': [1, /^Ler e processar/, 'Revisão, seus cliques e agenda'],
  'Produzir vídeo': [2, /^Produzir o vídeo/, 'Produzindo vídeo', true],
  'Compilado da semana': [2, /^Fazer o compilado/, 'Compilado da semana'],
  'Resumo da semana': [2, /^Fazer o resumo/, 'Resumo da semana'],
  'Debates da semana': [2, /^Fazer/, 'Debates da semana'],
  'Lote semanal': [2, /^Montar o lote/, 'Lote semanal'],
  'Jararaca Diário': [0, /^Rodar o robô/, 'Pauta do dia: pesquisa, checagem e roteiro'],
  'Jararaca Especiais': [0, /^Preparar o especial/, 'Especial da semana: pesquisa, checagem e roteiro'],
  'Jararaca Cliques': [1, /^Ler e processar/, 'Seus cliques do Telegram, artes e posts'],
  Render: [2, /^Montar o vídeo/, 'Montando vídeo', true],
  'Prévia Reel (HyperFrames)': [2, /^Montar a prévia/, 'Prévia de Reel'],
  'Jararaca Reel (teste)': [2, /^Gerar o Reel/, 'Reel de teste'],
  'Jararaca Trilhas': [2, /^Buscar trilhas/, 'Buscando trilhas novas'],
};

const ms = (iso) => Date.parse(iso || '');
const tituloDe = (p) => L.limparTitulo((p.roteiro && !Array.isArray(p.roteiro) && p.roteiro.titulo) ||
  (p.pauta && (p.pauta.titulo_curto || (p.pauta.noticia && p.pauta.noticia.titulo))) || p.tema || p.id);

// ------------------------------------------------------------------ uma pauta, resumida
// "hoje", "amanhã", "esta semana": envelhecem se o vídeo sair em outro dia. Só o texto que vai ao ar.
const ENVELHECE = /(?<![\p{L}])(hoje(?!\s+em\s+dia)|amanhã|ontem|(?:n?esta)\s+semana)(?![\p{L}])/iu;
function palavraQueEnvelhece(p) {
  const c = p.conteudo || {}, r = p.roteiro || {};
  const textos = [];
  const juntar = (o) => { if (typeof o === 'string') textos.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(juntar); };
  if (p.conteudo) juntar([c.gancho, c.capa, c.roteiro, c.slides, c.legenda, c.manchete, c.story]);
  else juntar([r.gancho_fala, r.gancho_tela, r.titulo, r.descricao, (r.cenas || []).map(x => [x && x.fala, x && x.tela])]);
  for (const t of textos) { const m = ENVELHECE.exec(t); if (m) return m[1].toLowerCase(); }
  return '';
}

// Traduz a pauta de qualquer robô para { id, titulo, fase, desde, criado, vence, agendado, reserva, palavra }.
// fase: espera (falta aprovar) · aprovada (falta o vídeo) · com_video (falta conferir) · pronta (falta o horário)
//       · agendada · falhou · fora (publicada, descartada, guardada…)
function resumir(p) {
  const jara = /^J/.test(p.id || '');
  const h = (p.historico || []).filter(x => !isNaN(ms(x.ts)));
  const criado = p.criada_em || p.criado || (h[0] && h[0].ts) || '';
  const s = String(p.status || '');
  let fase = 'fora';
  if (jara) {
    const temVideo = !!((p.arte && (p.arte.video_url || (p.arte.arquivos || []).length)) || h.some(x => /^(vídeo|arte) gerad/.test(x.acao)));
    if (s === 'pendente') fase = 'espera';
    else if (s.startsWith('aprovado')) fase = p.agendado ? 'agendada' : temVideo ? 'pronta' : 'aprovada';
  } else {
    fase = { aguardando: 'espera', aprovada: 'aprovada', com_video: 'com_video', falhou: 'falhou', video_aprovado: 'pronta' }[s] || 'fora';
    if (fase === 'pronta' && p.agendado) fase = 'agendada';
  }
  return {
    id: p.id, titulo: tituloDe(p), fase, criado, desde: h.length ? h.map(x => x.ts).sort((a, b) => ms(a) - ms(b)).pop() : criado,
    vence: p.vence_em || '', agendado: p.agendado || '', reserva: !!p.reserva, palavra: palavraQueEnvelhece(p),
  };
}
const aberta = (r) => r.fase !== 'fora';

// Leitura COMPLETA, feita pelo Painel no GitHub Actions (src/robos.js), 3× por dia: as pautas ainda abertas
// dos últimos 45 dias vão resumidas para vivo.json. Assim a leitura ao vivo não precisa abrir as velhas.
async function lerAbertas(perfil, repo, token, hoje) {
  if (!CANAIS[perfil]) return null;
  const pautas = await L.lerPautasRecentes(repo, token, D.somarDias(hoje, -DIAS_ABERTA));
  return pautas.map(resumir).filter(aberta);
}

// ------------------------------------------------------------------ execuções
function trabalhoDe(run, jobs, resumos) {
  const w = WORKFLOWS[run.name] || (/métrica|instagram|conferência|resumo diário|token/i.test(run.name)
    ? [1, /$^/, 'Lendo os números e conferindo as contas'] : [1, /$^/, run.name]);
  const base = { k: w[0], url: run.html_url || '', desde: run.run_started_at || run.created_at, id: '' };
  const job = (jobs || []).find(j => j.status !== 'completed') || (jobs || [])[0];
  const passos = (job && job.steps) || [];
  let tarefa = w[2];
  // Se só UMA pauta aprovada espera vídeo, é ela que está sendo produzida. Na dúvida, fica o texto geral.
  if (w[3]) {
    const candidatas = resumos.filter(r => r.fase === 'aprovada');
    if (candidatas.length === 1) { base.id = candidatas[0].id; tarefa += ': ' + candidatas[0].titulo; }
  }
  if (run.status !== 'in_progress' || !passos.length) return { ...base, tarefa: (run.status === 'in_progress' ? '' : 'Na fila do GitHub: ') + tarefa, etapa: 0, etapas: 0, progresso: 0 };
  const feitos = passos.filter(s => s.status === 'completed').length;
  const atual = passos.find(s => s.status === 'in_progress') || passos.find(s => s.status !== 'completed') || passos[passos.length - 1];
  return { ...base, tarefa: (w[1].test(atual.name) || !WORKFLOWS[run.name] ? '' : 'Preparando ou salvando: ') + tarefa,
    etapa: Math.min(feitos + 1, passos.length), etapas: passos.length, progresso: Math.round(feitos / passos.length * 100) };
}

// Uma linha do "historico" → { k, texto } ou null
function traduzirAcao(acao) {
  const a = String(acao || '');
  if (/^criad[oa]\b/.test(a)) return { k: 0, texto: 'Pauta pronta' };
  if (/^(reescrito|texto corrigido)/.test(a)) return { k: 0, texto: 'Texto corrigido' };
  if (/^aprovada pelo agente revisor/.test(a)) return { k: 1, texto: 'Pauta aprovada' };
  if (/^vídeo aprovado pelo agente revisor/.test(a)) return { k: 1, texto: 'Vídeo conferido' };
  if (/^(descartada pel|guardada pelo agente)/.test(a)) return { k: 1, texto: 'Pauta deixada de fora' };
  if (/^enviada ao Telegram/.test(a)) return { k: 1, texto: 'Levada ao seu Telegram' };
  if (/^(vídeo (longo )?gerado|vídeo produzido)/.test(a)) return { k: 2, texto: 'Vídeo pronto' };
  if (/^(prévia do vídeo|prévia da arte|arte gerada)/.test(a)) return { k: 2, texto: 'Prévia pronta' };
  const pub = /^publicado no ([\p{L}]+)/u.exec(a);
  if (pub) return { k: 2, texto: 'No ar no ' + pub[1][0].toUpperCase() + pub[1].slice(1) };
  return null;
}

// ------------------------------------------------------------------ textos de tempo
function proximaRodada(rodadas, agora) {
  const hoje = D.diaDoInstante(agora), h = D.horaDoInstante(agora);
  for (let i = 0; i < 8; i++) {
    const dia = D.somarDias(hoje, i);
    const r = rodadas.find(([hora, dias]) => (!dias || dias.includes(D.diaSemana(dia))) && (i > 0 || hora > h));
    if (r) return (i === 0 ? 'hoje' : i === 1 ? 'amanhã' : D.dataBR(dia)) + ', ' + r[0];
  }
  return '';
}
function haQuanto(iso, agora) {
  const h = (ms(agora) - ms(iso)) / HORA;
  return h < 48 ? Math.max(1, Math.floor(h)) + ' h' : Math.floor(h / 24) + ' dias';
}

// ------------------------------------------------------------------ um canal
const ETAPA = { espera: 1, aprovada: 2, falhou: 2, com_video: 3, pronta: 4 };
const FALTA = { espera: 'Falta aprovar a pauta', aprovada: 'Aprovada, falta o vídeo', falhou: 'A produção falhou', com_video: 'Vídeo pronto, falta a conferência', pronta: 'Vídeo pronto, falta o horário' };

// Código do vídeo no YouTube (11 letras), para a TV da copa mostrar a capa. '' = não está no YouTube.
function capaDe(p) {
  for (const r of p.redes || []) { const m = /(?:youtu\.be\/|\/shorts\/|[?&]v=)([\w-]{11})(?![\w-])/.exec(r.url || ''); if (m) return m[1]; }
  return '';
}
// Canais que fazem aniversário hoje: [{ canal, anos }]
function aniversarios(hoje) {
  return Object.entries(NASCEU).map(([canal, d]) => ({ canal, anos: hoje.slice(0, 4) - d.slice(0, 4), dia: d.slice(5) }))
    .filter(x => x.anos > 0 && x.dia === hoje.slice(5)).map(({ canal, anos }) => ({ canal, anos }));
}

// pautas = lidas agora (inteiras) · abertas = resumos do Painel · posts = L.interpretar… · runs/jobs = Actions
function montarCanal(perfil, { pautas = [], abertas = [], posts = [], runs = [], runsMidia = [], jobs = {}, cotas = null, agora = new Date().toISOString(), erro = '' }) {
  const cfg = CANAIS[perfil], hoje = D.diaDoInstante(agora), ontem = D.somarDias(hoje, -1);
  const post = new Map(posts.map(p => [p.id, p]));
  const lidas = new Map(pautas.map(p => [p.id, resumir(p)]));
  const resumos = [...lidas.values(), ...abertas.filter(r => !lidas.has(r.id))].filter(aberta).map(r => {
    // o registro de vídeos é lido na hora: corrige a pauta velha, que veio da leitura do Painel
    const x = post.get(r.id);
    if (x && x.estado === 'no_ar') return { ...r, fase: 'fora' };
    if (x && x.estado === 'agendado') return { ...r, fase: 'agendada', agendado: x.quando };
    if (x && x.estado === 'fila' && ['aprovada', 'com_video'].includes(r.fase) && !cfg.humano) return { ...r, fase: 'pronta' };
    return r;
  }).filter(aberta);

  const ativas = runs.concat(runsMidia).filter(r => r.status !== 'completed').sort((a, b) => ms(a.created_at) - ms(b.created_at));
  const trabalho = ativas.map(r => trabalhoDe(r, jobs[r.id], resumos));
  const falhas = [];
  for (const lista of [runs, runsMidia]) for (const w of L.interpretarSaude(lista, agora).workflows.filter(x => x.falhando)) {
    falhas.push({ k: (WORKFLOWS[w.nome] || [1])[0], texto: 'Falhou: ' + w.nome, url: w.ultima_falha.url, quando: w.ultima_falha.quando });
  }

  const linha = [], agenda = [], reserva = [];
  for (const r of resumos) {
    if (r.reserva && r.fase === 'pronta') { if (!r.vence || ms(r.vence) > ms(agora)) reserva.push(r); continue; }
    if (r.fase === 'agendada') { agenda.push({ id: r.id, titulo: r.titulo, quando: r.agendado }); continue; }
    const espera = r.fase === 'espera' && !!cfg.humano;
    const horas = (ms(agora) - ms(r.desde)) / HORA;
    if (!espera && horas > DIAS_ESQUECE * 24) continue;
    const rodando = trabalho.some(t => t.id === r.id);
    const estado = espera ? 'espera' : r.fase === 'falhou' ? 'falha' : horas > HORAS_PARADO && !rodando ? 'parado' : 'normal';
    linha.push({ id: r.id, titulo: r.titulo, etapa: ETAPA[r.fase], estado, rodando, desde: r.desde, criado: r.criado, vence: r.vence, palavra: r.palavra, reserva: r.reserva, falta: FALTA[r.fase] });
  }
  // agendados que só aparecem no registro de vídeos (pauta fora da janela)
  for (const p of posts) if (p.estado === 'agendado' && !agenda.some(a => a.id === p.id)) agenda.push({ id: p.id, titulo: p.titulo, quando: p.quando });
  agenda.sort((a, b) => ms(a.quando) - ms(b.quando));
  linha.sort((a, b) => ms(b.criado) - ms(a.criado));
  const ar = posts.filter(p => p.estado === 'no_ar' && p.quando && D.diaDoInstante(p.quando) >= ontem)
    .sort((a, b) => ms(b.quando) - ms(a.quando))
    .map(p => ({ id: p.id, titulo: p.titulo, quando: p.quando, hoje: D.diaDoInstante(p.quando) === hoje, capa: capaDe(p), url: ((p.redes || []).find(r => /^https:\/\//.test(r.url || '')) || {}).url || '' }));

  const hist = { 0: [], 1: [], 2: [] };
  for (const p of pautas) for (const h of p.historico || []) {
    const t = traduzirAcao(h.acao);
    if (t && !isNaN(ms(h.ts))) hist[t.k].push({ texto: t.texto + ': ' + tituloDe(p), quando: h.ts });
  }
  for (const k in hist) hist[k] = hist[k].sort((a, b) => ms(b.quando) - ms(a.quando)).slice(0, 6);

  const busca = ((cotas && cotas.padrao && cotas.padrao.cotas) || []).find(c => /busca/i.test(c.nome || '') && c.limite);
  return { id: perfil, humano: !!cfg.humano, erro: semSegredo(erro), linha, agenda, ar, trabalho, falhas, hist,
    reserva: reserva.map(({ id, titulo, vence, palavra, criado }) => ({ id, titulo, vence, palavra, criado })),
    proxima: proximaRodada(cfg.rodadas, agora), busca: busca ? { usado: busca.usado, limite: busca.limite } : null };
}

// ------------------------------------------------------------------ alertas, agenda de amanhã e resumo
const NOMES = { 'sabia-nao': 'Sabia Não?', 'giro-60': 'Giro 60', varzeiro: 'VARzeiro', 'e-voce': 'E Você?', jararaca: 'Jararaca' };
function alertasDe(c, agora) {
  const saida = [], hoje = D.diaDoInstante(agora), cfg = CANAIS[c.id];
  const por = (tipo, texto, x = {}) => saida.push({ tipo, canal: c.id, id: x.id || '', titulo: x.titulo || '', texto, url: x.url || '' });
  if (c.erro) por('leitura', 'Não deu para ler este robô agora. O que aparece é da última leitura do Painel.');
  for (const f of c.falhas) por('falha', f.texto, f);
  for (const v of c.linha) {
    const venceu = v.vence && ms(v.vence) <= ms(agora);
    if (v.estado === 'falha') por('falha', v.falta + '.', v);
    if (v.estado === 'parado') por('parado', 'Parado há ' + haQuanto(v.desde, agora) + '. ' + v.falta + (venceu ? ', e o prazo já passou.' : '.'), v);
    else if (v.estado === 'espera' && v.vence && ms(v.vence) - ms(agora) < 24 * HORA) por('validade', venceu ? 'O prazo já passou.' : 'Vence em menos de 1 dia.', v);
  }
  // texto que envelhece: só no que foi escrito em outro dia ou vai ficar guardado
  for (const v of [...c.linha.filter(v => ['espera', 'parado'].includes(v.estado)), ...c.reserva]) {
    if (v.palavra && v.criado && (D.diaDoInstante(v.criado) < hoje)) por('texto', 'O texto diz “' + v.palavra + '”, mas foi escrito em ' + D.dataBR(D.diaDoInstante(v.criado)) + '. Confira antes de sair.', v);
  }
  for (const v of c.reserva) if (v.vence && ms(v.vence) - ms(agora) < 5 * 24 * HORA) por('validade', 'O vídeo de reserva vence em ' + D.dataBR(D.diaDoInstante(v.vence)) + '.', v);
  // buraco de hoje: horários de post que já passaram (com folga) e não têm vídeo no ar
  const h = ms(agora);
  const passaram = cfg.posta.filter(x => h - ms(hoje + 'T' + x + ':00-03:00') > GRACA_POST * HORA).length;
  const saiu = c.ar.filter(a => a.hoje).length;
  if (!c.erro && saiu < passaram) por('buraco', saiu ? 'Hoje saiu ' + saiu + ' de ' + passaram + ' posts esperados até agora.' : 'Nenhum post saiu hoje, e o horário já passou.');
  return saida;
}
function amanhaDe(c, agora) {
  const cfg = CANAIS[c.id], dia = D.somarDias(D.diaDoInstante(agora), 1);
  const marcados = c.agenda.filter(a => D.diaDoInstante(a.quando) === dia).map(a => ({ titulo: a.titulo, hora: D.horaDoInstante(a.quando) }));
  const res = c.reserva.length, sobra = res ? (res === 1 ? 'Há 1 vídeo de reserva.' : 'Há ' + res + ' vídeos de reserva.') : 'Sem vídeo de reserva.';
  const faz = !cfg.estoque && !cfg.humano;   // canal que faz o vídeo no próprio dia
  return { canal: c.id, marcados, buraco: !marcados.length && !faz,
    texto: marcados.length ? '' : faz ? 'Feito no próprio dia. ' + sobra : 'Nada marcado. ' + (cfg.humano ? 'Depende do seu ok. ' : '') + sobra };
}

// O Fafito não faz vídeo com pauta: aqui só interessa se algum robô dele falhou. Teste rodado à mão não conta.
function montarFafito(runs, agora) {
  if (!runs) return { lido: false, falhas: [] };
  const ruins = L.interpretarSaude(runs, agora).workflows.filter(w => w.falhando && !L.ehTeste(w.nome));
  return { lido: true, falhas: ruins.map(w => ({ texto: 'Falhou: ' + w.nome, url: w.ultima_falha.url, quando: w.ultima_falha.quando })) };
}

// Placar "dias sem erro" (sala Servidores). painel = último erro do histórico inteiro (lido pelo Painel);
// runs = execuções lidas agora (pega um erro mais novo). Dias pelo calendário de Brasília: errou hoje = 0.
// Quem nunca errou conta desde que nasceu. dias null = não deu para saber: o total também fica sem número.
function semErro(lidos, agora) {
  const hoje = D.diaDoInstante(agora), robos = {};
  for (const canal of Object.keys(NASCEU)) {
    const { ultimo_erro: antes = null, runs = null } = lidos[canal] || {}, novo = L.ultimaFalha(runs);
    const u = novo && (!antes || !antes.quando || ms(novo.quando) > ms(antes.quando)) ? novo : antes;
    const desde = !u ? '' : u.quando ? D.diaDoInstante(u.quando) : NASCEU[canal];
    robos[canal] = { dias: desde ? Math.max(0, Math.round((Date.parse(hoje) - Date.parse(desde)) / 864e5)) : null, nome: u && u.quando ? u.nome : '', quando: u ? u.quando : '', url: u && u.quando ? u.url : '' };
  }
  const dias = Object.values(robos).map(r => r.dias);
  return { dias: dias.includes(null) ? null : Math.min(...dias), robos };
}

// numeros = numerosDaSemana (vem do Painel) · fafito = montarFafito
function montarEscritorio({ canais, agora = new Date().toISOString(), avisos = [], numeros = null, fafito = null, sem_erro = null }) {
  const alertas = canais.flatMap(c => alertasDe(c, agora));
  const conta = (f) => canais.reduce((n, c) => n + f(c), 0);
  return {
    ok: true, lido_em: agora, rodando: canais.some(c => c.trabalho.length > 0), canais, alertas, amanha: canais.map(c => amanhaDe(c, agora)),
    resumo: { no_ar: conta(c => c.ar.length), espera: conta(c => c.linha.filter(v => v.estado === 'espera').length),
      parados: conta(c => c.linha.filter(v => v.estado === 'parado').length), falhas: alertas.filter(a => a.tipo === 'falha').length },
    nomes: NOMES, avisos: avisos.map(semSegredo), numeros, fafito, sem_erro, aniversarios: aniversarios(D.diaDoInstante(agora)),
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
const execucoes = (repo, token) => lerJson('/repos/' + repo + '/actions/runs?per_page=40', token).then(j => j.workflow_runs || []);

// Pautas de um canal: as mais novas (até ontem) + as que o Painel viu abertas, até o teto de pedidos.
async function lerPautas(perfil, repo, token, hoje, idsAbertas) {
  const desde = D.somarDias(hoje, -2);
  const nomes = (await lerJson('/repos/' + repo + '/contents/pautas', token)).map(x => x.name).filter(n => /^[A-Z]\d{6}-\d+\.json$/.test(n));
  const quero = nomes.filter(n => L.dataDoId(n) >= desde || idsAbertas.includes(n.slice(0, -5)))
    .sort((a, b) => b.localeCompare(a, 'pt', { numeric: true })).slice(0, perfil === 'jararaca' ? MAX_PAUTAS.jararaca : MAX_PAUTAS.motor);
  const pautas = await Promise.all(quero.map(async n => {
    try { return JSON.parse(await L.lerArquivo(repo, 'pautas/' + n, token)); } catch { return null; } // pauta quebrada: pula
  }));
  return pautas.filter(Boolean);
}

// base = vivo.json (pode ser null). Um robô que não responde fica com a leitura do Painel e um aviso;
// se NENHUM responder, lança erro (nunca mostra dado inventado).
async function lerEscritorio(base, token, agora = new Date().toISOString()) {
  const painel = ((base || {}).robos || {}).robos || {}, hoje = D.diaDoInstante(agora), avisos = [];
  const repos = Object.fromEntries(((((base || {}).dados || {}).config || {}).robos || []).map(r => [r.perfil, r.repo]));
  const lerFafito = repos.fafito ? execucoes(repos.fafito, token).catch(() => null) : null;
  const lidos = await Promise.all(Object.keys(CANAIS).map(async perfil => {
    const antes = painel[perfil] || {}, repo = repos[perfil], abertas = antes.abertas || [];
    const x = { perfil, repo, abertas, cotas: antes.cotas || null, posts: antes.posts || [], agora };
    if (!repo) return { ...x, erro: 'sem endereço no config.yml' };
    try {
      const jara = perfil === 'jararaca';
      const [pautas, runs, videos, runsMidia] = await Promise.all([
        lerPautas(perfil, repo, token, hoje, abertas.map(r => r.id)), execucoes(repo, token),
        jara ? null : L.lerArquivo(repo, 'dados/videos.jsonl', token),
        jara ? execucoes(MIDIA, token).catch(e => { avisos.push('Não deu para ler a montagem dos vídeos do Jararaca: ' + e.message); return []; }) : [],
      ]);
      const agoraPosts = jara ? L.interpretarJararaca(pautas, agora) : L.interpretarMotor(perfil, videos, pautas, agora);
      const vistos = new Set([...pautas.map(p => p.id), ...agoraPosts.map(p => p.id)]);
      return { ...x, pautas, runs, runsMidia, posts: agoraPosts.concat(x.posts.filter(p => !vistos.has(p.id))) };
    } catch (e) { return { ...x, erro: e.message }; }
  }));
  if (lidos.every(x => x.erro)) throw new Error(lidos[0].erro);
  // passos do que está rodando agora (os mais antigos primeiro, até o teto)
  const jobs = {};
  const rodando = lidos.flatMap(x => [...(x.runs || []).map(r => [x.repo, r]), ...(x.runsMidia || []).map(r => [MIDIA, r])]).filter(([, r]) => r.status === 'in_progress')
    .sort((a, b) => ms(a[1].created_at) - ms(b[1].created_at)).slice(0, MAX_JOBS);
  await Promise.all(rodando.map(async ([repo, r]) => {
    try { jobs[r.id] = (await lerJson('/repos/' + repo + '/actions/runs/' + r.id + '/jobs', token)).jobs; } catch { /* sem os passos: mostra só a tarefa */ }
  }));
  const runsFafito = await lerFafito, bots = Object.fromEntries(((((base || {}).dados || {}).config || {}).robos || []).map(r => [r.perfil, r.bot || '']));
  const erros = Object.fromEntries(Object.keys(NASCEU).map(p => [p, { ultimo_erro: (painel[p] || {}).ultimo_erro, runs: p === 'fafito' ? runsFafito : (lidos.find(x => x.perfil === p) || {}).runs }]));
  return montarEscritorio({ canais: lidos.map(({ perfil, ...x }) => ({ ...montarCanal(perfil, { ...x, jobs }), bot: bots[perfil] || '' })), agora, avisos, sem_erro: semErro(erros, agora),
    numeros: (base || {}).numeros || null, fafito: montarFafito(runsFafito, agora) });
}

module.exports = { CANAIS, WORKFLOWS, NASCEU, aniversarios, montarFafito, semErro, resumir, aberta, palavraQueEnvelhece, traduzirAcao, montarCanal, montarEscritorio, lerAbertas, lerEscritorio };
