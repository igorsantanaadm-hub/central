// 🎯 Radar de formatos (30/12/2026): o que estoura e o que cansa em CADA canal, sem IA e sem internet.
// O método é o do reverse-niche (github.com/jutsuhq/reverse-niche-skill, licença MIT), aplicado aos números que os
// robôs já coletam: cada post é comparado com o "normal" (mediana) do próprio canal, na mesma rede.
//   estouro  = 3× o normal ou mais          fracasso = 0,3× o normal ou menos
//   crescendo / cansando = os 10 posts mais novos contra os 10 anteriores, só quando a diferença passa da variação
//   de sempre do canal (src/prova.js). Senão: "ainda não dá para dizer".
// A análise da semana (analise.js) olha os últimos 7 dias; o radar olha 60, para ver FORMATO, e não um post só.

const D = require('./datas');
const { mediana, comparar, melhorEPior, Z_RITMO } = require('./prova');

const DIAS = 60;         // janela do radar
const DIAS_MADURO = 7;   // post com menos de 7 dias ainda está juntando visualizações
const MIN_POSTS = 10;    // menos que isso numa rede: amostra pequena, não diz nada
const MIN_NORMAL = 10;   // normal abaixo de 10 visualizações: 2 ou 20 é sorte
const NOVOS = 10;        // ritmo: os 10 mais novos contra os 10 anteriores (precisa de 20 posts)
const MIN_GRUPO = 4;     // formato ou tema precisa de 4 posts para entrar na comparação
const ESTOURO = 3, FRACASSO = 0.3;

// Período do dia, e não a hora: a hora do post é aproximada (o mesmo horário aparece ora como 18h, ora como 19h)
function periodo(p) {
  const h = Number(D.horaDoInstante(p.publicado).slice(0, 2));
  return h < 5 ? 'madrugada' : h < 11 ? 'manhã' : h < 17 ? 'meio do dia' : 'noite';
}

// vis = visualizações do post mais novo para o mais antigo
function ritmo(vis) {
  if (vis.length < NOVOS * 2) return null;
  const novos = vis.slice(0, NOVOS), antes = vis.slice(NOVOS, NOVOS * 2), { z } = comparar(novos, antes);
  return { novos: mediana(novos), antes: mediana(antes), nome: z >= Z_RITMO ? 'crescendo' : z <= -Z_RITMO ? 'cansando' : 'ainda não dá para dizer' };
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
    const estouros = daRede.filter(p => p.razao >= ESTOURO).sort((a, b) => b.razao - a.razao);
    fichas.push({
      rede, posts: daRede.length, normal,
      estouros: estouros.length, fracassos: daRede.filter(p => p.razao <= FRACASSO).length,
      corte: normal * ESTOURO, ritmo: ritmo(daRede.map(p => p.visualizacoes)),
      top: estouros.slice(0, 3).map(p => ({ id: p.id, titulo: p.titulo || p.id, rede, link: p.link || '', dia: p.dia, visualizacoes: p.visualizacoes, razao: p.razao })),
      formato: melhorEPior(daRede, p => p.formato, MIN_GRUPO, periodo), tema: melhorEPior(daRede, p => p.tema, MIN_GRUPO, p => p.formato),
    });
  }
  return fichas;
}

module.exports = { radar };
