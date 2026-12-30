// 🔎 Análise da semana — camada 1, SEM IA (aprovada pelo Igor em 10/12/2026).
// Olha para trás: o que funcionou e o que não funcionou em cada perfil, só com os números que os robôs já coletam
// (o mesmo cache/metricas.json da aba Métricas). Mostrada na aba Qualidade e resumida para o Gemini (src/analise-ia.js).
//
// A régua de tudo é o "normal" do perfil em cada rede: a mediana (o post do meio) das visualizações dos últimos 30 dias.
// "2,0×" = o post teve o dobro do normal; "0,5×" = metade. Assim dá para comparar redes e perfis de tamanhos diferentes.

const D = require('./datas');
const { radar } = require('./radar');
const { mediana, melhorEPior } = require('./prova');

const DIAS_REGUA = 30;   // posts usados para o normal, os horários e os dias da semana
const DIAS_MADURO = 2;   // post mais novo que isso ainda não é julgado
const MIN_POSTS = 4;    // menos que isso numa rede: não dá para saber o normal
const MIN_VIS = 50;      // engajamento só de posts com pelo menos isso de visualizações
const MIN_GRUPO = 3;     // horário ou dia da semana precisa de pelo menos 3 posts para entrar na conta
const VARIACAO = 0.15;   // tendência: mais de 15% de diferença = subindo ou caindo

const ACOES = ['curtidas', 'comentarios', 'compartilhamentos', 'salvamentos'];

const soma = (posts) => posts.reduce((s, p) => s + p.visualizacoes, 0);
const dia = (p) => D.diaDoInstante(p.publicado);
const entre = (posts, de, ate) => posts.filter(p => dia(p) >= de && dia(p) <= ate);

// Hora cheia de Brasília em que o post saiu (aproximada: alguns robôs gravam "horas no ar", não a hora exata)
const horaCheia = (p) => D.horaDoInstante(p.publicado).slice(0, 2) + 'h';

// Engajamento de um post = (curtidas + comentários + compartilhamentos + salvos) ÷ visualizações
function engajamento(p) {
  const nums = ACOES.map(c => p[c]).filter(x => typeof x === 'number');
  if (!nums.length || !p.visualizacoes) return null;
  return nums.reduce((s, x) => s + x, 0) / p.visualizacoes;
}

// m = um perfil de cache/metricas.json ({ posts: [...] }); data = "AAAA-MM-DD" (hoje)
function analisarPerfil(m, data) {
  const posts = ((m && m.posts) || []).filter(p => p.publicado && typeof p.visualizacoes === 'number');
  const de7 = D.somarDias(data, -6), de30 = D.somarDias(data, -(DIAS_REGUA - 1));
  // Post com menos de 2 dias ainda está juntando visualizações: não entra no normal nem é julgado (foi bem/mal, horários)
  const maduro = D.somarDias(data, -DIAS_MADURO);
  const ultimos30 = entre(posts, de30, maduro);

  // normal de cada rede
  const normal = {};
  for (const rede of [...new Set(ultimos30.map(p => p.rede))]) {
    const v = ultimos30.filter(p => p.rede === rede).map(p => p.visualizacoes);
    if (v.length >= MIN_POSTS && mediana(v) > 0) normal[rede] = mediana(v);
  }
  const comRazao = ultimos30.filter(p => normal[p.rede]).map(p => Object.assign({}, p, { razao: p.visualizacoes / normal[p.rede] }));
  const semana = entre(comRazao, de7, maduro);

  // tendência: soma das visualizações em 4 blocos de 7 dias (o 1º é o mais recente)
  const semanas = [0, 1, 2, 3].map(i => {
    const ate = D.somarDias(data, -7 * i);
    return soma(entre(posts, D.somarDias(ate, -6), ate));
  });
  const recente = semanas[0] + semanas[1], antes = semanas[2] + semanas[3];
  // só com as 4 semanas de números (perfil novo ou coleta recente daria "+1.000%")
  const variacao = semanas.every(v => v > 0) ? (recente - antes) / antes : null;
  const direcao = variacao === null ? null : variacao > VARIACAO ? 'subindo' : variacao < -VARIACAO ? 'caindo' : 'estável';

  // cada rede: últimos 7 dias contra os 7 anteriores
  const redes = [...new Set(posts.map(p => p.rede))].sort().map(rede => {
    const daRede = posts.filter(p => p.rede === rede);
    const agora = entre(daRede, de7, data), anterior = entre(daRede, D.somarDias(data, -13), D.somarDias(data, -7));
    const vis = soma(agora), visAntes = soma(anterior);
    return { rede, posts: agora.length, vis, visAntes, variacao: visAntes ? (vis - visAntes) / visAntes : null, normal: normal[rede] || null };
  }).filter(r => r.posts || r.visAntes);

  const enxuto = (p) => ({ id: p.id, titulo: p.titulo || p.id, rede: p.rede, link: p.link || '', dia: dia(p), visualizacoes: p.visualizacoes, razao: p.razao });

  return {
    temDados: posts.length > 0,
    postsSemana: entre(posts, de7, data).length,
    tendencia: { semanas, variacao, direcao },
    redes,
    radar: radar(posts, data),
    foiBem: semana.filter(p => p.razao >= 1.2).sort((a, b) => b.razao - a.razao).slice(0, 3).map(enxuto),
    foiMal: semana.filter(p => p.razao <= 0.8).sort((a, b) => a.razao - b.razao).slice(0, 3).map(enxuto),
    horarios: melhorEPior(comRazao, horaCheia, MIN_GRUPO, p => p.formato),
    dias: melhorEPior(comRazao, p => D.nomeDia(dia(p)), MIN_GRUPO),
    engajamento: entre(posts, de7, data).filter(p => p.visualizacoes >= MIN_VIS && engajamento(p) !== null)
      .map(p => Object.assign(enxuto(p), { engajamento: engajamento(p) }))
      .sort((a, b) => b.engajamento - a.engajamento).slice(0, 2),
  };
}

// Todos os perfis: { perfil: análise }
function analisarTudo(perfis, data) {
  const out = {};
  for (const [p, m] of Object.entries(perfis || {})) out[p] = analisarPerfil(m, data);
  return out;
}

module.exports = { analisarPerfil, analisarTudo, mediana, engajamento };
