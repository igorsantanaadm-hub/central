// ✅ HTML da aba "Hoje" (09/12/2026: separado de pagina.js).
// Sem nada do computador (nem arquivos), para rodar também na Cloudflare: a leitura ao vivo (src/vivo.js)
// monta a aba de novo com a data do dia em que a página é aberta, mesmo que o Painel não tenha rodado.

const D = require('./datas');
const { esc } = require('./html');

const linkEditar = (arquivo) => 'https://github.com/igorsantanaadm-hub/central/edit/main/dados/' + arquivo;
function cabecalho(titulo, arquivos) {
  const links = arquivos.map(a => '<a class="editar" href="' + esc(linkEditar(a)) + '" target="_blank" rel="noopener">✏️ editar ' + esc(a) + '</a>').join(' ');
  return '<div class="cab-aba"><h1>' + esc(titulo) + '</h1><div>' + links + '</div></div>';
}

function itemTarefa(it) {
  const classe = it.alerta ? ' class="alerta-' + it.alerta + '"' : '';
  const detalhe = it.detalhe ? '<div class="miudo">' + esc(it.detalhe) + '</div>' : '';
  if (it.perfis.length === 0) {
    // tarefa única: um ✅ só
    return '<li' + classe + '><label class="marcar">' +
      '<input type="checkbox" data-chave="' + esc(it.chave) + '">' +
      '<span><span class="tarefa-titulo">' + esc(it.titulo) + '</span>' +
      detalhe + '</span></label></li>';
  }
  // tarefa por perfil: um ✅ para cada perfil
  const chips = it.perfis.map(p =>
    '<label class="chip"><input type="checkbox" data-chave="' + esc(p.chave) + '">' + esc(p.nome) + '</label>'
  ).join('');
  return '<li' + classe + '><div><span class="tarefa-titulo">' + esc(it.titulo) + '</span></div>' +
    detalhe + '<div class="chips">' + chips + '</div></li>';
}

function abaHoje(h) {
  const blocos = h.blocos.map(b =>
    '<div class="cartao"><h2><span>' + esc(b.titulo) + '</span>' +
    (b.itens.length ? '<span class="min">' + b.itens.reduce((n, it) => n + Math.max(1, it.perfis.length), 0) + '</span>' : '') + '</h2>' +
    (b.aviso ? '<p class="miudo" style="margin:0 0 .3rem">' + esc(b.aviso) + '</p>' : '') +
    (b.itens.length ? '<ul class="tarefas">' + b.itens.map(itemTarefa).join('') + '</ul>' : '') +
    '</div>'
  ).join('');

  const nomeDia = h.nomeDia.charAt(0).toUpperCase() + h.nomeDia.slice(1);

  return '<section class="aba" id="hoje">' +
    cabecalho(nomeDia + ', ' + D.dataBR(h.data), ['tarefas.yml']) +
    '<div class="aviso amarelo" id="aviso-outro-dia" hidden>Esta lista é de ' + esc(D.dataBR(h.data)) +
    '. A página se refaz sozinha de tempos em tempos; recarregue mais tarde.</div>' +
    '<div class="cartao resumo-dia">' +
    '<div class="numeros"><span><span class="grande">' + h.total + '</span> ' + (h.total === 1 ? 'tarefa' : 'tarefas') + ' hoje</span>' +
    '<span class="miudo">feitas: <b id="feitas">0</b></span></div>' +
    '<div class="barra"><div id="barra-feitos"></div></div></div>' +
    blocos +
    '<p class="miudo">Os ✅ ficam guardados só neste navegador e zeram amanhã. Tarefas de uma vez só (como criar conta) ' +
    'saem da lista quando você muda o arquivo, não pelo ✅.</p>' +
    '</section>';
}

module.exports = { abaHoje, itemTarefa };
