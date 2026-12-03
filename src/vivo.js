// 🟢 Leitura "ao vivo" das abas Agendados e Robôs.
// Roda na Cloudflare (functions/api/vivo.js) quando alguém abre a página: lê os robôs na hora
// e devolve o HTML das duas abas, que o navegador troca no lugar das que vieram na página.
//
// Para ficar leve (a Cloudflare grátis dá pouco tempo por acesso), lê só as pautas dos
// últimos DIAS_VIVO dias. O resto (posts mais velhos e as prévias de vídeo/arte) vem da
// última leitura completa do painel, publicada junto com a página em vivo.json.
// Não usa nada do computador (nem arquivos): só a API do GitHub.

const D = require('./datas');
const L = require('./leitura');
const { abaAgendados } = require('./aba-agendados');
const { abaRobos } = require('./aba-robos');

const DIAS_VIVO = 2;

// O pedaço de dados/ que as duas abas usam (vai público em vivo.json: só nomes, cores, logos e repos)
function dadosParaVivo(dados) {
  const perfis = {};
  for (const [id, f] of Object.entries(dados.perfis || {})) perfis[id] = { nome: (f && f.nome) || id, cores: (f && f.cores) || {} };
  return {
    config: { robos: (dados.config && dados.config.robos) || [], parado_apos_horas: dados.config && dados.config.parado_apos_horas },
    perfis,
    logos: dados.logos || {},
  };
}

// Junta os posts lidos agora com os da última leitura do painel.
//   • post lido agora: vale o de agora (e herda a prévia, se ainda vai sair);
//   • post do painel que a leitura de agora não conferiu (pauta mais velha): continua como estava.
function juntarPosts(postsAgora, vistos, postsPainel = []) {
  const doPainel = new Map(postsPainel.map(p => [p.id, p]));
  const saida = postsAgora.map(p => {
    const velho = doPainel.get(p.id);
    return velho && velho.previa && ['fila', 'agendado'].includes(p.estado) ? { ...p, previa: velho.previa } : p;
  });
  for (const p of postsPainel) if (!vistos.has(p.id)) saida.push(p);
  return saida;
}

// base = conteúdo de vivo.json ({ dados, robos }); token = GH_LEITURA; agora = instante (ISO)
// Devolve { ok, lido_em, hora, html: { agendados, robos }, erros: [] }
async function montarAoVivo(base, token, agora = new Date().toISOString()) {
  const hoje = D.hojeSP(new Date(agora));
  const dados = base.dados;
  const painel = (base.robos && base.robos.robos) || {};
  const robos = { lido_em: agora, ao_vivo: true, robos: {} };
  const erros = [];

  await Promise.all((dados.config.robos || []).map(async ({ perfil, repo }) => {
    const antes = painel[perfil] || { posts: [] };
    let saude = await L.lerSaude(repo, token, agora, dados.config.parado_apos_horas);
    if (!saude.ok) {
      erros.push(perfil + ' (saúde): ' + saude.erro);
      if (antes.saude && antes.saude.ok) saude = antes.saude; // fica a saúde da leitura do painel
    }
    try {
      const { posts, vistos } = await L.lerRobo(perfil, repo, token, hoje, DIAS_VIVO);
      const desde = D.somarDias(hoje, -L.DIAS_ATRAS);
      const recentes = posts.filter(p => p.quando && D.diaDoInstante(p.quando) >= desde);
      recentes.forEach(p => delete p.fonte_previa); // o file_id do Telegram não vai para o navegador
      robos.robos[perfil] = { ok: true, erro: '', posts: juntarPosts(recentes, vistos, antes.posts || []), saude };
    } catch (e) {
      // não deu para ler agora: mostra a última leitura do painel, com o aviso
      erros.push(perfil + ': ' + e.message);
      robos.robos[perfil] = { ok: false, erro: e.message + ' (mostrando a leitura do painel)', posts: antes.posts || [], saude };
    }
  }));

  return {
    ok: true,
    lido_em: agora,
    hora: D.horaDoInstante(agora),
    html: { agendados: abaAgendados(dados, robos, hoje), robos: abaRobos(dados, robos, hoje) },
    erros,
  };
}

module.exports = { DIAS_VIVO, dadosParaVivo, juntarPosts, montarAoVivo };
