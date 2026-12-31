// 🔢 Números da semana que aparecem nos telões do escritório (página escritorio.html).
// Sem fs: só faz conta. Views = a MESMA conta da aba Métricas ("Comparação: últimos 7 dias"):
// posts que saíram nos últimos 7 dias, somando as visualizações de todas as redes.
// Quem não tem número fica com null ("sem dado" na tela): nunca zero inventado.

const D = require('./datas');

const DIAS = 7;
const inicioDaSemana = (hoje) => D.somarDias(hoje, 1 - DIAS);
const naSemana = (iso, hoje) => {
  if (!iso || isNaN(Date.parse(iso))) return false;
  const dia = D.diaDoInstante(iso);
  return dia >= inicioDaSemana(hoje) && dia <= hoje;
};

// logs = conteúdo de channels/*/posts_log.json do Fafito. A mesma oferta em dois canais conta uma vez só.
function contarOfertas(logs, hoje) {
  const ids = new Set();
  for (const log of logs) for (const p of Array.isArray(log) ? log : []) if (p && p.itemId && naSemana(p.postado_em, hoje)) ids.add(String(p.itemId));
  return ids.size;
}

// O vídeo mais visto de cada canal, de todos os tempos (soma das redes). O Fafito fica fora: os posts dele são ofertas.
function maisVistos(metricas) {
  const tops = {};
  for (const [perfil, x] of Object.entries((metricas && metricas.perfis) || {})) {
    if (perfil === 'fafito') continue;
    const porId = new Map();
    for (const p of (x && x.posts) || []) {
      if (!/^[A-Z]\d{6}-\d+$/.test(p.id) || !Number.isFinite(p.visualizacoes)) continue;
      const v = porId.get(p.id) || { id: p.id, titulo: '', views: 0 };
      v.views += p.visualizacoes;
      v.titulo = v.titulo || p.titulo || '';
      porId.set(p.id, v);
    }
    const top = [...porId.values()].sort((a, b) => b.views - a.views || a.id.localeCompare(b.id))[0];
    if (top && top.views > 0) tops[perfil] = top;
  }
  return tops;
}

// metricas = cache/metricas.json · robos = cache/robos.json (qualquer um pode ser null)
// metas = config.yml → metas_views_semana · capas = nomes dos arquivos de cache/capas
function numerosDaSemana(metricas, robos, hoje, { metas = {}, capas = [] } = {}) {
  const views = {}, perfis = (metricas && metricas.perfis) || {};
  let coleta = '';
  for (const [perfil, x] of Object.entries(perfis)) {
    const valores = ((x && x.posts) || []).filter(p => naSemana(p.publicado, hoje)).map(p => p.visualizacoes).filter(Number.isFinite);
    views[perfil] = valores.length ? valores.reduce((a, b) => a + b, 0) : null;
    if (x && x.ultima_coleta && x.ultima_coleta > coleta) coleta = x.ultima_coleta;
  }
  const tops = maisVistos(metricas);
  for (const t of Object.values(tops)) t.capa = capas.includes(t.id + '.jpg') ? 'capas/' + t.id + '.jpg' : '';
  const fafito = ((robos && robos.robos) || {}).fafito || {};
  return { de: inicioDaSemana(hoje), ate: hoje, coleta, views, ofertas: Number.isFinite(fafito.ofertas) ? fafito.ofertas : null, metas: metas || {}, tops };
}

module.exports = { contarOfertas, maisVistos, numerosDaSemana };
