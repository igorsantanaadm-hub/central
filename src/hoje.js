// ✅ Monta a lista da aba "Hoje" para uma data.
// Não lê arquivo nem mexe com HTML: recebe os dados já lidos e a data, e devolve os blocos.
// Por isso dá para testar com qualquer data ("se hoje é quarta, o perfil do dia é…").
//
// As regras (docs/formatos.md → tarefas.yml):
//   1. Rotina rápida  = tarefas "diaria" (repetidas por perfil quando perfis: [todos])
//   2. Perfil do dia  = tarefas "perfil_do_dia", só para o perfil do rodízio
//   3. Semanal/mensal = "semanal" no dia da semana certo, "mensal" no dia do mês certo
//   4. Pendências     = automáticas: contas a criar (até 3), pendências das contas,
//                       vencimentos perto e datas do calendário em até 3 dias

const R = require('./regras');
const D = require('./datas');

// Nome de exibição de um perfil ("varzeiro" → "VARzeiro"), pela ficha
function nomePerfil(dados, id) {
  const ficha = dados.perfis && dados.perfis[id];
  return (ficha && ficha.nome) || id;
}

// A conta do perfil nessa rede está ativa (já existe e está em uso)?
function redeAtiva(dados, perfil, rede) {
  const conta = dados.contas && dados.contas[perfil] && dados.contas[perfil][rede];
  return !!conta && R.STATUS_ATIVOS.includes(conta.status);
}

// Para quais perfis a tarefa vale? [] = tarefa única (não é por perfil).
function perfisDaTarefa(dados, t) {
  const lista = t.perfis || [];
  let ids;
  if (lista.length === 0 || lista.includes('geral')) ids = [];
  else if (lista.includes('todos')) ids = R.PERFIS.slice();
  else ids = R.PERFIS.filter(p => lista.includes(p)); // na ordem de sempre
  if (t.so_com_rede) ids = ids.filter(p => redeAtiva(dados, p, t.so_com_rede));
  return ids;
}

// Texto extra de uma tarefa do catálogo: quantidade e onde anotar
function detalheTarefa(t) {
  const partes = [];
  if (t.quantidade) partes.push('meta: ' + t.quantidade);
  if (t.registrar_em) partes.push('anotar em ' + t.registrar_em);
  return partes.join(' · ');
}

// Transforma uma tarefa do catálogo num item da lista.
// Se for por perfil, vira um item com um ✅ para cada perfil.
// Devolve null se era por perfil e nenhum perfil sobrou (ex.: [todos] + so_com_rede: x sem X ativo).
// perfisFixos = [] força tarefa única (usado no perfil do dia).
function itemDaTarefa(dados, t, perfisFixos) {
  const ids = perfisFixos || perfisDaTarefa(dados, t);
  const eraPorPerfil = !perfisFixos && (t.perfis || []).length > 0 && !(t.perfis || []).includes('geral');
  if (eraPorPerfil && ids.length === 0) return null;
  const item = {
    chave: t.id,
    titulo: t.titulo,
    detalhe: detalheTarefa(t),
    editar: t.registrar_em || '',
    minutos: t.minutos,
    perfis: [],
  };
  if (ids.length > 0) {
    item.perfis = ids.map(p => ({ id: p, nome: nomePerfil(dados, p), chave: t.id + ':' + p, minutos: t.minutos }));
    item.minutos = t.minutos * ids.length;
  }
  return item;
}

// A tarefa semanal/mensal cai nessa data?
function caiHoje(t, data) {
  if (t.frequencia === 'semanal') return t.dia === D.diaSemana(data);
  if (t.frequencia === 'mensal') {
    // dia 31 num mês de 30 dias cai no último dia do mês (não some)
    const dia = Math.min(t.dia_do_mes, D.ultimoDiaDoMes(data));
    return Number(data.slice(8, 10)) === dia;
  }
  return false;
}

// ---------------------------------------------------------------- pendências automáticas
// Contas "falta_criar": principais primeiro, depois as do perfil do dia, depois a ordem de sempre.
function contasParaCriar(dados, perfilDoDia) {
  const lista = [];
  for (const perfil of R.PERFIS) {
    const contas = (dados.contas && dados.contas[perfil]) || {};
    for (const rede of R.REDES) {
      const c = contas[rede];
      if (c && c.status === 'falta_criar') lista.push({ perfil, rede, principal: !!c.principal });
    }
  }
  const ordem = (x) => [
    x.principal ? 0 : 1,
    x.perfil === perfilDoDia ? 0 : 1,
    R.PERFIS.indexOf(x.perfil),
    R.REDES.indexOf(x.rede),
  ];
  lista.sort((a, b) => {
    const oa = ordem(a), ob = ordem(b);
    for (let i = 0; i < oa.length; i++) if (oa[i] !== ob[i]) return oa[i] - ob[i];
    return 0;
  });
  return lista;
}

// "faltam 3 dias" / "é hoje" / "venceu há 2 dias"
function textoPrazo(dias, passado) {
  if (dias === 0) return 'é hoje';
  if (dias === 1) return 'é amanhã';
  if (dias > 1) return 'faltam ' + dias + ' dias';
  return passado + ' há ' + (-dias) + (dias === -1 ? ' dia' : ' dias');
}

function pendencias(dados, data, perfilDoDia) {
  const itens = [];
  const M = R.MINUTOS_AUTOMATICAS;

  // 1) Contas a criar (no máximo CONTAS_POR_DIA por dia)
  const criar = contasParaCriar(dados, perfilDoDia);
  criar.slice(0, R.CONTAS_POR_DIA).forEach((c, i) => {
    itens.push({
      chave: 'criar:' + c.perfil + ':' + c.rede,
      titulo: 'Criar ' + R.REDE_NOME[c.rede] + ' — ' + nomePerfil(dados, c.perfil),
      detalhe: i === 0 && criar.length > R.CONTAS_POR_DIA
        ? 'faltam ' + criar.length + ' contas no total; ao criar, mude o status no contas.yml'
        : 'ao criar, mude o status no contas.yml',
      editar: 'contas.yml',
      minutos: M.criar_conta,
      perfis: [],
    });
  });

  // 2) Pendências escritas em contas.yml
  for (const perfil of R.PERFIS) {
    const contas = (dados.contas && dados.contas[perfil]) || {};
    for (const rede of R.REDES) {
      const c = contas[rede];
      if (!c || !Array.isArray(c.pendencias)) continue;
      for (const p of c.pendencias) {
        itens.push({
          chave: 'pend:' + perfil + ':' + rede + ':' + p,
          titulo: nomePerfil(dados, perfil) + ' · ' + R.REDE_NOME[rede] + ': ' + p,
          detalhe: 'quando terminar, apague do contas.yml',
          editar: 'contas.yml',
          minutos: M.pendencia,
          perfis: [],
        });
      }
    }
  }

  // 3) Vencimentos: vencidos (vermelho) ou dentro do prazo de aviso (amarelo)
  for (const v of dados.vencimentos || []) {
    const dias = D.diasEntre(data, v.vence);
    const aviso = Number.isInteger(v.avisar_dias_antes) ? v.avisar_dias_antes : 7;
    if (dias > aviso) continue;
    itens.push({
      chave: 'venc:' + v.item + ':' + v.vence,
      titulo: 'Renovar: ' + v.item,
      detalhe: 'vence ' + D.dataBR(v.vence, true) + ' (' + textoPrazo(dias, 'venceu') + ')' +
        (v.como_renovar ? ' · como: ' + v.como_renovar : ''),
      editar: 'vencimentos.yml',
      alerta: dias < 0 ? 'vermelho' : 'amarelo',
      minutos: M.vencimento,
      perfis: [],
    });
  }

  // 4) Datas do calendário de hoje até daqui a 3 dias
  for (const e of dados.calendario || []) {
    const dias = D.diasEntre(data, e.data);
    if (dias < 0 || dias > 3) continue;
    const quem = (e.perfis || []).includes('todos') ? 'todos os perfis'
      : (e.perfis || []).map(p => nomePerfil(dados, p)).join(', ');
    itens.push({
      chave: 'cal:' + e.data + ':' + e.titulo,
      titulo: 'Data especial: ' + e.titulo + ' (' + D.dataBR(e.data) + ', ' + textoPrazo(dias) + ')',
      detalhe: [quem, e.ideia ? 'ideia: ' + e.ideia : ''].filter(Boolean).join(' · '),
      editar: 'calendario.yml',
      minutos: M.calendario,
      perfis: [],
    });
  }

  return itens;
}

// ---------------------------------------------------------------- a lista do dia
function montarHoje(dados, data) {
  const tarefas = dados.tarefas || [];
  const dia = D.diaSemana(data);
  const perfilDoDia = dados.config.rodizio[dia]; // id do perfil, "geral" ou "folga"
  const ehPerfil = R.PERFIS.includes(perfilDoDia);

  // 1) Rotina rápida
  const rotina = tarefas.filter(t => t.frequencia === 'diaria').map(t => itemDaTarefa(dados, t)).filter(Boolean);

  // 2) Perfil do dia
  let tituloPerfil, avisoPerfil = '';
  let doPerfil = [];
  if (ehPerfil) {
    tituloPerfil = 'Perfil do dia: ' + nomePerfil(dados, perfilDoDia);
    doPerfil = tarefas
      .filter(t => t.frequencia === 'perfil_do_dia')
      .filter(t => !t.so_com_rede || redeAtiva(dados, perfilDoDia, t.so_com_rede))
      .map(t => itemDaTarefa(dados, t, []));
  } else if (perfilDoDia === 'geral') {
    tituloPerfil = 'Perfil do dia: geral';
    avisoPerfil = 'Dia de métricas e qualidade de todos os perfis (veja "Semanal e mensal").';
  } else {
    tituloPerfil = 'Perfil do dia: folga';
    avisoPerfil = 'Folga: só a rotina rápida.';
  }

  // 3) Semanal e mensal
  const periodicas = tarefas.filter(t => caiHoje(t, data)).map(t => itemDaTarefa(dados, t)).filter(Boolean);

  // 4) Pendências automáticas
  const pend = pendencias(dados, data, ehPerfil ? perfilDoDia : '');

  const blocos = [
    { id: 'rotina', titulo: 'Rotina rápida', aviso: '', itens: rotina },
    { id: 'perfil', titulo: tituloPerfil, aviso: avisoPerfil, itens: doPerfil },
    { id: 'periodicas', titulo: 'Semanal e mensal', aviso: periodicas.length ? '' : 'Nada para hoje.', itens: periodicas },
    { id: 'pendencias', titulo: 'Pendências', aviso: pend.length ? '' : 'Nenhuma pendência. 🎉', itens: pend },
  ];
  for (const b of blocos) b.minutos = b.itens.reduce((s, it) => s + it.minutos, 0);
  const totalMin = blocos.reduce((s, b) => s + b.minutos, 0);
  const orcamento = dados.config.orcamento_min_dia;

  return {
    data,
    dia,
    nomeDia: D.nomeDia(data),
    perfilDoDia,
    blocos,
    totalMin,
    orcamento,
    passou: totalMin > orcamento,
  };
}

module.exports = { montarHoje, contasParaCriar, redeAtiva, nomePerfil };
