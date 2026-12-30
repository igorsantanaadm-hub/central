// 🎯 Radar de formatos (30/12/2026): o que estoura e o que cansa em CADA canal, sem IA e sem internet.
// O método é o do reverse-niche (github.com/jutsuhq/reverse-niche-skill, licença MIT), aplicado aos números que os
// robôs já coletam: cada post é comparado com o "normal" (mediana) do próprio canal, na mesma rede.
//   estouro  = 3× o normal ou mais          fracasso = 0,3× o normal ou menos
//   cansando = os 10 posts mais novos rendem menos da metade do normal; crescendo = mais de 1,5×
// A análise da semana (analise.js) olha os últimos 7 dias; o radar olha 60, para ver FORMATO, e não um post só.

const D = require('./datas');

const DIAS = 60;         // janela do radar
const DIAS_MADURO = 7;   // post com menos de 7 dias ainda está juntando visualizações
const MIN_POSTS = 10;    // menos que isso numa rede: amostra pequena, não diz nada
const MIN_NORMAL = 10;   // normal abaixo de 10 visualizações: 2 ou 20 é sorte
const MIN_CANSACO = 20;  // para dizer se cansou precisa de 20 posts
const MIN_GRUPO = 4;     // formato ou tema precisa de 4 posts para entrar na comparação
const ESTOURO = 3, FRACASSO = 0.3;

function mediana(nums) {
  const v = nums.slice().sort((a, b) => a - b), m = v.length >> 1;
  return !v.length ? null : v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Compara os formatos (ou temas) entre si: { melhor, pior } ou null quando não há diferença que importe
function comparar(posts, campo) {
  const grupos = new Map();
  for (const p of posts) if (p[campo]) grupos.set(p[campo], (grupos.get(p[campo]) || []).concat(p.razao));
  const lista = [...grupos.entries()].filter(([, v]) => v.length >= MIN_GRUPO)
    .map(([nome, v]) => ({ nome, razao: mediana(v), n: v.length })).sort((a, b) => b.razao - a.razao);
  if (lista.length < 2 || lista[0].razao - lista[lista.length - 1].razao < 0.3) return null;
  return { melhor: lista[0], pior: lista[lista.length - 1] };
}

// posts = os de cache/metricas.json de um perfil; data = hoje (AAAA-MM-DD). Devolve uma ficha por rede com números suficientes.
function radar(posts, data) {
  const de = D.somarDias(data, -(DIAS - 1)), ate = D.somarDias(data, -DIAS_MADURO);
  const validos = (posts || []).filter(p => p.publicado && typeof p.visualizacoes === 'number')
    .map(p => Object.assign({}, p, { dia: D.diaDoInstante(p.publicado) })).filter(p => p.dia >= de && p.dia <= ate);
  const fichas = [];
  for (const rede of [...new Set(validos.map(p => p.rede))].sort()) {
    const daRede = validos.filter(p => p.rede === rede).sort((a, b) => b.publicado.localeCompare(a.publicado));
    const normal = mediana(daRede.map(p => p.visualizacoes));
    if (daRede.length < MIN_POSTS || normal < MIN_NORMAL) continue;
    for (const p of daRede) p.razao = p.visualizacoes / normal;
    const novos = daRede.length >= MIN_CANSACO ? mediana(daRede.slice(0, 10).map(p => p.razao)) : null;
    const estouros = daRede.filter(p => p.razao >= ESTOURO).sort((a, b) => b.razao - a.razao);
    fichas.push({
      rede, posts: daRede.length, normal,
      estouros: estouros.length, fracassos: daRede.filter(p => p.razao <= FRACASSO).length,
      ritmo: novos === null ? null : { razao: novos, nome: novos < 0.5 ? 'cansando' : novos > 1.5 ? 'crescendo' : 'estável' },
      top: estouros.slice(0, 3).map(p => ({ id: p.id, titulo: p.titulo || p.id, rede, link: p.link || '', dia: p.dia, visualizacoes: p.visualizacoes, razao: p.razao })),
      formato: comparar(daRede, 'formato'), tema: comparar(daRede, 'tema'),
    });
  }
  return fichas;
}

module.exports = { radar };
