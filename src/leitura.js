// 📖 Leitura dos robôs: busca na API do GitHub e traduz para o formato da central.
// SÓ LEITURA (token GH_LEITURA: Contents e Actions read). Nunca escreve nos robôs.
//
// Este arquivo não usa nada do computador (nem arquivos, nem pastas): por isso roda em dois lugares:
//   • no GitHub Actions, por src/robos.js (leitura completa, de 3 em 3 horas mais ou menos);
//   • na Cloudflare, por functions/api/vivo.js (leitura "ao vivo", quando a página é aberta).
//
// Cada robô guarda as coisas de um jeito; as funções "interpretar…" traduzem tudo para o mesmo formato de post:
//   { perfil, id, titulo, quando (data/hora ISO), estado, redes: [{ rede, estado, url }] }
// estado: "esperando" (seu ok) · "fila" (aprovado, sem horário) · "agendado" · "no_ar"

const D = require('./datas');
const { semSegredo } = require('./riscos');

// Qual "tradutor" serve para cada perfil (os robôs nasceram de bases diferentes)
const TIPO_ROBO = { 'sabia-nao': 'motor', 'giro-60': 'motor', varzeiro: 'motor', 'e-voce': 'motor', jararaca: 'jararaca', fafito: 'fafito' };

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

// Título sem o " | Giro 60" (ou "| VARzeiro", "| E Você?") do fim (o perfil já aparece no cartão)
const limparTitulo = (t) => semEntidades(t).replace(/\s*\|\s*(Giro 60|VARzeiro|E Você\?|Arquivo [^|]*#\d+)\s*$/i, '').trim();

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
// Vigia de riscos (10/12/2026): cotas que o robô anota no próprio repositório (só leitura).
// { padrao: dados/cotas.json, imagens: dados/cota_imagens.json (antigo, só do Sabia) }; arquivo que não existe = null.
// Nunca lança erro: problema aqui não pode derrubar a leitura do robô.
async function lerCotas(repo, token) {
  const ler = async (caminho) => {
    try { const t = await lerArquivo(repo, caminho, token); return t ? JSON.parse(t) : null; } catch { return null; }
  };
  const [padrao, imagens] = await Promise.all([ler('dados/cotas.json'), ler('dados/cota_imagens.json')]);
  // vai para vivo.json (público): o texto de erro do robô já sai limpo daqui
  if (padrao && padrao.producao && padrao.producao.ultimo_erro) padrao.producao.ultimo_erro = semSegredo(padrao.producao.ultimo_erro);
  return { padrao, imagens };
}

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

// Pautas a partir de uma data (pelo nome do arquivo, ex.: S261202-3.json). Lê os arquivos em paralelo.
// Devolve também os ids lidos (para a leitura ao vivo saber o que já conferiu).
async function lerPautasRecentes(repo, token, desde) {
  const lista = JSON.parse((await lerArquivo(repo, 'pautas', token)) || '[]');
  const nomes = (Array.isArray(lista) ? lista : []).map(x => x.name)
    .filter(n => /\.json$/.test(n) && dataDoId(n) >= desde);
  const pautas = await Promise.all(nomes.map(async n => {
    try { return JSON.parse(await lerArquivo(repo, 'pautas/' + n, token)); } catch { return null; } // pauta quebrada: pula
  }));
  return pautas.filter(Boolean);
}

// Lê um robô. dias = quantos dias de pautas para trás. Devolve { posts, vistos }:
// vistos = ids que esta leitura conferiu (pauta lida ou vídeo no videos.jsonl), mesmo os que não viraram post.
async function lerRobo(perfil, repo, token, hoje, dias = DIAS_ATRAS) {
  const tipo = TIPO_ROBO[perfil];
  const desde = D.somarDias(hoje, -dias);
  if (tipo === 'motor') {
    const [videos, pautas] = await Promise.all([lerArquivo(repo, 'dados/videos.jsonl', token), lerPautasRecentes(repo, token, desde)]);
    const vistos = new Set(pautas.map(p => p.id));
    for (const m of String(videos || '').matchAll(/"video_id"\s*:\s*"([^"]+)"/g)) vistos.add(m[1]);
    return { posts: interpretarMotor(perfil, videos, pautas), vistos };
  }
  if (tipo === 'jararaca') {
    const pautas = await lerPautasRecentes(repo, token, desde);
    return { posts: interpretarJararaca(pautas), vistos: new Set(pautas.map(p => p.id)) };
  }
  if (tipo === 'fafito') {
    const posts = interpretarFafito(JSON.parse((await lerArquivo(repo, 'channels/videos_log.json', token)) || '[]'));
    return { posts, vistos: new Set(posts.map(p => p.id)) };
  }
  throw new Error('não sei ler este robô (perfil ' + perfil + ')');
}

// Placar "dias sem erro" do escritório (31/12/2026). Teste rodado à mão não conta como erro.
const ehTeste = (nome) => /^testa?r?e?\b|\(teste\)/i.test(String(nome || ''));
// A falha mais nova de uma lista de execuções: { quando, nome, url } ou null
function ultimaFalha(runs) {
  const f = (Array.isArray(runs) ? runs : []).filter(r => r && r.created_at && FALHAS.includes(r.conclusion) && !ehTeste(r.name))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
  return f ? { quando: f.created_at, nome: f.name || '', url: f.html_url || '' } : null;
}
// Procura no histórico inteiro do robô. { quando: '' } = nunca falhou · null = não deu para ler
async function lerUltimoErro(repo, token) {
  try {
    const listas = await Promise.all(FALHAS.map(async s => {
      const r = await fetch('https://api.github.com/repos/' + repo + '/actions/runs?per_page=30&status=' + s, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'central-painel', 'X-GitHub-Api-Version': '2022-11-28' },
        signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('o GitHub respondeu ' + r.status);
      return (await r.json()).workflow_runs || [];
    }));
    return ultimaFalha(listas.flat()) || { quando: '', nome: '', url: '' };
  } catch { return null; }
}

// Saúde de um robô, sem nunca lançar erro (erro vira estado "erro")
async function lerSaude(repo, token, agora, paradoHoras) {
  try {
    return { ok: true, erro: '', repo, ...interpretarSaude(await lerExecucoes(repo, token), agora, paradoHoras || 26) };
  } catch (e) {
    return { ok: false, erro: e.message, repo, estado: 'erro', workflows: [] };
  }
}

module.exports = {
  TIPO_ROBO, DIAS_ATRAS, semEntidades, limparTitulo, dataDoId, interpretarMotor, interpretarJararaca, interpretarFafito,
  ehTeste, ultimaFalha, lerUltimoErro, interpretarSaude, lerArquivo, lerCotas, lerExecucoes, lerPautasRecentes, lerRobo, lerSaude,
};
