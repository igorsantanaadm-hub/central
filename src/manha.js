// ☀️ Mensagem da manhã no Telegram (Etapa 4).
// Uma mensagem só, com: perfil do dia, quantas tarefas e quanto tempo, os alertas
// (vencimentos perto, datas do calendário em até 3 dias) e o link da página.
// Usa a mesma conta da aba Hoje (src/hoje.js): o que a mensagem diz é o que a página mostra.
//
// Uso:
//   node src/manha.js                          → manda a mensagem de hoje (precisa dos segredos do Telegram)
//   node src/manha.js --mostrar                → só mostra o texto na tela, não manda nada
//   node src/manha.js --mostrar --data 2026-12-05

const R = require('./regras');
const D = require('./datas');
const { montarHoje, nomePerfil } = require('./hoje');
const { validarTudo } = require('./validar');
const { carregarDados } = require('./gerar');
const { enviar } = require('./avisar');
const { lerCache } = require('./robos');
const { quando } = require('./aba-robos');

// Endereço da página (o mesmo projeto do painel.yml). O workflow pode trocar pela variável PAGINA.
const PAGINA_PADRAO = 'https://central-p7k3x9.pages.dev';

// Quantos ✅ a lista tem (tarefa por perfil conta um ✅ para cada perfil)
function contarTarefas(hoje) {
  let n = 0;
  for (const b of hoje.blocos) for (const it of b.itens) n += Math.max(1, it.perfis.length);
  return n;
}

// "97 min" ou "2h05"
function textoTempo(min) {
  if (min < 60) return min + ' min';
  const h = Math.floor(min / 60), m = min % 60;
  return h + 'h' + String(m).padStart(2, '0');
}

// Linhas de alerta da saúde dos robôs (robos = cache/robos.json; null = não foi lido)
function alertasRobos(dados, robos, data) {
  if (!robos) return ['⚠️ Não deu para ler a saúde dos robôs hoje'];
  const linhas = [];
  for (const perfil of R.PERFIS) {
    const s = robos.robos && robos.robos[perfil] && robos.robos[perfil].saude;
    if (!s) continue;
    const nome = nomePerfil(dados, perfil);
    if (s.estado === 'falha') {
      const ws = s.workflows.filter(w => w.falhando);
      linhas.push('🔴 Robô ' + nome + ': falhou ' + ws.map(w => '"' + w.nome + '" (' + quando(w.ultima_falha && w.ultima_falha.quando, data) + ')').join(', '));
    } else if (s.estado === 'parado') {
      linhas.push('🟠 Robô ' + nome + ': parado há ' + s.horas_parado + ' h');
    } else if (s.estado === 'sem_execucao') {
      linhas.push('🟠 Robô ' + nome + ': nenhuma execução recente');
    } else if (s.estado === 'erro') {
      linhas.push('⚠️ Robô ' + nome + ': não deu para ler a saúde');
    }
  }
  return linhas;
}

// Monta o texto da mensagem. Não manda nada: dá para testar com qualquer data.
// robos: undefined = não fala dos robôs; null = leitura falhou; objeto = cache/robos.json
function montarMensagem(dados, data, pagina = PAGINA_PADRAO, robos = undefined) {
  const hoje = montarHoje(dados, data);
  const linhas = [];

  linhas.push('☀️ Bom dia! ' + hoje.nomeDia[0].toUpperCase() + hoje.nomeDia.slice(1) + ', ' + D.dataBR(data));

  if (R.PERFIS.includes(hoje.perfilDoDia)) linhas.push('🎯 Perfil do dia: ' + nomePerfil(dados, hoje.perfilDoDia));
  else if (hoje.perfilDoDia === 'geral') linhas.push('🎯 Dia geral: métricas e qualidade de todos os perfis');
  else linhas.push('😴 Folga: só a rotina rápida');

  const n = contarTarefas(hoje);
  linhas.push('📋 ' + n + (n === 1 ? ' tarefa' : ' tarefas') + ' · ~' + textoTempo(hoje.totalMin) +
    ' (orçamento: ' + textoTempo(hoje.orcamento) + ')');
  if (hoje.passou) linhas.push('⚠️ Passou do orçamento: escolha o que pode ficar para amanhã.');

  // Alertas: os mesmos itens da aba Hoje → Pendências, só vencimentos e calendário
  const pend = hoje.blocos.find(b => b.id === 'pendencias').itens;
  const alertas = robos === undefined ? [] : alertasRobos(dados, robos, data);
  for (const it of pend) {
    if (it.chave.startsWith('venc:')) {
      alertas.push((it.alerta === 'vermelho' ? '🔴 ' : '🟡 ') + it.titulo + ': ' + it.detalhe.split(' · como:')[0]);
    } else if (it.chave.startsWith('cal:')) {
      alertas.push('📅 ' + it.titulo.replace('Data especial: ', ''));
    }
  }
  const criar = pend.filter(it => it.chave.startsWith('criar:')).length;
  if (criar) alertas.push('🆕 ' + criar + (criar === 1 ? ' conta para criar hoje' : ' contas para criar hoje'));

  if (alertas.length) linhas.push('', 'Alertas:', ...alertas);

  linhas.push('', '👉 ' + pagina);
  return linhas.join('\n');
}

// Rodando direto (workflow avisos.yml)
if (require.main === module) {
  const i = process.argv.indexOf('--data');
  const data = i > -1 ? process.argv[i + 1] : D.hojeSP();
  const soMostrar = process.argv.includes('--mostrar');

  const erros = validarTudo();
  if (erros.length) {
    console.log('❌ Mensagem NÃO montada: ' + erros.length + ' problema(s) em dados/:\n' + erros.map(e => '  • ' + e).join('\n'));
    process.exit(1);
  }
  // robôs lidos pelo passo anterior do workflow (node src/robos.js --sem-previas)
  const texto = montarMensagem(carregarDados(), data, process.env.PAGINA || PAGINA_PADRAO, lerCache());
  if (soMostrar) console.log(texto);
  else enviar(texto).catch(e => {
    console.log('⚠️ Não deu para mandar no Telegram: ' + e.message);
    process.exitCode = 1;
  });
}

module.exports = { alertasRobos, montarMensagem, contarTarefas, textoTempo };
