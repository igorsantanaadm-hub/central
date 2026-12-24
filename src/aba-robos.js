// 🤖 Aba "Robôs": a saúde de cada robô, lida das execuções do GitHub Actions (só leitura).
//   verde    = tudo certo
//   vermelho = a última execução de alguma tarefa falhou (nas últimas 48 h)
//   amarelo  = o robô não roda há mais de parado_apos_horas (config.yml)
// Os dados vêm de cache/robos.json (gravado por src/robos.js).

const R = require('./regras');
const D = require('./datas');
const { esc } = require('./html');
const { nomePerfil } = require('./hoje');
const { avatar } = require('./aba-agendados');
const { calcularRiscos } = require('./riscos');

const ESTADO = {
  ok: ['verde', 'tudo certo'],
  falha: ['vermelho', 'com falha'],
  parado: ['amarelo', 'parado'],
  sem_execucao: ['amarelo', 'nenhuma execução recente'],
  erro: ['amarelo', 'não deu para ler'],
};
const ICONE = { success: '✅', failure: '❌', timed_out: '⏱️', startup_failure: '❌', cancelled: '⛔', skipped: '⏭️', in_progress: '⏳', queued: '⏳', waiting: '⏳' };

// "hoje 19:01" / "ontem 13:55" / "30/11 13:55"
function quando(iso, data) {
  if (!iso) return '';
  const dia = D.diaDoInstante(iso);
  const nome = dia === data ? 'hoje' : dia === D.somarDias(data, -1) ? 'ontem' : D.dataBR(dia);
  return nome + ' ' + D.horaDoInstante(iso);
}

function link(r, texto) {
  return r && r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + texto + '</a>' : texto;
}

// Cartão "🚨 Riscos" no alto da aba (vigia de riscos, 10/12/2026): o vídeo vai sair?
function cartaoRiscos(dados, v) {
  const linhas = v.riscos.map(r => '<li class="' + (r.nivel === 'vermelho' ? 'cor-vermelho' : 'cor-amarelo') + '">' +
    (r.nivel === 'vermelho' ? '🔴 ' : '🟠 ') + '<b>' + esc(nomePerfil(dados, r.perfil)) + ':</b> ' + esc(r.texto) + '</li>').join('');
  const comp = Object.entries(v.compartilhadas).map(([conta, perfis]) =>
    '<li>' + esc(conta) + ': ' + esc(perfis.map(p => nomePerfil(dados, p)).join(', ')) + '</li>').join('');
  const cor = v.riscos.some(r => r.nivel === 'vermelho') ? 'vermelho' : v.riscos.length ? 'amarelo' : 'verde';
  return '<div class="aviso ' + cor + '"><b>🚨 Riscos</b>' +
    (linhas ? '<ul style="margin:.3rem 0 0;padding-left:1.1rem">' + linhas + '</ul>' : ' · nenhum perfil em risco de ficar sem vídeo.') +
    (comp ? '<div style="margin-top:.4rem">Cotas compartilhadas (um robô pode esgotar a do outro):<ul style="margin:.2rem 0 0;padding-left:1.1rem">' + comp + '</ul></div>' : '') +
    '</div>';
}

// Linha "vídeo garantido até… / último post…" de um robô
function linhaGarantia(info, data) {
  const partes = [];
  if (info && info.garantido_ate) partes.push('📅 agendado até ' + esc(quando(info.garantido_ate, data)));
  if (info && info.ultimo_post) partes.push('📤 último post ' + esc(quando(info.ultimo_post, data)));
  return partes.length ? '<p class="miudo" style="margin:.1rem 0 .5rem">' + partes.join(' · ') + '</p>' : '';
}

function cartaoRobo(dados, perfil, saude, data, info) {
  const repo = saude.repo || '';
  const [cor, nome] = ESTADO[saude.estado] || ESTADO.erro;
  let resumo = '';
  if (saude.estado === 'erro') resumo = esc(saude.erro);
  else if (saude.estado === 'parado') resumo = 'sem rodar há ' + saude.horas_parado + ' h (última: ' + esc(quando(saude.ultima, data)) + ')';
  else if (saude.ultima) resumo = 'última execução: ' + esc(quando(saude.ultima, data));

  const linhas = (saude.workflows || []).map(w => {
    const u = w.ultimo || {};
    const falha = w.ultima_falha;
    return '<tr' + (w.falhando ? ' class="falhando"' : '') + '><td>' + esc(w.nome) + '</td>' +
      '<td>' + link(u, (ICONE[u.conclusao] || '•') + ' ' + esc(quando(u.quando, data))) + '</td>' +
      '<td class="miudo">' + (falha ? link(falha, '❌ ' + esc(quando(falha.quando, data))) : '—') + '</td></tr>';
  }).join('');

  return '<div class="cartao robo robo-' + cor + '">' +
    '<h2><span>' + avatar(dados, perfil) + esc(nomePerfil(dados, perfil)) + '</span><span class="selo-robo">' + esc(nome) + '</span></h2>' +
    (resumo ? '<p class="miudo" style="margin:.1rem 0 .5rem">' + resumo + '</p>' : '') +
    linhaGarantia(info, data) +
    (linhas ? '<table class="execucoes"><tr><th>tarefa</th><th>última vez</th><th>última falha</th></tr>' + linhas + '</table>' : '') +
    (repo ? '<p class="miudo" style="margin:.5rem 0 0"><a href="https://github.com/' + esc(repo) + '/actions" target="_blank" rel="noopener">abrir no GitHub ↗</a></p>' : '') +
    '</div>';
}

function abaRobos(dados, robos, data) {
  const cab = '<div class="cab-aba"><h1>Robôs</h1><div><a class="editar" href="https://github.com/igorsantanaadm-hub/central/edit/main/dados/config.yml" target="_blank" rel="noopener">✏️ editar config.yml</a></div></div>' +
    '<p style="margin:0 0 .8rem"><a href="escritorio.html">🏢 Abrir o escritório do Jararaca (ao vivo)</a></p>';
  if (!robos) {
    return '<section class="aba" id="robos">' + cab +
      '<div class="aviso amarelo">Os robôs ainda não foram lidos. Isso acontece quando falta o segredo GH_LEITURA ou quando a leitura falhou (o aviso chega no Telegram).</div></section>';
  }
  const lista = R.PERFIS.filter(p => robos.robos && robos.robos[p] && robos.robos[p].saude);
  const ruins = lista.filter(p => robos.robos[p].saude.estado !== 'ok');
  let topo = ruins.length
    ? '<div class="aviso ' + (ruins.some(p => robos.robos[p].saude.estado === 'falha') ? 'vermelho' : 'amarelo') + '">Atenção: ' +
      esc(ruins.map(p => nomePerfil(dados, p)).join(', ')) + '.</div>'
    : (lista.length ? '<div class="aviso verde">Todos os robôs rodando sem falha.</div>' : '');
  const semRobo = R.PERFIS.filter(p => !lista.includes(p)).map(p => nomePerfil(dados, p));
  const vigia = calcularRiscos(dados, robos, robos.lido_em || new Date().toISOString());
  // "sem falha" com risco aberto engana (foi o caso do Sabia em 08/12): o verde vira só "nenhum ❌ no Actions"
  if (!ruins.length && lista.length && vigia.riscos.length) {
    topo = '<div class="aviso amarelo">Nenhuma tarefa com ❌ no Actions, mas veja os riscos acima: um robô pode parar sem dar erro.</div>';
  }

  return '<section class="aba" id="robos">' + cab + cartaoRiscos(dados, vigia) + topo +
    lista.map(p => cartaoRobo(dados, p, robos.robos[p].saude, data, vigia.porPerfil[p])).join('') +
    '<p class="miudo">Vermelho = a última vez de alguma tarefa falhou (nas últimas 48 h). Amarelo = robô sem rodar há mais de ' +
    esc(dados.config.parado_apos_horas) + ' h. Execução cancelada não conta como falha.' +
    (semRobo.length ? ' Sem robô: ' + esc(semRobo.join(', ')) + '.' : '') + '</p></section>';
}

module.exports = { abaRobos, quando };
