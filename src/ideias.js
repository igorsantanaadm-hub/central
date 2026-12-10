// 💡 Ideias cruzadas (aprovadas pelo Igor em 10/12/2026): um post que foi MUITO melhor que o normal
// do próprio perfil vira sugestão de tema para os perfis parecidos (lista "parecidos" do config.yml).
//
// Como decide (sem IA, só conta):
//   1. "Normal" do perfil numa rede = mediana das visualizações dos posts dos últimos 30 dias nessa rede
//      (mediana = o do meio; um post que viralizou não puxa a régua para cima). Precisa de pelo menos 4 posts.
//   2. Destaque = post dos últimos 14 dias com pelo menos 2× o normal e pelo menos 50 visualizações.
//   3. O mesmo post em duas redes conta uma vez só (fica a rede em que ele foi mais longe).
// Usa os números que os robôs já coletam (cache/metricas.json). Só leitura.

const D = require('./datas');

const DIAS_REGUA = 30;     // posts usados para saber o "normal"
const DIAS_DESTAQUE = 14;  // posts que podem virar ideia
const MIN_POSTS = 4;       // menos que isso: não dá para saber o normal
const VEZES = 2;           // quantas vezes o normal para ser destaque
const MIN_VIS = 50;        // números muito pequenos não contam
const MAXIMO = 6;          // ideias mostradas

function mediana(nums) {
  const v = nums.slice().sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// perfis = metricas.perfis (formato de src/metricas.js); parecidos = config.parecidos; data = "AAAA-MM-DD"
function ideiasCruzadas(perfis, parecidos, data) {
  const deRegua = D.somarDias(data, -(DIAS_REGUA - 1));
  const deDestaque = D.somarDias(data, -(DIAS_DESTAQUE - 1));
  const porPost = new Map();

  for (const [perfil, m] of Object.entries(perfis || {})) {
    const para = ((parecidos || {})[perfil] || []).filter(p => p !== perfil);
    if (!para.length) continue; // perfil sem parecidos: não sugere nada
    const posts = ((m && m.posts) || []).filter(p => p.publicado && typeof p.visualizacoes === 'number');
    for (const rede of [...new Set(posts.map(p => p.rede))]) {
      const daRede = posts.filter(p => p.rede === rede);
      const regua = daRede.filter(p => D.diaDoInstante(p.publicado) >= deRegua && D.diaDoInstante(p.publicado) <= data);
      if (regua.length < MIN_POSTS) continue;
      const normal = mediana(regua.map(p => p.visualizacoes));
      if (!normal) continue;
      for (const p of regua) {
        if (D.diaDoInstante(p.publicado) < deDestaque) continue;
        const vezes = p.visualizacoes / normal;
        if (vezes < VEZES || p.visualizacoes < MIN_VIS) continue;
        const chave = perfil + '|' + p.id;
        const atual = porPost.get(chave);
        if (atual && atual.vezes >= vezes) continue;
        porPost.set(chave, {
          perfil, para, id: p.id, titulo: p.titulo || '', link: p.link || '', rede,
          publicado: p.publicado, visualizacoes: p.visualizacoes, normal, vezes,
        });
      }
    }
  }
  return [...porPost.values()].sort((a, b) => b.vezes - a.vezes).slice(0, MAXIMO);
}

module.exports = { ideiasCruzadas, mediana, VEZES, DIAS_DESTAQUE };
