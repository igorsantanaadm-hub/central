// 🔥 Aba "Assuntos": o que está em alta, separado por canal, com um botão que abre o Telegram do robô já com o /pauta escrito.
// A central não dispara nada: quem envia é o Igor, no Telegram (a página é pública, então não pode ter chave).
// Lê assuntos/base.json (src/assuntos.js, workflow assuntos.yml). Aqui não tem IA nem internet.

const D = require('./datas');
const { esc } = require('./html');
const { nomePerfil } = require('./hoje');
const { avatar } = require('./aba-agendados');
const { CANAIS, FONTES, valeAinda } = require('./assuntos');

const POR_CANAL = 6;
const RENDE = { horas: 'é para hoje', dias: 'rende alguns dias', semanas: 'não envelhece' };
const quando = (iso) => D.dataBR(D.diaDoInstante(iso)) + ' às ' + D.horaDoInstante(iso).replace(':', 'h');

function origem(x) {
  const n = x.volume ? x.volume.toLocaleString('pt-BR') : '';
  return FONTES[x.fonte] + (n ? ' · ' + n + (x.fonte === 'trends' ? '+ buscas' : ' leituras') : '');
}
const manchetes = (x) => x.noticias.map(n => '<div class="miudo">' +
  (n.link ? '<a href="' + esc(n.link) + '" target="_blank" rel="noopener">' + esc(n.titulo) + '</a>' : esc(n.titulo)) + ' · ' + esc(n.veiculo) + '</div>').join('');

// Conversa com o bot do canal, com o texto já digitado. Sem bot no config.yml = sem botão.
function linkTelegram(dados, perfil, texto) {
  const robo = (dados.config.robos || []).find(r => r.perfil === perfil);
  return robo && robo.bot ? 'https://t.me/' + robo.bot + '?text=' + encodeURIComponent(texto) : '';
}

function itemCanal(dados, x, c) {
  const comando = '/pauta ' + c.pauta;
  const link = linkTelegram(dados, c.perfil, comando);
  return '<li><div class="linha-topo"><b>' + esc(x.termo) + '</b><span class="miudo">' + esc(RENDE[x.validade]) + '</span></div>' +
    '<div class="miudo">' + esc(origem(x)) + '</div>' +
    (c.gancho ? '<div>“' + esc(c.gancho) + '”</div>' : '') +
    '<div class="comando"><code>' + esc(comando) + '</code>' +
    (link ? '<a class="botao" href="' + esc(link) + '" target="_blank" rel="noopener">🎬 gerar vídeo</a>' : '') + '</div>' +
    '<details><summary class="miudo">de onde veio</summary>' + manchetes(x) + '</details></li>';
}

// base = assuntos/base.json (null = ainda não rodou); agora = instante ISO
function abaAssuntos(dados, base, agora) {
  const inicio = '<section class="aba" id="assuntos"><div class="cab-aba"><h1>🔥 Assuntos quentes</h1><div></div></div>';
  if (!base) return inicio + '<div class="aviso amarelo">Ainda não teve nenhuma leitura. Ela roda 3 vezes por dia (workflow "Assuntos quentes").</div></section>';

  const valendo = base.itens.filter(x => valeAinda(x, agora));
  const avisos = [];
  const falhas = Object.entries(base.fontes).filter(([, f]) => !f.ok).map(([k]) => FONTES[k]);
  if (falhas.length) avisos.push('Não deu para ler nesta rodada: ' + falhas.join(', ') + '.');
  if (base.erro_ia) avisos.push('O Gemini não respondeu na última leitura: os assuntos novos estão no fim, ainda sem canal.');
  if (Date.parse(agora) - Date.parse(base.atualizado_em) > 26 * 3600000) avisos.push('A última leitura tem mais de um dia.');

  let abriu = false;   // começa aberto só o primeiro canal que tem assunto
  const canais = CANAIS.map((id) => {
    const lista = valendo.filter(x => x.situacao === 'ideia').map(x => [x, x.canais.find(c => c.perfil === id)]).filter(([, c]) => c)
      .sort(([a], [b]) => b.nota - a.nota || (b.volume || 0) - (a.volume || 0)).slice(0, POR_CANAL);
    const abrir = !abriu && lista.length > 0;
    if (abrir) abriu = true;
    return '<details class="cartao perfil"' + (abrir ? ' open' : '') + '><summary>' + avatar(dados, id) + '<b>' + esc(nomePerfil(dados, id)) + '</b>' +
      ' <span class="miudo">· ' + (lista.length || 'nenhum') + (lista.length > 1 ? ' assuntos' : ' assunto') + '</span></summary><div class="corpo">' +
      (lista.length ? '<ul class="lista">' + lista.map(([x, c]) => itemCanal(dados, x, c)).join('') + '</ul>' : '<p class="miudo">Nada em alta que combine com este canal agora.</p>') + '</div></details>';
  }).join('');

  const semCanal = valendo.filter(x => x.situacao === 'novo');
  const agenda = base.agenda.filter(a => a.data >= D.diaDoInstante(agora));
  return inicio +
    '<p class="miudo" style="margin:0 0 .8rem">Lido em ' + esc(quando(base.atualizado_em)) + '. Toque em “gerar vídeo”: o Telegram do robô abre com o pedido escrito, é só enviar. ' +
    'É só uma pista: o robô ainda confere os fatos.</p>' +
    avisos.map(a => '<div class="aviso amarelo">' + esc(a) + '</div>').join('') + canais +
    (agenda.length ? '<div class="cartao"><h2><span>📅 Vem aí no IBGE</span></h2><ul class="lista">' +
      agenda.map(a => '<li><b>' + esc(D.dataBR(a.data)) + '</b> · ' + esc(a.titulo) + '</li>').join('') + '</ul></div>' : '') +
    (semCanal.length ? '<details class="cartao"><summary><b>Ainda sem canal (' + semCanal.length + ')</b></summary><ul class="lista">' +
      semCanal.map(x => '<li><b>' + esc(x.termo) + '</b><div class="miudo">' + esc(origem(x)) + '</div>' + manchetes(x) + '</li>').join('') + '</ul></details>' : '') +
    '</section>';
}

module.exports = { abaAssuntos };
