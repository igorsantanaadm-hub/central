// ⚖️ Pista ou sinal firme? (30/12/2026, pedido do Igor: "os dados não estão precipitados?")
// Pergunta simples: pegando um post de cada grupo, quantas vezes o do grupo A ganha do B? 50% = empate.
// Com poucos posts, 70% ainda pode ser sorte; por isso a conta (teste de Mann-Whitney) leva em conta o tamanho dos grupos.
// Usa a ordem dos posts, não a soma: um vídeo que estourou sozinho não vira "prova".

const Z_RITMO = 1.96;  // 1 comparação só: menos de 5% de chance de ser sorte
const Z_FIRME = 2.58;  // melhor contra pior de vários grupos: exigência maior (menos de 1%)
const MIN_FIRME = 8;   // sinal firme precisa de 8 posts de cada lado

function mediana(nums) {
  const v = nums.slice().sort((a, b) => a - b), m = v.length >> 1;
  return !v.length ? null : v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// a e b = listas de números. chance = quanto A ganha de B (0 a 1); z = força da prova (negativo = A perde)
function comparar(a, b) {
  if (!a.length || !b.length) return { chance: 0.5, z: 0 };
  let ganhou = 0;
  for (const x of a) for (const y of b) ganhou += x > y ? 1 : x === y ? 0.5 : 0;
  const pares = a.length * b.length;
  return { chance: ganhou / pares, z: (ganhou - pares / 2) / Math.sqrt(pares * (a.length + b.length + 1) / 12) };
}
const firme = (a, b) => a.length >= MIN_FIRME && b.length >= MIN_FIRME && Math.abs(comparar(a, b).z) >= Z_FIRME;

// O valor que aparece em 80% ou mais dos posts (ex.: quase todos às 12h); null = misturado ou sem informação
function dominante(posts, chave) {
  const n = new Map();
  for (const p of posts) { const k = chave(p); if (k) n.set(k, (n.get(k) || 0) + 1); }
  const [k, q] = [...n.entries()].sort((x, y) => y[1] - x[1])[0] || [null, 0];
  return q >= posts.length * 0.8 ? k : null;
}

// Agrupa os posts (com "razao") e compara o melhor grupo com o pior. null = nada que valha mostrar.
//   firme  = true: sinal firme; false: pista
//   junto  = true: os dois grupos também mudam em "outra" (ex.: história sai às 12h e debate às 19h), então
//            não dá para saber qual das duas coisas causou a diferença
function melhorEPior(posts, chave, minimo, outra) {
  const grupos = new Map();
  for (const p of posts) { const k = chave(p); if (k) grupos.set(k, (grupos.get(k) || []).concat(p)); }
  const lista = [...grupos.entries()].filter(([, v]) => v.length >= minimo)
    .map(([nome, v]) => ({ nome, v, razao: mediana(v.map(p => p.razao)) })).sort((x, y) => y.razao - x.razao);
  if (lista.length < 2) return null;
  const a = lista[0], b = lista[lista.length - 1];
  if (a.razao - b.razao < 0.3) return null;
  const da = outra ? dominante(a.v, outra) : null, db = outra ? dominante(b.v, outra) : null;
  const ficha = (g) => ({ nome: g.nome, razao: g.razao, n: g.v.length });
  return { melhor: ficha(a), pior: ficha(b), firme: firme(a.v.map(p => p.razao), b.v.map(p => p.razao)), junto: !!(da && db && da !== db) };
}

module.exports = { mediana, comparar, firme, melhorEPior, Z_RITMO };
