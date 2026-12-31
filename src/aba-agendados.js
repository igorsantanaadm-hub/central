// 📅 Aba "Agendados": o que cada perfil tem esperando seu ok, aprovado sem horário, agendado e no ar.
// No notebook: uma grade da semana (perfis nas linhas, dias nas colunas).
// No celular: uma lista dia a dia, com filtro por perfil.
// Os dados vêm de cache/robos.json (gravado por src/robos.js, só leitura dos robôs).

const R = require('./regras');
const D = require('./datas');
const { esc } = require('./html');
const { nomePerfil } = require('./hoje');

const ESTADOS = [
  ['esperando', 'esperando seu ok'],
  ['fila', 'aprovado, sem horário'],   // pronto e aprovado, mas ainda sem dia e hora para sair
  ['agendado', 'agendado'],
  ['no_ar', 'no ar'],
];
const NOME_ESTADO = Object.fromEntries(ESTADOS);
const REDE_CURTA = { instagram: 'IG', facebook: 'FB', tiktok: 'TK', youtube: 'YT', x: 'X', kwai: 'KW', threads: 'TH', pinterest: 'PI' };
const DIA_CURTO = { seg: 'seg', ter: 'ter', qua: 'qua', qui: 'qui', sex: 'sex', sab: 'sáb', dom: 'dom' };

// Todos os posts de todos os robôs, com o dia e a hora já em Brasília
function juntarPosts(robos) {
  const lista = [];
  for (const [perfil, r] of Object.entries((robos && robos.robos) || {})) {
    for (const p of r.posts || []) {
      if (!p.quando || isNaN(new Date(p.quando))) continue;
      lista.push({ ...p, perfil, dia: D.diaDoInstante(p.quando), hora: D.horaDoInstante(p.quando) });
    }
  }
  return lista.sort((a, b) => new Date(a.quando) - new Date(b.quando));
}

// Logotipo do perfil (dados/logos/) ou, sem logo, as iniciais na cor da ficha
const corValida = (c) => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '';
function avatar(dados, perfil) {
  const nome = nomePerfil(dados, perfil);
  const logo = dados.logos && dados.logos[perfil];
  if (logo) return '<img class="avatar" src="' + esc(logo) + '" alt="" title="' + esc(nome) + '" loading="lazy">';
  const cores = (dados.perfis[perfil] && dados.perfis[perfil].cores) || {};
  const fundo = corValida(cores.primaria), letra = corValida(cores.texto);
  const iniciais = nome.split(/\s+/).map(p => p.replace(/[^\p{L}\p{N}]/gu, '')[0] || '').join('').slice(0, 2).toUpperCase();
  return '<span class="avatar" title="' + esc(nome) + '"' + (fundo ? ' style="background:' + fundo + (letra ? ';color:' + letra : '') + '"' : '') + '>' + esc(iniciais) + '</span>';
}

// Um cartão de post. comPerfil = mostra o nome do perfil (na lista do celular)
function cartao(dados, p, comPerfil, comDia = false) {
  const redes = (p.redes || []).map(r => '<span class="rede-' + esc(r.estado) + '" title="' + esc(R.REDE_NOME[r.rede] || r.rede) + ': ' + esc(NOME_ESTADO[r.estado] || r.estado) + '">' +
    esc(REDE_CURTA[r.rede] || r.rede) + '</span>').join('');
  const link = (p.redes || []).find(r => r.url);
  const dia = comDia ? DIA_CURTO[D.diaSemana(p.dia)] + ' ' + D.dataBR(p.dia) + ' ' : '';
  const corpo = '<span class="post-topo"><b class="hora">' + esc(dia + p.hora) + '</b>' +
    (comPerfil ? '<span class="post-perfil">' + avatar(dados, p.perfil) + esc(nomePerfil(dados, p.perfil)) + '</span>' : '') + '</span>' +
    '<span class="post-titulo">' + esc(p.titulo) + '</span>' +
    '<span class="post-meta"><span class="estado">' + esc(NOME_ESTADO[p.estado] || p.estado) + '</span>' +
    (p.tipo ? ' · ' + esc(p.tipo) : '') + (redes ? ' <span class="redes">' + redes + '</span>' : '') + '</span>' +
    // prévia do que vai sair (vídeo ou arte): abre numa aba nova
    (p.previa && !link ? '<a class="previa" href="' + esc(p.previa) + '" target="_blank" rel="noopener">' +
      (/\.(png|jpe?g|webp)$/i.test(p.previa) ? '🖼️ ver arte' : '▶️ ver vídeo') + '</a>' : '');
  const attrs = ' class="post est-' + esc(p.estado) + '" data-perfil="' + esc(p.perfil) + '"';
  return link ? '<a' + attrs + ' href="' + esc(link.url) + '" target="_blank" rel="noopener">' + corpo + '</a>' : '<div' + attrs + '>' + corpo + '</div>';
}

function abaAgendados(dados, robos, data) {
  const cab = '<div class="cab-aba"><h1>Agendados</h1><div class="miudo">só leitura dos robôs</div></div>';
  if (!robos) {
    return '<section class="aba" id="agendados">' + cab +
      '<div class="aviso amarelo">Os robôs ainda não foram lidos. Isso acontece quando falta o segredo GH_LEITURA ou quando a leitura falhou (o aviso chega no Telegram).</div></section>';
  }

  const posts = juntarPosts(robos);
  const comRobo = R.PERFIS.filter(p => (dados.config.robos || []).some(r => r.perfil === p));
  const erros = Object.entries(robos.robos || {}).filter(([, r]) => !r.ok)
    .map(([p, r]) => '<li><b>' + esc(nomePerfil(dados, p)) + ':</b> ' + esc(r.erro) + '</li>').join('');

  // "Esperando seu ok" só dos últimos 3 dias: pauta mais velha que isso foi esquecida e não pede mais ação
  const limiteEsperando = D.somarDias(data, -2);
  // Resumo: quantos em cada situação (de hoje para a frente, e os esperando recentes)
  const ativos = posts.filter(p => p.estado === 'esperando' ? p.dia >= limiteEsperando : p.dia >= data);
  const resumo = '<div class="resumo-estados">' + ESTADOS.map(([e, nome]) =>
    '<span class="chip-estado est-' + e + '"><b>' + ativos.filter(p => p.estado === e).length + '</b> ' + nome + '</span>').join('') + '</div>';

  // Lista de "esperando seu ok": é o que pede ação
  const esperando = posts.filter(p => p.estado === 'esperando' && p.dia >= limiteEsperando).reverse(); // mais novos primeiro
  const blocoEsperando = esperando.length
    ? '<details class="cartao dobra" data-dobra="esperando" open><summary><h2><span>Esperando seu ok no Telegram</span><span class="min">' + esperando.length + '</span></h2></summary><div class="posts">' +
      esperando.map(p => cartao(dados, p, true, true)).join('') + '</div></details>'
    : '';

  // Filtro por perfil (celular)
  const filtros = '<div class="filtros filtro-perfil"><button class="ativo" data-perfil="todos">Todos</button>' +
    comRobo.map(p => '<button data-perfil="' + esc(p) + '">' + esc(nomePerfil(dados, p)) + '</button>').join('') + '</div>';

  // Duas semanas: esta e a próxima
  const seg = D.segundaDaSemana(data);
  const semanas = [0, 7].map((desloc, k) => {
    const inicio = D.somarDias(seg, desloc);
    const dias = [0, 1, 2, 3, 4, 5, 6].map(i => D.somarDias(inicio, i));
    const titulo = (k === 0 ? 'Esta semana' : 'Próxima semana') + ' · ' + D.dataBR(dias[0]) + ' a ' + D.dataBR(dias[6]);

    // Grade (notebook)
    const cabDias = dias.map(d => '<th' + (d === data ? ' class="hoje"' : '') + '>' + DIA_CURTO[D.diaSemana(d)] + ' <b>' + d.slice(8) + '</b>' + (d === data ? ' · hoje' : '') + '</th>').join('');
    const linhas = R.PERFIS.map(p => {
      const temRobo = comRobo.includes(p);
      return '<tr><th class="perfil">' + avatar(dados, p) + esc(nomePerfil(dados, p)) + (temRobo ? '' : '<div class="miudo">sem robô</div>') + '</th>' +
        dias.map(d => '<td' + (d === data ? ' class="hoje"' : '') + '>' +
          posts.filter(x => x.perfil === p && x.dia === d).map(x => cartao(dados, x, false)).join('') + '</td>').join('') + '</tr>';
    }).join('');
    const grade = '<div class="grade-semana-wrap so-largo"><table class="grade-semana"><tr><th class="perfil"></th>' + cabDias + '</tr>' + linhas + '</table></div>';

    // Lista dia a dia (celular)
    const lista = '<div class="so-celular">' + dias.map(d => {
      const doDia = posts.filter(x => x.dia === d);
      // só o dia de hoje começa aberto (pedido do Igor, 30/12/2026)
      return '<details class="dia dobra' + (d === data ? ' hoje' : '') + '" data-dia="' + d + '"' + (d === data ? ' open' : '') + '><summary><h3>' + D.nomeDia(d) + ', ' + D.dataBR(d) + (d === data ? ' · hoje' : '') +
        '<span class="min">' + (doDia.length || 'nada') + '</span></h3></summary>' +
        (doDia.length ? '<div class="posts">' + doDia.map(x => cartao(dados, x, true)).join('') + '</div>' : '<p class="miudo nada">nada</p>') + '</details>';
    }).join('') + '</div>';

    return '<div class="semana" data-semana="' + k + '"' + (k ? ' hidden' : '') + '><h2 class="titulo-semana">' + titulo + '</h2>' + grade + lista + '</div>';
  }).join('');

  const botoesSemana = '<div class="filtros filtro-semana"><button class="ativo" data-semana="0">Esta semana</button><button data-semana="1">Próxima semana</button></div>';
  const semRobo = R.PERFIS.filter(p => !comRobo.includes(p)).map(p => nomePerfil(dados, p));

  return '<section class="aba" id="agendados">' + cab +
    (erros ? '<div class="aviso vermelho">Não deu para ler alguns robôs (o resto está certo):<ul style="margin:.3rem 0 0;padding-left:1.1rem">' + erros + '</ul></div>' : '') +
    resumo + blocoEsperando +
    '<details class="dobra" data-dobra="calendario" open><summary><h2 class="titulo-dobra">Calendário</h2></summary>' +
    botoesSemana + filtros + semanas + '</details>' +
    '<p class="miudo">O Fafito posta na hora, sem agenda. A hora da última leitura dos robôs está no rodapé.' + (semRobo.length ? ' Sem robô: ' + esc(semRobo.join(', ')) + '.' : '') + '</p>' +
    '</section>';
}

module.exports = { abaAgendados, juntarPosts, avatar };
