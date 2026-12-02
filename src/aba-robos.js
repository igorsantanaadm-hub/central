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

function cartaoRobo(dados, perfil, saude, data) {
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
    (linhas ? '<table class="execucoes"><tr><th>tarefa</th><th>última vez</th><th>última falha</th></tr>' + linhas + '</table>' : '') +
    (repo ? '<p class="miudo" style="margin:.5rem 0 0"><a href="https://github.com/' + esc(repo) + '/actions" target="_blank" rel="noopener">abrir no GitHub ↗</a></p>' : '') +
    '</div>';
}

function abaRobos(dados, robos, data) {
  const cab = '<div class="cab-aba"><h1>Robôs</h1><div><a class="editar" href="https://github.com/igorsantanaadm-hub/central/edit/main/dados/config.yml" target="_blank" rel="noopener">✏️ editar config.yml</a></div></div>';
  if (!robos) {
    return '<section class="aba" id="robos">' + cab +
      '<div class="aviso amarelo">Os robôs ainda não foram lidos. Isso acontece quando falta o segredo GH_LEITURA ou quando a leitura falhou (o aviso chega no Telegram).</div></section>';
  }
  const lista = R.PERFIS.filter(p => robos.robos && robos.robos[p] && robos.robos[p].saude);
  const ruins = lista.filter(p => robos.robos[p].saude.estado !== 'ok');
  const topo = ruins.length
    ? '<div class="aviso ' + (ruins.some(p => robos.robos[p].saude.estado === 'falha') ? 'vermelho' : 'amarelo') + '">Atenção: ' +
      esc(ruins.map(p => nomePerfil(dados, p)).join(', ')) + '.</div>'
    : (lista.length ? '<div class="aviso verde">Todos os robôs rodando sem falha.</div>' : '');
  const semRobo = R.PERFIS.filter(p => !lista.includes(p)).map(p => nomePerfil(dados, p));

  return '<section class="aba" id="robos">' + cab + topo +
    lista.map(p => cartaoRobo(dados, p, robos.robos[p].saude, data)).join('') +
    '<p class="miudo">Vermelho = a última vez de alguma tarefa falhou (nas últimas 48 h). Amarelo = robô sem rodar há mais de ' +
    esc(dados.config.parado_apos_horas) + ' h. Execução cancelada não conta como falha.' +
    (semRobo.length ? ' Sem robô: ' + esc(semRobo.join(', ')) + '.' : '') + '</p></section>';
}

module.exports = { abaRobos, quando };
