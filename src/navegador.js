// 🖱️ O JavaScript que roda NO NAVEGADOR (vai dentro da página gerada).
// Faz 4 coisas: troca de aba, guarda os ✅ da aba Hoje, filtra as abas Agendados e Seguir
// e pede a leitura "ao vivo" dos robôs (Cloudflare) para atualizar Agendados e Robôs.
// Os ✅ ficam guardados só neste navegador (celular e notebook não se enxergam) e zeram no dia seguinte.
// Tudo com try/catch: se o navegador não deixar guardar (aba anônima etc.), a página funciona igual.

(function () {
  document.documentElement.classList.add('js');
  var pagina = document.body;
  var DATA = pagina.getAttribute('data-hoje');   // data da lista, ex.: "2026-12-02" (a leitura ao vivo pode trocar)
  var CHAVE = 'central-feitos-' + DATA;           // um registro de ✅ por dia

  // ---------------------------------------------------------- abas
  var abas = Array.prototype.slice.call(document.querySelectorAll('nav.abas a'));
  var abaAtual = 'hoje';
  function mostrarAba(id) {
    // endereço com aba desconhecida (#xyz) abre a aba Hoje
    var existe = abas.some(function (a) { return a.getAttribute('href') === '#' + id; });
    if (!existe) id = 'hoje';
    abaAtual = id;
    document.querySelectorAll('section.aba').forEach(function (s) {
      s.classList.toggle('ativa', s.id === id);
    });
    abas.forEach(function (a) { a.classList.toggle('ativa', a.getAttribute('href') === '#' + id); });
  }
  abas.forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('href').slice(1);
      mostrarAba(id);
      try { history.replaceState(null, '', '#' + id); } catch (e) { /* sem histórico: tudo bem */ }
      window.scrollTo(0, 0);
    });
  });
  mostrarAba((location.hash || '#hoje').slice(1));

  // ---------------------------------------------------------- ✅ da aba Hoje
  function lerFeitos() {
    try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; }
  }
  function gravarFeitos(f) {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(f));
      // apaga os registros de dias anteriores (zerar no dia seguinte)
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('central-feitos-') === 0 && k !== CHAVE) localStorage.removeItem(k);
      }
    } catch (e) { /* não deu para guardar: os ✅ valem só enquanto a página estiver aberta */ }
  }

  // Vira função (09/12/2026) porque a leitura ao vivo pode trocar a aba Hoje pela lista do dia certo.
  var caixas = [], total = 0, feitos = {};
  function atualizar() {
    var feitas = 0;
    caixas.forEach(function (c) {
      if (c.checked) feitas++;
      var rotulo = c.closest('label');
      if (rotulo) rotulo.classList.toggle('feito', c.checked);
    });
    var nf = document.getElementById('feitas');
    if (nf) nf.textContent = feitas;
    var barra = document.getElementById('barra-feitos');
    if (barra) barra.style.width = (total ? Math.round(feitas * 100 / total) : 0) + '%';
  }
  function ligarHoje() {
    caixas = Array.prototype.slice.call(document.querySelectorAll('#hoje input[data-chave]'));
    feitos = lerFeitos();
    total = caixas.length;
    caixas.forEach(function (c) {
      c.checked = !!feitos[c.getAttribute('data-chave')];
      c.addEventListener('change', function () {
        if (c.checked) feitos[c.getAttribute('data-chave')] = 1;
        else delete feitos[c.getAttribute('data-chave')];
        gravarFeitos(feitos);
        atualizar();
      });
    });
    atualizar();
  }
  ligarHoje();

  // Aviso quando a lista é de outro dia (a página ainda não foi refeita depois da meia-noite)
  try {
    var hojeAqui = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    if (hojeAqui !== DATA) document.getElementById('aviso-outro-dia').hidden = false;
  } catch (e) { /* navegador sem fuso: sem aviso */ }

  // ---------------------------------------------------------- aba Agendados: semana, perfil e abrir/fechar
  // Vira função porque a leitura ao vivo troca a aba inteira e os botões novos precisam ser ligados de novo.
  var CHAVE_DOBRAS = 'central-dobras';
  function ligarAgendados() {
    var botoesSemana = Array.prototype.slice.call(document.querySelectorAll('.filtro-semana button'));
    botoesSemana.forEach(function (b) {
      b.addEventListener('click', function () {
        botoesSemana.forEach(function (x) { x.classList.toggle('ativo', x === b); });
        document.querySelectorAll('#agendados .semana').forEach(function (s) {
          s.hidden = s.getAttribute('data-semana') !== b.getAttribute('data-semana');
        });
      });
    });
    var botoesPerfil = Array.prototype.slice.call(document.querySelectorAll('.filtro-perfil button'));
    botoesPerfil.forEach(function (b) {
      b.addEventListener('click', function () {
        var perfil = b.getAttribute('data-perfil');
        botoesPerfil.forEach(function (x) { x.classList.toggle('ativo', x === b); });
        document.querySelectorAll('#agendados .so-celular .post').forEach(function (p) {
          p.hidden = perfil !== 'todos' && p.getAttribute('data-perfil') !== perfil;
        });
      });
    });
    // Aberto/fechado de "Esperando" e "Calendário" fica lembrado neste navegador
    var dobras = {};
    try { dobras = JSON.parse(localStorage.getItem(CHAVE_DOBRAS) || '{}') || {}; } catch (e) { dobras = {}; }
    document.querySelectorAll('details[data-dobra]').forEach(function (d) {
      var nome = d.getAttribute('data-dobra');
      if (dobras[nome] === 0) d.open = false;
      d.addEventListener('toggle', function () {
        dobras[nome] = d.open ? 1 : 0;
        try { localStorage.setItem(CHAVE_DOBRAS, JSON.stringify(dobras)); } catch (e) { /* sem guardar: tudo bem */ }
      });
    });
  }
  ligarAgendados();

  // ---------------------------------------------------------- leitura ao vivo (Agendados e Robôs)
  // A página já vem com a última leitura do painel. Ao abrir, pede /api/vivo (função da Cloudflare,
  // que lê os robôs na hora) e troca as duas abas. Se demorar ou der erro, fica tudo como estava.
  function trocarAba(id, html) {
    var velha = document.getElementById(id);
    if (!velha || !html) return;
    var caixa = document.createElement('div');
    caixa.innerHTML = html;
    var nova = caixa.firstElementChild;
    if (nova && nova.id === id) velha.parentNode.replaceChild(nova, velha);
  }
  function botaoAtivo(seletor, attr) {
    var b = document.querySelector(seletor + ' button.ativo');
    return b ? b.getAttribute(attr) : null;
  }
  function lerAoVivo() {
    if (!window.fetch || location.protocol === 'file:') return; // abrindo o arquivo no computador: sem função
    var ctrl = window.AbortController ? new AbortController() : null;
    var espera = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);
    fetch('api/vivo', { signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        clearTimeout(espera);
        if (!j || !j.ok || !j.html) return;
        // guarda o que você tinha escolhido (semana e perfil) para escolher de novo depois da troca
        var semana = botaoAtivo('#agendados .filtro-semana', 'data-semana');
        var perfil = botaoAtivo('#agendados .filtro-perfil', 'data-perfil');
        // aba Hoje (09/12/2026): a página é de outro dia (o Painel não rodou) → troca pela lista de hoje
        if (j.data && j.data !== DATA && j.html.hoje) {
          trocarAba('hoje', j.html.hoje);
          DATA = j.data;
          CHAVE = 'central-feitos-' + DATA;
          pagina.setAttribute('data-hoje', DATA);
          ligarHoje();
          if (j.topo) {
            var t = document.querySelector('.topo h1');
            if (t) t.textContent = j.topo.titulo;
            var linha = document.querySelector('.topo .titulo .miudo');
            if (linha) linha.textContent = j.topo.linha;
          }
          var marca = document.querySelector('#hoje .cab-aba');
          if (marca) {
            var mh = document.createElement('span');
            mh.className = 'ao-vivo';
            mh.textContent = '● lista de hoje · ' + j.hora;
            marca.appendChild(mh);
          }
        }
        trocarAba('agendados', j.html.agendados);
        trocarAba('robos', j.html.robos);
        ligarAgendados();
        var bs = document.querySelector('#agendados .filtro-semana button[data-semana="' + semana + '"]');
        if (bs) bs.click();
        var bp = document.querySelector('#agendados .filtro-perfil button[data-perfil="' + perfil + '"]');
        if (bp) bp.click();
        mostrarAba(abaAtual);
        // marca "ao vivo" nas duas abas e no rodapé
        document.querySelectorAll('#agendados .cab-aba, #robos .cab-aba').forEach(function (c) {
          var m = document.createElement('span');
          m.className = 'ao-vivo';
          m.textContent = '● ao vivo · ' + j.hora;
          c.appendChild(m);
        });
        var lidos = document.getElementById('lidos');
        if (lidos) lidos.textContent = ' · robôs lidos ao vivo às ' + j.hora;
      })
      .catch(function () { clearTimeout(espera); /* sem leitura ao vivo: fica a do painel */ });
  }
  lerAoVivo();

  // ---------------------------------------------------------- aba Métricas: botões de rede (07/12/2026)
  // A página já traz uma vista por rede; o botão só mostra uma e esconde as outras. A escolha fica guardada.
  var CHAVE_MREDE = 'central-metricas-rede';
  var botoesMRede = Array.prototype.slice.call(document.querySelectorAll('.filtro-mrede button[data-mrede]'));
  function mostrarMRede(rede) {
    var existe = botoesMRede.some(function (b) { return b.getAttribute('data-mrede') === rede; });
    if (!existe) rede = 'todas';
    botoesMRede.forEach(function (b) { b.classList.toggle('ativo', b.getAttribute('data-mrede') === rede); });
    document.querySelectorAll('#metricas .vista-rede').forEach(function (v) {
      v.hidden = v.getAttribute('data-mrede') !== rede;
    });
  }
  botoesMRede.forEach(function (b) {
    b.addEventListener('click', function () {
      var rede = b.getAttribute('data-mrede');
      mostrarMRede(rede);
      try { localStorage.setItem(CHAVE_MREDE, rede); } catch (e) { /* sem guardar: tudo bem */ }
    });
  });
  var redeGuardada = 'todas';
  try { redeGuardada = localStorage.getItem(CHAVE_MREDE) || 'todas'; } catch (e) { /* fica em Todas */ }
  if (botoesMRede.length) mostrarMRede(redeGuardada);

  // ---------------------------------------------------------- aba Assuntos: copiar o /pauta (24/12/2026)
  document.querySelectorAll('#assuntos button[data-copiar]').forEach(function (b) {
    b.addEventListener('click', function () {
      function avisar(t) { b.textContent = t; setTimeout(function () { b.textContent = 'copiar'; }, 2000); }
      try {
        navigator.clipboard.writeText(b.getAttribute('data-copiar'))
          .then(function () { avisar('copiado ✓'); }, function () { avisar('segure o texto'); });
      } catch (e) { avisar('segure o texto'); /* navegador sem copiar: dá para selecionar o texto ao lado */ }
    });
  });

  // ---------------------------------------------------------- filtro por rede (aba Seguir)
  var botoes = Array.prototype.slice.call(document.querySelectorAll('.filtros button[data-rede]'));
  botoes.forEach(function (b) {
    b.addEventListener('click', function () {
      var rede = b.getAttribute('data-rede');
      botoes.forEach(function (x) { x.classList.toggle('ativo', x === b); });
      document.querySelectorAll('#seguir li[data-rede]').forEach(function (li) {
        li.hidden = rede !== 'todas' && li.getAttribute('data-rede') !== rede;
      });
    });
  });
})();
