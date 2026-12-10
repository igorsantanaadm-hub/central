// 🚨 Vigia de riscos (pedido do Igor em 10/12/2026: "o Sabia não ia ficar sem vídeo porque acabou a cota… isso não pode acontecer").
// A saúde dos robôs (aba Robôs) só vê se o Actions deu ❌. Aqui a pergunta é outra: o vídeo vai sair?
//
//   1. Vídeo garantido (perfil de estoque, ex.: Sabia): até quando há vídeo agendado. 🔴 se acaba em menos de estoque_horas.
//   2. Silêncio (perfil do dia a dia, ex.: Giro 60): 🔴 se nenhum post saiu nas últimas sem_post_horas.
//   3. Cotas que o robô anota (dados/cotas.json, e o antigo dados/cota_imagens.json do Sabia):
//      🔴 cota esgotada nas últimas 24 h ou produções seguidas falhando; 🟠 cota em 80% ou arquivo parado há mais de 48 h.
//   4. Contas compartilhadas: a mesma conta de cota em robôs diferentes (um robô pode esgotar a do outro).
//
// Sem fs e sem internet: roda no Actions (painel, mensagem da manhã) e na Cloudflare (leitura ao vivo).
// Regras por perfil em config.yml → vigia.

const D = require('./datas');

const HORA = 3600000;
const horasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / HORA;
const valido = (iso) => !!iso && Number.isFinite(Date.parse(iso));

// "qui 11/12 19:00" (Brasília)
function quandoCurto(iso) {
  const dia = D.diaDoInstante(iso);
  return D.diaSemana(dia) + ' ' + D.dataBR(dia) + ' ' + D.horaDoInstante(iso);
}
// 30 → "30 h"; 50 → "2 dias"
const duracao = (h) => (h < 48 ? Math.max(0, Math.round(h)) + ' h' : Math.round(h / 24) + ' dias');

// Texto vindo do robô vai para a página pública: curto e sem nada com cara de chave
function semSegredo(texto) {
  return String(texto || '')
    .replace(/(ghp_|github_pat_|gho_|sk-|AIza|EAA)[A-Za-z0-9_\-]{8,}/g, '[oculto]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/g, '[oculto]')
    .replace(/\s+/g, ' ').trim().slice(0, 120);
}

// ------------------------------------------------------------------ 1 e 2: posts
// posts = os da leitura dos robôs ({ quando, estado: esperando|fila|agendado|no_ar })
function riscosDePosts(perfil, posts, regra, agora) {
  const out = [];
  const info = {};
  const comHora = (posts || []).filter(p => valido(p.quando));
  const futuros = comHora.filter(p => p.estado === 'agendado' && Date.parse(p.quando) > Date.parse(agora));
  const noAr = comHora.filter(p => p.estado === 'no_ar' && Date.parse(p.quando) <= Date.parse(agora));
  if (futuros.length) info.garantido_ate = futuros.map(p => p.quando).sort().pop();
  if (noAr.length) info.ultimo_post = noAr.map(p => p.quando).sort().pop();

  if (regra.estoque_horas) {
    const h = info.garantido_ate ? horasEntre(agora, info.garantido_ate) : 0;
    const txt = info.garantido_ate
      ? 'vídeos agendados só até ' + quandoCurto(info.garantido_ate) + ' (' + duracao(h) + ')'
      : 'nenhum vídeo agendado daqui para frente';
    if (h < regra.estoque_horas) out.push({ perfil, nivel: 'vermelho', tipo: 'estoque', texto: txt + ': vai ficar sem vídeo' });
    else if (h < 2 * regra.estoque_horas) out.push({ perfil, nivel: 'amarelo', tipo: 'estoque', texto: txt });
  }
  if (regra.sem_post_horas) {
    const h = info.ultimo_post ? horasEntre(info.ultimo_post, agora) : Infinity;
    if (h > regra.sem_post_horas) {
      out.push({ perfil, nivel: 'vermelho', tipo: 'silencio',
        texto: info.ultimo_post ? 'nenhum post há ' + duracao(h) + ' (último: ' + quandoCurto(info.ultimo_post) + ')' : 'nenhum post nos últimos dias' });
    }
  }
  return { riscos: out, info };
}

// ------------------------------------------------------------------ 3: cotas anotadas pelo robô
// cotas = { padrao: conteúdo de dados/cotas.json ou null, imagens: conteúdo de dados/cota_imagens.json ou null }
function riscosDeCotas(perfil, cotas, agora) {
  const out = [];
  const c = cotas || {};
  const recente = (iso) => valido(iso) && horasEntre(iso, agora) >= 0 && horasEntre(iso, agora) < 24;

  // formato antigo do Sabia
  if (c.imagens && recente(c.imagens.esgotada_em)) {
    out.push({ perfil, nivel: 'vermelho', tipo: 'cota', texto: 'cota de imagens (Cloudflare) esgotada ' + quandoCurto(c.imagens.esgotada_em) + ': produção pausada' });
  }

  const p = c.padrao;
  if (p && typeof p === 'object') {
    if (!valido(p.atualizado_em) || horasEntre(p.atualizado_em, agora) > 48) {
      out.push({ perfil, nivel: 'amarelo', tipo: 'cota', texto: 'o robô não atualiza as cotas (dados/cotas.json) há mais de 48 h' });
    } else {
      for (const q of Array.isArray(p.cotas) ? p.cotas : []) {
        if (!q || !q.nome) continue;
        const nome = semSegredo(q.nome);
        const voltou = valido(q.zera_em) && Date.parse(q.zera_em) <= Date.parse(agora);
        const usado = typeof q.usado === 'number' ? q.usado : null, limite = typeof q.limite === 'number' && q.limite > 0 ? q.limite : null;
        if (!voltou && (recente(q.esgotada_em) || (usado !== null && limite && usado >= limite))) {
          out.push({ perfil, nivel: 'vermelho', tipo: 'cota', texto: 'cota esgotada: ' + nome + (valido(q.zera_em) ? ' (volta ' + quandoCurto(q.zera_em) + ')' : '') });
        } else if (!voltou && usado !== null && limite && usado >= 0.8 * limite) {
          out.push({ perfil, nivel: 'amarelo', tipo: 'cota', texto: nome + ': ' + Math.round(usado / limite * 100) + '% da cota de hoje já usada' });
        }
      }
      const prod = p.producao || {};
      if (typeof prod.falhas_seguidas === 'number' && prod.falhas_seguidas >= 2) {
        out.push({ perfil, nivel: 'vermelho', tipo: 'producao',
          texto: prod.falhas_seguidas + ' produções seguidas falharam' + (prod.ultimo_erro ? ': ' + semSegredo(prod.ultimo_erro) : '') });
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ 4: contas compartilhadas
// Mesma "conta" de cota em mais de um robô → { conta: [perfis] }
function contasCompartilhadas(robos) {
  const m = new Map();
  for (const [perfil, r] of Object.entries(robos || {})) {
    const p = r && r.cotas && r.cotas.padrao;
    for (const q of (p && Array.isArray(p.cotas) ? p.cotas : [])) {
      if (!q || !q.conta) continue;
      const k = semSegredo(q.conta) + ' · ' + semSegredo(q.nome);
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(perfil);
    }
  }
  const out = {};
  for (const [k, s] of m) if (s.size > 1) out[k] = [...s];
  return out;
}

// ------------------------------------------------------------------ tudo
// dados = dados/ (usa config.vigia e config.robos); robos = leitura dos robôs ({ robos: { perfil: { posts, cotas } } })
// Devolve { riscos: [...], porPerfil: { perfil: { garantido_ate, ultimo_post } }, compartilhadas }
function calcularRiscos(dados, robos, agora = new Date().toISOString()) {
  const vigia = (dados.config && dados.config.vigia) || {};
  const lidos = (robos && robos.robos) || {};
  const riscos = [], porPerfil = {};
  for (const { perfil } of (dados.config && dados.config.robos) || []) {
    const r = lidos[perfil];
    if (!r) continue;
    // robô que não deu para ler: a aba Robôs já avisa; aqui não dá para julgar os posts
    const dePosts = r.ok === false ? { riscos: [], info: {} } : riscosDePosts(perfil, r.posts, vigia[perfil] || {}, agora);
    porPerfil[perfil] = dePosts.info;
    riscos.push(...dePosts.riscos, ...riscosDeCotas(perfil, r.cotas, agora));
  }
  riscos.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'vermelho' ? -1 : 1));
  return { riscos, porPerfil, compartilhadas: contasCompartilhadas(lidos) };
}

module.exports = { calcularRiscos, riscosDePosts, riscosDeCotas, contasCompartilhadas, semSegredo, quandoCurto };
