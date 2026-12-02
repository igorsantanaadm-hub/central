// 🤖 Lê o que cada robô tem pendente, agendado e publicado, para a aba "Agendados".
// SÓ LEITURA: usa a API do GitHub com o token GH_LEITURA (permissão Contents: read). Nunca escreve nos robôs.
//
// Uso (no workflow): node src/robos.js   → grava cache/robos.json (a página lê esse arquivo)
// Sem o token, ou se algum robô não puder ser lido, grava o que deu e termina com erro (o workflow avisa no Telegram).
//
// Cada robô guarda as coisas de um jeito; as funções "interpretar…" traduzem tudo para o mesmo formato de post:
//   { perfil, id, titulo, quando (data/hora ISO), estado, redes: [{ rede, estado, url }] }
// estado: "esperando" (seu ok) · "fila" (aprovado, sem horário) · "agendado" · "no_ar"

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const D = require('./datas');

const PASTA_CACHE = path.join(__dirname, '..', 'cache');
const ARQUIVO_CACHE = path.join(PASTA_CACHE, 'robos.json');
const PASTA_PREVIAS = path.join(PASTA_CACHE, 'previas'); // vídeos e artes dos posts que ainda vão sair

// Qual "tradutor" serve para cada perfil (os robôs nasceram de bases diferentes)
const TIPO_ROBO = { 'sabia-nao': 'motor', 'giro-60': 'motor', jararaca: 'jararaca', fafito: 'fafito' };

// Quantos dias para trás olhar (o calendário mostra esta semana e a próxima)
const DIAS_ATRAS = 8;

// ------------------------------------------------------------------ ajudantes
// Troca &acirc; &ccedil; &#39; etc. pelas letras (títulos do Jararaca vêm assim)
const ENTIDADES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
function semEntidades(t) {
  return String(t || '').replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    if (ENTIDADES[e.toLowerCase()]) return ENTIDADES[e.toLowerCase()];
    // letras acentuadas: aacute, ccedil, otilde… → "a" + acento
    const marca = { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈', cedil: '̧' };
    const k = Object.keys(marca).find(x => e.endsWith(x) && e.length === x.length + 1);
    return k ? (e[0] + marca[k]).normalize('NFC') : m;
  });
}

// Data de um id de pauta: "S261202-3" → "2026-12-02"
function dataDoId(id) {
  const m = /^[A-Z](\d{2})(\d{2})(\d{2})-/.exec(id || '');
  return m ? '20' + m[1] + '-' + m[2] + '-' + m[3] : '';
}

// Título sem o " | Giro 60" do fim (o perfil já aparece no cartão)
const limparTitulo = (t) => semEntidades(t).replace(/\s*\|\s*(Giro 60|Arquivo [^|]*#\d+)\s*$/i, '').trim();

// ------------------------------------------------------------------ Sabia Não? e Giro 60 ("motor")
// textoVideos = conteúdo de dados/videos.jsonl (uma linha por acontecimento: vídeo produzido, aprovado,
//               agendado ou publicado numa rede). pautas = pautas recentes (para "pauta esperando seu ok").
// agora = instante de referência: agendamento com horário já passado conta como "no ar"
// (o Buffer publica sozinho e o robô não volta para marcar "publicado").
function interpretarMotor(perfil, textoVideos, pautas = [], agora = new Date().toISOString()) {
  const videos = new Map();
  for (const linha of String(textoVideos || '').split('\n')) {
    if (!linha.trim()) continue;
    let d;
    try { d = JSON.parse(linha); } catch { continue; } // linha quebrada: ignora só ela
    if (!d.video_id) continue;
    const v = videos.get(d.video_id) || { id: d.video_id, titulo: '', redes: {}, video: null };
    if (d.titulo) v.titulo = d.titulo;
    if (d.rede) v.redes[d.rede] = d; // a linha mais nova de cada rede vale
    else v.video = d;
    videos.set(d.video_id, v);
  }

  const posts = [];
  for (const v of videos.values()) {
    const redes = [];
    for (const [rede, d] of Object.entries(v.redes)) {
      if (d.status === 'publicado') redes.push({ rede, estado: 'no_ar', url: d.url || '', quando: d.data });
      else if (d.status === 'agendado' || d.status === 'publicando') {
        const q = d.publica_em || d.data;
        redes.push({ rede, estado: new Date(q) <= new Date(agora) ? 'no_ar' : 'agendado', url: '', quando: q });
      }
      // cancelado, descartado, erro…: a rede sai do cartão
    }
    let estado, quando;
    if (redes.length) {
      estado = redes.some(r => r.estado === 'agendado') ? 'agendado' : 'no_ar';
      quando = redes.map(r => new Date(r.quando).toISOString()).sort()[0]; // o horário do post = o da 1ª rede
    } else if (v.video && v.video.status === 'aguardando_aprovacao') {
      estado = 'esperando'; quando = v.video.data;
    } else if (v.video && v.video.status === 'aprovado') {
      estado = 'fila'; quando = v.video.data;
    } else continue; // descartado ou sem informação
    posts.push({ perfil, id: v.id, titulo: limparTitulo(v.titulo) || v.id, quando, estado, tipo: 'vídeo', redes });
  }

  const porId = new Map(posts.map(p => [p.id, p]));
  for (const p of pautas) {
    if (!p || !p.id) continue;
    const titulo = limparTitulo((p.roteiro && typeof p.roteiro === 'object' && p.roteiro.titulo) || p.tema || p.id);

    // Pauta ainda sem aprovação (o vídeo nem existe): também é "esperando seu ok"
    if (p.status === 'aguardando' && !porId.has(p.id)) {
      posts.push({ perfil, id: p.id, titulo, quando: p.criada_em || p.criado || '', estado: 'esperando', tipo: 'pauta', redes: [] });
      continue;
    }

    // "agendado" na pauta = horário do Instagram e do Facebook (agendados pela recepção da Cloudflare).
    // Depois que sai, o robô apaga o campo e grava "publicado" em videos.jsonl.
    if (p.agendado && p.status !== 'descartada') {
      let post = porId.get(p.id);
      if (!post) {
        post = { perfil, id: p.id, titulo, quando: p.agendado, estado: 'agendado', tipo: 'vídeo', redes: [] };
        posts.push(post); porId.set(p.id, post);
      }
      for (const rede of ['instagram', 'facebook']) {
        if (post.redes.some(r => r.rede === rede)) continue;
        post.redes.push({ rede, estado: new Date(p.agendado) <= new Date(agora) ? 'no_ar' : 'agendado', url: '', quando: p.agendado });
      }
      post.estado = post.redes.some(r => r.estado === 'agendado') ? 'agendado' : 'no_ar';
      post.quando = post.redes.map(r => new Date(r.quando).toISOString()).sort()[0];
    }

    // Prévia: o vídeo pronto fica no Telegram (file_id); a leitura baixa depois, só dos que ainda não saíram
    const post = porId.get(p.id);
    if (post && p.video && p.video.file_id) post.fonte_previa = { tipo: 'telegram', file_id: p.video.file_id, mb: p.video.tamanho_mb || 0 };
  }
  return posts;
}

// ------------------------------------------------------------------ Jararaca
// Cada pauta é um arquivo pautas/J….json com status, "agendado" (data/hora) e "publicacao" (link no Instagram).
function interpretarJararaca(pautas, agora = new Date().toISOString()) {
  const posts = [];
  for (const p of pautas) {
    if (!p || !p.id || p.status === 'descartado') continue;
    const titulo = limparTitulo((p.pauta && (p.pauta.titulo_curto || (p.pauta.noticia && p.pauta.noticia.titulo))) || p.id);
    const base = { perfil: 'jararaca', id: p.id, titulo, tipo: p.formato || 'post' };
    // Prévia: vídeo com link público (repositório de mídia) ou a arte guardada no próprio robô
    const arte = p.arte || {};
    if (arte.video_url) base.fonte_previa = { tipo: 'url', url: arte.video_url };
    else if (Array.isArray(arte.arquivos) && arte.arquivos.length) base.fonte_previa = { tipo: 'github', caminho: arte.arquivos[0] };
    if (p.status === 'publicado') {
      const pub = p.publicacao || {};
      posts.push({ ...base, quando: pub.quando || p.criado, estado: 'no_ar', redes: [{ rede: 'instagram', estado: 'no_ar', url: pub.permalink || '' }] });
    } else if (p.agendado) {
      // agendado com horário passado e ainda não publicado: o robô está publicando (ou falhou; a saúde dos robôs avisa)
      posts.push({ ...base, quando: p.agendado, estado: new Date(p.agendado) <= new Date(agora) ? 'fila' : 'agendado', redes: [] });
    } else if (p.status === 'pendente') {
      posts.push({ ...base, quando: p.criado, estado: 'esperando', redes: [] });
    } else if (String(p.status).startsWith('aprovado')) {
      posts.push({ ...base, quando: p.criado, estado: 'fila', redes: [] });
    }
  }
  return posts;
}

// ------------------------------------------------------------------ Fafito
// channels/videos_log.json: lista dos vídeos de oferta gerados (o robô posta na hora, sem agenda).
function interpretarFafito(lista) {
  return (Array.isArray(lista) ? lista : []).filter(v => v && v.gerado_em).map(v => ({
    perfil: 'fafito', id: v.itemId || v.gerado_em, titulo: v.nome || 'oferta', quando: v.gerado_em,
    estado: 'no_ar', tipo: 'oferta' + (v.canal ? ' · ' + v.canal : ''), redes: [],
  }));
}

// ------------------------------------------------------------------ saúde (execuções do GitHub Actions)
const FALHAS = ['failure', 'timed_out', 'startup_failure']; // "cancelled" não é falha (fila trocada, você cancelou…)
const HORAS_FALHA_RECENTE = 48; // falha mais velha que isso aparece na aba, mas não acende o vermelho

// runs = lista "workflow_runs" da API (mais novas primeiro). agora = instante de referência (ISO).
// Devolve { estado: ok|falha|parado|sem_execucao, ultima, horas_parado, workflows: [...] }
function interpretarSaude(runs, agora = new Date().toISOString(), paradoHoras = 26) {
  const lista = (Array.isArray(runs) ? runs : []).filter(r => r && r.name && r.created_at)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const horasDesde = (iso) => (new Date(agora) - new Date(iso)) / 3600000;
  const resumo = (r) => r ? { conclusao: r.status === 'completed' ? r.conclusion : r.status, quando: r.updated_at || r.created_at, url: r.html_url || '', evento: r.event || '' } : null;

  const porNome = new Map();
  for (const r of lista) {
    if (!porNome.has(r.name)) porNome.set(r.name, []);
    porNome.get(r.name).push(r);
  }
  const workflows = [];
  for (const [nome, rs] of porNome) {
    const terminadas = rs.filter(r => r.status === 'completed' && r.conclusion !== 'cancelled' && r.conclusion !== 'skipped');
    const ultimaTerminada = terminadas[0];
    const falhando = !!ultimaTerminada && FALHAS.includes(ultimaTerminada.conclusion) &&
      horasDesde(ultimaTerminada.updated_at || ultimaTerminada.created_at) <= HORAS_FALHA_RECENTE;
    workflows.push({
      nome,
      ultimo: resumo(rs[0]),
      ultimo_sucesso: resumo(terminadas.find(r => r.conclusion === 'success')),
      ultima_falha: resumo(terminadas.find(r => FALHAS.includes(r.conclusion))),
      falhando,
    });
  }
  // com falha primeiro, depois o que rodou por último
  workflows.sort((a, b) => (b.falhando - a.falhando) || (new Date(b.ultimo.quando) - new Date(a.ultimo.quando)));

  const ultima = lista.length ? lista[0].created_at : '';
  const horasParado = ultima ? Math.floor(horasDesde(ultima)) : null;
  let estado = 'ok';
  if (!ultima) estado = 'sem_execucao';
  else if (workflows.some(w => w.falhando)) estado = 'falha';
  else if (horasParado > paradoHoras) estado = 'parado';
  return { estado, ultima, horas_parado: horasParado, workflows };
}

// ------------------------------------------------------------------ leitura pela API do GitHub
async function lerArquivo(repo, caminho, token) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + caminho, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github.raw+json',
      'User-Agent': 'central-painel',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(caminho + ': o GitHub respondeu ' + r.status + (r.status === 401 || r.status === 403 ? ' (token sem acesso a este repositório?)' : ''));
  return r.text();
}

// Mesmo que lerArquivo, mas devolve os bytes (imagem). null = não existe.
async function lerBinario(repo, caminho, token) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + caminho, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'central-painel', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) return null;
  return Buffer.from(await r.arrayBuffer());
}

// Cada robô tem o seu bot, e o file_id de um vídeo só vale no bot que o mandou.
// Por isso a prévia usa o token do bot do robô (segredo próprio, opcional: sem ele, fica sem prévia de vídeo).
const TOKEN_DO_BOT = { 'sabia-nao': 'TELEGRAM_TOKEN_SABIA', 'giro-60': 'TELEGRAM_TOKEN_GIRO' };

// Baixa um vídeo do Telegram pelo file_id. O endereço tem o token: nunca vai para log nem para a página.
async function baixarDoTelegram(fileId, perfil) {
  const token = process.env[TOKEN_DO_BOT[perfil]];
  if (!token) return null;
  const r = await fetch('https://api.telegram.org/bot' + token + '/getFile?file_id=' + encodeURIComponent(fileId), { signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok || !j.result || !j.result.file_path) return null;
  const v = await fetch('https://api.telegram.org/file/bot' + token + '/' + j.result.file_path, { signal: AbortSignal.timeout(60000) });
  if (!v.ok) return null;
  return Buffer.from(await v.arrayBuffer());
}

// Só os posts que ainda vão sair (na fila ou agendados, de ontem em diante) ganham prévia: os que já saíram têm o link do post.
// Grava em cache/previas/ e põe no post o endereço relativo (ex.: "previas/S261202-2.mp4").
// Se não der para baixar, o post fica sem prévia (nunca derruba a leitura).
async function buscarPrevias(perfil, repo, posts, token, hoje = D.hojeSP(), pasta = PASTA_PREVIAS) {
  const desde = D.somarDias(hoje, -1);
  for (const p of posts) {
    const f = p.fonte_previa;
    delete p.fonte_previa;
    if (!f || !['fila', 'agendado'].includes(p.estado) || D.diaDoInstante(p.quando) < desde) continue;
    try {
      if (f.tipo === 'url') { p.previa = f.url; continue; }
      let bytes = null, ext = '';
      if (f.tipo === 'github') {
        // a arte em .jpg (quando existe) é bem mais leve que a .png
        const jpg = f.caminho.replace(/\.png$/i, '.jpg');
        if (jpg !== f.caminho) { bytes = await lerBinario(repo, jpg, token); ext = '.jpg'; }
        if (!bytes) { bytes = await lerBinario(repo, f.caminho, token); ext = path.extname(f.caminho).toLowerCase(); }
      } else if (f.tipo === 'telegram' && f.mb <= 19) { // o Telegram só entrega arquivos de até 20 MB para bot
        bytes = await baixarDoTelegram(f.file_id, perfil); ext = '.mp4';
      }
      if (!bytes) continue;
      const nome = (perfil + '-' + p.id).replace(/[^\w.-]/g, '_') + ext;
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, nome), bytes);
      p.previa = 'previas/' + nome;
    } catch (e) {
      console.log('⚠️ ' + perfil + ' ' + p.id + ': sem prévia (' + e.message + ')');
    }
  }
}

// Últimas 100 execuções de workflow do robô (só leitura: precisa de "Actions: read" no token)
async function lerExecucoes(repo, token) {
  const texto = await lerArquivoApi('/repos/' + repo + '/actions/runs?per_page=100', token);
  return JSON.parse(texto).workflow_runs || [];
}

// Chamada genérica à API do GitHub que devolve texto (JSON)
async function lerArquivoApi(caminho, token) {
  const r = await fetch('https://api.github.com' + caminho, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'central-painel', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error('execuções: o GitHub respondeu ' + r.status + (r.status === 401 || r.status === 403 || r.status === 404 ? ' (token sem "Actions: read" neste repositório?)' : ''));
  return r.text();
}

// Pautas dos últimos dias (pelo nome do arquivo, ex.: S261202-3.json)
async function lerPautasRecentes(repo, token, desde) {
  const lista = JSON.parse((await lerArquivo(repo, 'pautas', token)) || '[]');
  const nomes = (Array.isArray(lista) ? lista : []).map(x => x.name)
    .filter(n => /\.json$/.test(n) && dataDoId(n) >= desde);
  const pautas = [];
  for (const n of nomes) {
    try { pautas.push(JSON.parse(await lerArquivo(repo, 'pautas/' + n, token))); } catch { /* pauta quebrada: pula */ }
  }
  return pautas;
}

async function lerRobo(perfil, repo, token, hoje) {
  const tipo = TIPO_ROBO[perfil];
  const desde = D.somarDias(hoje, -DIAS_ATRAS);
  if (tipo === 'motor') {
    const videos = await lerArquivo(repo, 'dados/videos.jsonl', token);
    const pautas = await lerPautasRecentes(repo, token, desde);
    return interpretarMotor(perfil, videos, pautas);
  }
  if (tipo === 'jararaca') return interpretarJararaca(await lerPautasRecentes(repo, token, desde));
  if (tipo === 'fafito') return interpretarFafito(JSON.parse((await lerArquivo(repo, 'channels/videos_log.json', token)) || '[]'));
  throw new Error('não sei ler este robô (perfil ' + perfil + ')');
}

// Lê todos os robôs do config.yml. Devolve { lido_em, robos: { perfil: { ok, erro, posts } } }
async function lerTodos(config, token, hoje = D.hojeSP(), { previas = true } = {}) {
  const resultado = { lido_em: new Date().toISOString(), robos: {} };
  await Promise.all((config.robos || []).map(async ({ perfil, repo }) => {
    // Saúde: lida à parte (se os posts falharem, a saúde aparece do mesmo jeito, e vice-versa)
    let saude;
    try {
      saude = { ok: true, erro: '', repo, ...interpretarSaude(await lerExecucoes(repo, token), resultado.lido_em, config.parado_apos_horas || 26) };
    } catch (e) {
      saude = { ok: false, erro: e.message, repo, estado: 'erro', workflows: [] };
    }
    try {
      // guarda só o que interessa ao calendário (últimos dias e futuro)
      const desde = D.somarDias(hoje, -DIAS_ATRAS);
      const posts = (await lerRobo(perfil, repo, token, hoje)).filter(p => p.quando && D.diaDoInstante(p.quando) >= desde);
      if (previas) await buscarPrevias(perfil, repo, posts, token, hoje);
      else posts.forEach(p => delete p.fonte_previa);
      resultado.robos[perfil] = { ok: true, erro: '', posts, saude };
    } catch (e) {
      resultado.robos[perfil] = { ok: false, erro: e.message, posts: [], saude };
    }
  }));
  return resultado;
}

// Lê cache/robos.json (gravado por este arquivo). null = não existe (página sai sem agendados).
function lerCache(arquivo = ARQUIVO_CACHE) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return null; }
}

if (require.main === module) {
  (async () => {
    const token = process.env.GH_LEITURA;
    fs.mkdirSync(PASTA_CACHE, { recursive: true });
    fs.rmSync(PASTA_PREVIAS, { recursive: true, force: true }); // prévias velhas saem
    if (!token) {
      console.log('❌ Falta o segredo GH_LEITURA (token do GitHub só de leitura). A página sai sem os agendados.');
      process.exit(1);
    }
    const config = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'dados', 'config.yml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    // --sem-previas: só para a mensagem da manhã (não precisa baixar vídeos)
    const r = await lerTodos(config, token, D.hojeSP(), { previas: !process.argv.includes('--sem-previas') });
    fs.writeFileSync(ARQUIVO_CACHE, JSON.stringify(r));
    let falhou = false;
    for (const [perfil, x] of Object.entries(r.robos)) {
      if (x.ok) console.log('✅ ' + perfil + ': ' + x.posts.length + ' posts');
      else { falhou = true; console.log('❌ ' + perfil + ': ' + x.erro); }
      if (x.saude.ok) console.log('   saúde: ' + x.saude.estado + ' (' + x.saude.workflows.length + ' workflows)');
      else { falhou = true; console.log('❌ ' + perfil + ' (saúde): ' + x.saude.erro); }
    }
    if (falhou) process.exit(1);
  })().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
}

module.exports = { interpretarSaude, buscarPrevias, PASTA_PREVIAS, interpretarMotor, interpretarJararaca, interpretarFafito, semEntidades, lerTodos, lerCache, ARQUIVO_CACHE };
