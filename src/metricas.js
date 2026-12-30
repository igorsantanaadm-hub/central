// 📊 Métricas: lê os números que CADA ROBÔ já coleta e grava no próprio repositório (só leitura).
// A central não fala com Instagram, TikTok, YouTube nem Buffer: quem coleta são os robôs.
//
//   Jararaca             → metricas/ultimo.json (Instagram: posts + seguidores) e metricas/AAAA-MM-DD.json (histórico)
//                          + dados/metricas.jsonl (Facebook, TikTok e YouTube, desde 04/12/2026; X desde 07/12/2026)
//   Sabia, Giro, VARzeiro, E Você?, Fafito → dados/metricas.jsonl (uma linha por leitura de um post numa rede)
//   Todos os robôs       → dados/seguidores.jsonl (uma linha por rede e por dia: { data, dia, rede, n }, desde 04/12/2026)
//   Fafito               → dados/metricas.jsonl (TikTok e X pelo Buffer) e dados/seguidores.jsonl (Telegram)
//
// Tudo vira o mesmo formato (normalizado), usado pela aba Métricas:
//   { perfil: { ok, erro, coleta, redes, ultima_coleta, posts: [post], seguidores: [{ dia, rede, n }] } }
//   post = { id, rede, titulo, publicado (ISO), link, visualizacoes, alcance, curtidas, comentarios,
//            compartilhamentos, salvamentos }   (número ausente = null)
//          + formato e tema, quando o robô grava (Fafito não grava)

const L = require('./leitura');

// De onde vêm os números de cada perfil. repo = "dono/nome" no GitHub.
const FONTES = {
  jararaca: { repo: 'igorsantanaadm-hub/Jararaca', formato: 'jararaca' },
  'sabia-nao': { repo: 'igorsantanaadm-hub/sabia-nao', formato: 'jsonl' },
  'giro-60': { repo: 'igorsantanaadm-hub/giro60', formato: 'jsonl' },
  varzeiro: { repo: 'igorsantanaadm-hub/varzeiro', formato: 'jsonl' },
  'e-voce': { repo: 'igorsantanaadm-hub/e-voce', formato: 'jsonl' },
  fafito: { repo: 'igorsantanaadm-hub/fafito-ofertas', formato: 'jsonl' }, // TikTok e X pelo Buffer (desde 04/12/2026)
};

const NUMEROS = ['visualizacoes', 'alcance', 'curtidas', 'comentarios', 'compartilhamentos', 'salvamentos'];

// Cada rede (e cada versão do coletor) chama o mesmo número de um jeito. Aqui tudo vira o nome em português.
const SINONIMOS = {
  visualizacoes: ['visualizacoes', 'views', 'video_views', 'fb_reels_total_plays', 'blue_reels_play_count', 'plays'],
  alcance: ['alcance', 'reach'],
  curtidas: ['curtidas', 'likes', 'like_count'],
  comentarios: ['comentarios', 'comments', 'comments_count'],
  compartilhamentos: ['compartilhamentos', 'shares'],
  salvamentos: ['salvamentos', 'saved'],
};

// Número de verdade (0 vale; texto, objeto e null não)
// O Buffer chama o X de "twitter" (Jararaca grava assim); o Fafito já grava "x". Tudo vira "x".
const nomeRede = (r) => (String(r) === 'twitter' ? 'x' : String(r));

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Tira os números de uma leitura, venha ela no formato novo ({ numeros: {...} }) ou no antigo (campos soltos)
function numerosDaLinha(linha) {
  const fonte = linha.numeros && typeof linha.numeros === 'object' ? { ...linha, ...linha.numeros } : linha;
  const out = {};
  for (const [nome, nomes] of Object.entries(SINONIMOS)) {
    for (const n of nomes) {
      const v = num(fonte[n]);
      if (v !== null) { out[nome] = v; break; }
    }
  }
  return out;
}

// Instante menos algumas horas, em ISO (para achar quando o post saiu)
function menosHoras(iso, horas) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t) || !Number.isFinite(horas)) return null;
  return new Date(t - horas * 3600000).toISOString();
}

// dados/metricas.jsonl (Sabia, Giro, VARzeiro, E Você?). O mesmo post é lido várias vezes (uma por dia):
// junta as leituras em ordem de data, e um número só é trocado por outro número (leitura vazia não apaga o que já se sabia).
function interpretarJsonl(texto) {
  const porPost = new Map();
  let ultima = null;
  const linhas = String(texto || '').split('\n').map(l => l.trim()).filter(Boolean);
  const lidas = [];
  for (const l of linhas) {
    try { lidas.push(JSON.parse(l)); } catch { /* linha quebrada: pula */ }
  }
  lidas.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  for (const x of lidas) {
    const id = x.id || x.video_id;
    if (!id || !x.rede) continue;
    if (x.data && (!ultima || x.data > ultima)) ultima = x.data;
    if (x.erro) continue; // ex.: "post ainda não saiu no Buffer"
    const rede = nomeRede(x.rede);
    const chave = id + '|' + rede;
    const horas = num(x.horas_no_ar) !== null ? x.horas_no_ar : num(x.idade_horas);
    const p = porPost.get(chave) || { id, rede, titulo: '', publicado: null, link: '' };
    if (x.titulo) p.titulo = L.semEntidades(x.titulo);
    if (!p.publicado && horas !== null && horas >= 0) p.publicado = menosHoras(x.data, horas);
    // formato e tema do post, com o nome que cada robô usa (radar de formatos, 30/12/2026)
    const formato = x.modelo || x.formato || x.edicao, tema = x.editoria || x.categoria;
    if (formato) p.formato = String(formato);
    if (tema) p.tema = String(tema);
    if (x.link || x.permalink) p.link = x.link || x.permalink;
    Object.assign(p, numerosDaLinha(x));
    porPost.set(chave, p);
  }
  return { posts: [...porPost.values()].map(completar), ultima_coleta: ultima };
}

// metricas/ultimo.json do Jararaca (só Instagram; tem também os seguidores da conta)
function interpretarJararaca(json) {
  const j = json || {};
  const posts = (j.posts || []).filter(p => !p.erro && p.id).map(p => completar({
    id: p.id, rede: 'instagram', titulo: L.semEntidades(p.titulo), publicado: isoOuNull(p.publicado),
    link: p.permalink || '', ...numerosDaLinha(p),
  }));
  return { posts, ultima_coleta: j.coletado || null, seguidores: num(j.conta && j.conta.seguidores) };
}

// dados/seguidores.jsonl de qualquer robô → [{ dia, rede, n }], um ponto por rede e por dia (o mais novo do dia vale).
// "dia" é a data de Brasília que o robô grava; linha sem "dia" usa a data de Brasília do "data".
function interpretarSeguidores(texto) {
  const pontos = [];
  for (const l of String(texto || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    let x;
    try { x = JSON.parse(l); } catch { continue; } // linha quebrada: pula
    const n = num(x && x.n);
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(x && x.dia)) ? x.dia : diaBR(x && x.data);
    if (n === null || n < 0 || !dia || !x.rede) continue;
    pontos.push({ dia, rede: nomeRede(x.rede), n });
  }
  return juntarSeguidores([], pontos);
}

// Junta duas listas de pontos de seguidores: o mesmo dia e rede fica uma vez só (vale o da 2ª lista)
function juntarSeguidores(a, b) {
  const m = new Map();
  for (const p of [...(a || []), ...(b || [])]) m.set(p.dia + '|' + p.rede, p);
  return [...m.values()].sort((x, y) => x.dia.localeCompare(y.dia) || x.rede.localeCompare(y.rede));
}

// ISO → data de Brasília (AAAA-MM-DD). Data que não dá para ler = null.
function diaBR(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(t)) : null;
}

// "2026-11-15T15:51:41+0000" (formato da Meta) → ISO. Data que não dá para ler = null.
function isoOuNull(texto) {
  if (!texto) return null;
  const t = Date.parse(String(texto).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

// Garante todos os campos de número (null = a rede não informou)
function completar(p) {
  for (const n of NUMEROS) if (!(n in p)) p[n] = null;
  return p;
}

// Lê um perfil. Nunca lança erro: problema vira { ok: false, erro }.
async function lerMetricasPerfil(perfil, token) {
  const f = FONTES[perfil];
  const base = { ok: true, erro: '', coleta: true, repo: f ? f.repo : '', redes: [], ultima_coleta: null, posts: [], seguidores: [] };
  if (!f || f.formato === 'nenhum') return { ...base, coleta: false };
  try {
    if (f.formato === 'jsonl') {
      const texto = await L.lerArquivo(f.repo, 'dados/metricas.jsonl', token);
      Object.assign(base, interpretarJsonl(texto));
    } else {
      const texto = await L.lerArquivo(f.repo, 'metricas/ultimo.json', token);
      const r = interpretarJararaca(texto ? JSON.parse(texto) : null);
      base.posts = r.posts;
      base.ultima_coleta = r.ultima_coleta;
      base.seguidores = await historicoJararaca(f.repo, token, r);
      // Facebook, TikTok e YouTube do Jararaca (coletor diário, desde 04/12/2026)
      const outras = interpretarJsonl(await L.lerArquivo(f.repo, 'dados/metricas.jsonl', token));
      base.posts = base.posts.concat(outras.posts);
      if (outras.ultima_coleta && (!base.ultima_coleta || outras.ultima_coleta > base.ultima_coleta)) base.ultima_coleta = outras.ultima_coleta;
    }
    // seguidores de cada rede, 1 por dia (todos os robôs). Arquivo que ainda não existe = nada a juntar.
    const seg = interpretarSeguidores(await L.lerArquivo(f.repo, 'dados/seguidores.jsonl', token));
    base.seguidores = juntarSeguidores(base.seguidores, seg);
    base.redes = [...new Set(base.posts.map(p => p.rede))].sort();
    return base;
  } catch (e) {
    return { ...base, ok: false, erro: e.message };
  }
}

// Seguidores do Jararaca ao longo do tempo: um arquivo metricas/AAAA-MM-DD.json por dia de coleta (lê os 10 últimos)
async function historicoJararaca(repo, token, atual) {
  const lista = JSON.parse((await L.lerArquivo(repo, 'metricas', token)) || '[]');
  const dias = (Array.isArray(lista) ? lista : []).map(x => x.name).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(-10);
  const hist = await Promise.all(dias.map(async n => {
    try {
      const j = JSON.parse(await L.lerArquivo(repo, 'metricas/' + n, token));
      return { dia: n.slice(0, 10), rede: 'instagram', n: num(j && j.conta && j.conta.seguidores) };
    } catch { return null; }
  }));
  const pontos = hist.filter(h => h && h.n !== null);
  if (atual.seguidores !== null && atual.ultima_coleta) {
    const dia = atual.ultima_coleta.slice(0, 10);
    if (!pontos.some(p => p.dia === dia)) pontos.push({ dia, rede: 'instagram', n: atual.seguidores });
  }
  return pontos.sort((a, b) => a.dia.localeCompare(b.dia));
}

// Lê todos os perfis em paralelo
async function lerMetricas(token) {
  const resultado = { lido_em: new Date().toISOString(), perfis: {} };
  await Promise.all(Object.keys(FONTES).map(async p => { resultado.perfis[p] = await lerMetricasPerfil(p, token); }));
  return resultado;
}

module.exports = { FONTES, NUMEROS, numerosDaLinha, interpretarJsonl, interpretarJararaca, interpretarSeguidores, juntarSeguidores, lerMetricasPerfil, lerMetricas };
