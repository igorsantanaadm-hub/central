// 🔎 O "fiscal" dos arquivos de dados/.
// Lê cada YAML e confere campos obrigatórios, valores permitidos, datas e ids de perfil.
// Devolve uma lista de erros, cada um dizendo ONDE está o problema, por exemplo:
//   contas.yml → giro-60 → tiktok → status: "criadaa" não é permitido (use: falta_criar, criada, …)
//
// Uso:
//   node src/validar.js          → confere a pasta dados/ e mostra os erros
//   require('./validar').validarTudo(pasta)  → usado pelos testes

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const R = require('./regras');

const PASTA_PADRAO = path.join(__dirname, '..', 'dados');

// ------------------------------------------------------------------ ajudantes
// "Fiscal" guarda os erros encontrados. Cada conferência recebe o "caminho" do campo
// (ex.: ['contas.yml', 'giro-60', 'tiktok', 'status']) para a mensagem apontar o lugar.
function criarFiscal() {
  const erros = [];
  const onde = (caminho) => caminho.join(' → ');
  const erro = (caminho, msg) => erros.push(onde(caminho) + ': ' + msg);
  const mostrar = (v) => JSON.stringify(v);

  const f = {
    erros,
    erro,

    // Objeto (bloco com "chave: valor")
    objeto(v, caminho) {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) {
        erro(caminho, 'deveria ser um bloco com campos (chave: valor)');
        return false;
      }
      return true;
    },

    // Lista (- item, ou [a, b])
    lista(v, caminho) {
      if (!Array.isArray(v)) { erro(caminho, 'deveria ser uma lista, ex.: [] ou [a, b]'); return false; }
      return true;
    },

    // Campo que precisa existir no bloco
    tem(obj, campo, caminho) {
      if (!(campo in obj)) { erro(caminho, 'falta o campo "' + campo + '"'); return false; }
      return true;
    },

    // Campos com nome desconhecido (pega erro de digitação, ex.: "statuss")
    soCampos(obj, permitidos, caminho) {
      for (const k of Object.keys(obj)) {
        if (!permitidos.includes(k)) erro(caminho.concat(k), 'campo desconhecido (os campos aceitos são: ' + permitidos.join(', ') + ')');
      }
    },

    // Texto. obrigatorio = não pode ficar vazio.
    texto(v, caminho, obrigatorio = false) {
      if (typeof v !== 'string') { erro(caminho, 'deveria ser um texto entre aspas, ex.: "..." (veio ' + mostrar(v) + ')'); return false; }
      if (obrigatorio && v.trim() === '') { erro(caminho, 'não pode ficar vazio'); return false; }
      return true;
    },

    // Um valor de uma lista fechada
    escolha(v, permitidos, caminho) {
      if (!permitidos.includes(v)) {
        erro(caminho, mostrar(v) + ' não é permitido (use: ' + permitidos.filter(p => p !== '').join(', ') + ')');
        return false;
      }
      return true;
    },

    // Número inteiro dentro de um intervalo
    inteiro(v, caminho, min, max) {
      if (!Number.isInteger(v)) { erro(caminho, 'deveria ser um número inteiro (veio ' + mostrar(v) + ')'); return false; }
      if (min !== undefined && v < min) { erro(caminho, 'deveria ser no mínimo ' + min + ' (veio ' + v + ')'); return false; }
      if (max !== undefined && v > max) { erro(caminho, 'deveria ser no máximo ' + max + ' (veio ' + v + ')'); return false; }
      return true;
    },

    // Sim/não
    booleano(v, caminho) {
      if (typeof v !== 'boolean') { erro(caminho, 'deveria ser true ou false (veio ' + mostrar(v) + ')'); return false; }
      return true;
    },

    // Data no formato ano-mês-dia, e que exista de verdade (31/02 não passa)
    data(v, caminho) {
      const s = String(v);
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      if (!m) { erro(caminho, 'data deveria estar no formato ano-mês-dia, ex.: 2026-12-25 (veio ' + mostrar(v) + ')'); return false; }
      const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const dt = new Date(Date.UTC(a, me - 1, d));
      if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d) {
        erro(caminho, 'a data ' + s + ' não existe no calendário');
        return false;
      }
      return true;
    },

    // Repositório do GitHub "dono/nome". vazioOk = pode ficar "" (ainda não existe).
    repo(v, caminho, vazioOk) {
      if (!f.texto(v, caminho)) return false;
      if (v === '' && vazioOk) return true;
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(v)) { erro(caminho, 'repositório deveria ser "dono/nome", ex.: igorsantanaadm-hub/sabia-nao (veio ' + mostrar(v) + ')'); return false; }
      return true;
    },

    // Lista de textos
    listaDeTextos(v, caminho) {
      if (!f.lista(v, caminho)) return;
      v.forEach((x, i) => f.texto(x, caminho.concat('item ' + (i + 1))));
    },

    // Ids que não podem se repetir
    semRepetir(itens, campo, caminho) {
      const vistos = new Set();
      for (const it of itens) {
        if (!it || typeof it !== 'object') continue;
        const id = it[campo];
        if (id === undefined) continue;
        if (vistos.has(id)) erro(caminho, campo + ' ' + mostrar(id) + ' aparece mais de uma vez');
        vistos.add(id);
      }
    },
  };
  return f;
}

// Lê um YAML. Datas ficam como texto (CORE_SCHEMA), para conferirmos nós mesmos.
// Devolve { ok: true, dados } ou { ok: false } (o erro já fica anotado no fiscal).
// Arquivo só com comentários vira dados = null.
function lerYaml(arquivo, nome, f) {
  if (!fs.existsSync(arquivo)) { f.erro([nome], 'arquivo não encontrado'); return { ok: false }; }
  try {
    const dados = yaml.load(fs.readFileSync(arquivo, 'utf8'), { schema: yaml.CORE_SCHEMA, filename: nome });
    return { ok: true, dados: dados === undefined ? null : dados };
  } catch (e) {
    const linha = e.mark ? ' (linha ' + (e.mark.line + 1) + ')' : '';
    f.erro([nome], 'o arquivo não pôde ser lido' + linha + ': ' + (e.reason || e.message) +
      '. Confira os espaços no começo da linha, os ":" e as aspas.');
    return { ok: false };
  }
}

// Nome do item numa lista: "item 3 (T03)"
const nomeItem = (i, it, campo) => 'item ' + (i + 1) + (it && it[campo] ? ' (' + it[campo] + ')' : '');

// ------------------------------------------------------------------ config.yml
function validarConfig(d, f) {
  const c = ['config.yml'];
  if (!f.objeto(d, c)) return;
  f.soCampos(d, ['rodizio', 'parado_apos_horas', 'robos', 'parecidos', 'analise', 'vigia', 'metas_views_semana'], c);

  // metas_views_semana (opcional, 31/12/2026): { perfil: views por semana }, barra dos telões do escritório
  if ('metas_views_semana' in d && f.objeto(d.metas_views_semana, c.concat('metas_views_semana'))) {
    f.soCampos(d.metas_views_semana, R.PERFIS, c.concat('metas_views_semana'));
    for (const [p, n] of Object.entries(d.metas_views_semana)) f.inteiro(n, c.concat('metas_views_semana', p), 1);
  }

  // vigia (opcional, 10/12/2026): { perfil: { estoque_horas | sem_post_horas } }
  if ('vigia' in d && f.objeto(d.vigia, c.concat('vigia'))) {
    f.soCampos(d.vigia, R.PERFIS, c.concat('vigia'));
    for (const [p, regra] of Object.entries(d.vigia)) {
      const cp = c.concat('vigia', p);
      if (!f.objeto(regra, cp)) continue;
      f.soCampos(regra, ['estoque_horas', 'sem_post_horas'], cp);
      for (const k of ['estoque_horas', 'sem_post_horas']) if (k in regra) f.inteiro(regra[k], cp.concat(k), 1);
    }
  }

  // analise (opcional, 10/12/2026): modelos do Gemini da análise da semana
  if ('analise' in d && f.objeto(d.analise, c.concat('analise'))) {
    f.soCampos(d.analise, ['modelo', 'modelo_reserva'], c.concat('analise'));
    for (const k of ['modelo', 'modelo_reserva']) {
      if (k in d.analise && d.analise[k] !== null && !/^gemini-[a-z0-9.\-]+$/.test(String(d.analise[k]))) {
        f.erro(c.concat('analise', k), 'deveria ser um nome de modelo do Gemini, ex.: gemini-3.6-flash');
      }
    }
  }

  // parecidos (opcional, 10/12/2026): { perfil: [outros perfis] } para as ideias cruzadas
  if ('parecidos' in d && f.objeto(d.parecidos, c.concat('parecidos'))) {
    f.soCampos(d.parecidos, R.PERFIS, c.concat('parecidos'));
    for (const [p, lista] of Object.entries(d.parecidos)) {
      const cp = c.concat('parecidos', p);
      if (!f.lista(lista, cp)) continue;
      for (const outro of lista) {
        if (f.escolha(outro, R.PERFIS, cp) && outro === p) f.erro(cp, 'o perfil não pode ser parecido com ele mesmo');
      }
    }
  }

  if (f.tem(d, 'rodizio', c) && f.objeto(d.rodizio, c.concat('rodizio'))) {
    f.soCampos(d.rodizio, R.DIAS, c.concat('rodizio'));
    for (const dia of R.DIAS) {
      if (f.tem(d.rodizio, dia, c.concat('rodizio'))) f.escolha(d.rodizio[dia], R.PERFIS.concat(R.RODIZIO_EXTRA), c.concat('rodizio', dia));
    }
  }
  if (f.tem(d, 'parado_apos_horas', c)) f.inteiro(d.parado_apos_horas, c.concat('parado_apos_horas'), 1);

  if (f.tem(d, 'robos', c) && f.lista(d.robos, c.concat('robos'))) {
    d.robos.forEach((r, i) => {
      const ci = c.concat('robos', 'item ' + (i + 1));
      if (!f.objeto(r, ci)) return;
      f.soCampos(r, ['perfil', 'repo', 'bot'], ci);
      if (f.tem(r, 'perfil', ci)) f.escolha(r.perfil, R.PERFIS, ci.concat('perfil'));
      if (f.tem(r, 'repo', ci)) f.repo(r.repo, ci.concat('repo'), false);
      // nome de usuário do Telegram: 5 a 32 letras, números ou _, e o de bot termina em "bot"
      if (r.bot !== undefined && !/^(?=.{5,32}$)[a-z]\w*bot$/i.test(r.bot)) f.erro(ci.concat('bot'), 'escreva o nome do bot no Telegram, sem @ (ex.: giro60bot)');
    });
  }
}

// ------------------------------------------------------------------ tarefas.yml
function validarTarefas(d, f) {
  const c = ['tarefas.yml'];
  if (!f.lista(d, c)) return;
  const campos = ['id', 'titulo', 'frequencia', 'perfis', 'so_com_rede', 'quantidade', 'dia', 'dia_do_mes', 'registrar_em'];
  d.forEach((t, i) => {
    const ci = c.concat(nomeItem(i, t, 'id'));
    if (!f.objeto(t, ci)) return;
    f.soCampos(t, campos, ci);
    if (f.tem(t, 'id', ci) && f.texto(t.id, ci.concat('id'), true) && !/^T\d{2,}$/.test(t.id)) {
      f.erro(ci.concat('id'), 'id deveria ser T seguido de números, ex.: T14');
    }
    if (f.tem(t, 'titulo', ci)) f.texto(t.titulo, ci.concat('titulo'), true);

    if (f.tem(t, 'frequencia', ci) && f.escolha(t.frequencia, R.FREQUENCIAS, ci.concat('frequencia'))) {
      // semanal precisa do dia da semana; mensal precisa do dia do mês
      if (t.frequencia === 'semanal') { if (f.tem(t, 'dia', ci)) f.escolha(t.dia, R.DIAS, ci.concat('dia')); }
      else if ('dia' in t) f.erro(ci.concat('dia'), 'só vale para frequencia: semanal');
      if (t.frequencia === 'mensal') { if (f.tem(t, 'dia_do_mes', ci)) f.inteiro(t.dia_do_mes, ci.concat('dia_do_mes'), 1, 31); }
      else if ('dia_do_mes' in t) f.erro(ci.concat('dia_do_mes'), 'só vale para frequencia: mensal');
    }
    if ('perfis' in t && f.lista(t.perfis, ci.concat('perfis'))) {
      t.perfis.forEach(p => f.escolha(p, R.PERFIS.concat(R.PERFIS_TAREFA_EXTRA), ci.concat('perfis')));
    }
    if ('so_com_rede' in t) f.escolha(t.so_com_rede, R.REDES, ci.concat('so_com_rede'));
    if ('quantidade' in t) f.inteiro(t.quantidade, ci.concat('quantidade'), 1);
    if ('registrar_em' in t) f.escolha(t.registrar_em, R.ARQUIVOS, ci.concat('registrar_em'));
  });
  f.semRepetir(d, 'id', c);
}

// ------------------------------------------------------------------ contas.yml
function validarContas(d, f) {
  const c = ['contas.yml'];
  if (!f.objeto(d, c)) return;
  for (const k of Object.keys(d)) if (!R.PERFIS.includes(k)) f.erro(c.concat(k), 'perfil desconhecido (use: ' + R.PERFIS.join(', ') + ')');

  for (const perfil of R.PERFIS) {
    const cp = c.concat(perfil);
    if (!f.tem(d, perfil, c) || !f.objeto(d[perfil], cp)) continue;
    for (const k of Object.keys(d[perfil])) if (!R.REDES.includes(k)) f.erro(cp.concat(k), 'rede desconhecida (use: ' + R.REDES.join(', ') + ')');

    for (const rede of R.REDES) {
      const cr = cp.concat(rede);
      if (!f.tem(d[perfil], rede, cp) || !f.objeto(d[perfil][rede], cr)) continue;
      const conta = d[perfil][rede];
      f.soCampos(conta, ['status', 'usuario', 'principal', 'pendencias'], cr);
      if (f.tem(conta, 'status', cr)) f.escolha(conta.status, R.STATUS_CONTA, cr.concat('status'));
      if (f.tem(conta, 'usuario', cr)) f.texto(conta.usuario, cr.concat('usuario'));
      if (f.tem(conta, 'principal', cr)) f.booleano(conta.principal, cr.concat('principal'));
      if (f.tem(conta, 'pendencias', cr)) f.listaDeTextos(conta.pendencias, cr.concat('pendencias'));
    }
  }
}

// ------------------------------------------------------------------ perfis/<id>.yml
function validarPerfil(d, id, f) {
  const c = ['perfis/' + id + '.yml'];
  if (!f.objeto(d, c)) return;
  const campos = ['id', 'nome', 'nicho', 'tom', 'voz', 'voz_reserva', 'cores', 'fontes', 'bio_padrao',
    'hashtags_fixas', 'duracao_s', 'horarios', 'regras_conteudo', 'proibido', 'repo_robo'];
  f.soCampos(d, campos, c);

  if (f.tem(d, 'id', c) && d.id !== id) f.erro(c.concat('id'), 'deveria ser "' + id + '" (igual ao nome do arquivo), veio ' + JSON.stringify(d.id));
  if (f.tem(d, 'nome', c)) f.texto(d.nome, c.concat('nome'), true);
  for (const k of ['nicho', 'tom', 'bio_padrao']) if (f.tem(d, k, c)) f.texto(d[k], c.concat(k));

  // voz e voz_reserva: { motor, id, pitch }
  for (const k of ['voz', 'voz_reserva']) {
    if (k === 'voz_reserva' && !(k in d)) continue; // a reserva é opcional
    const cv = c.concat(k);
    if (!f.tem(d, k, c) || !f.objeto(d[k], cv)) continue;
    f.soCampos(d[k], ['motor', 'id', 'pitch'], cv);
    if (f.tem(d[k], 'motor', cv)) f.escolha(d[k].motor, R.MOTORES_VOZ, cv.concat('motor'));
    if (f.tem(d[k], 'id', cv)) f.texto(d[k].id, cv.concat('id'));
    if (f.tem(d[k], 'pitch', cv)) f.inteiro(d[k].pitch, cv.concat('pitch'), -50, 50);
  }

  // cores: "#RRGGBB" ou "" (ainda não definida)
  const cc = c.concat('cores');
  if (f.tem(d, 'cores', c) && f.objeto(d.cores, cc)) {
    const nomes = ['primaria', 'secundaria', 'fundo', 'texto'];
    f.soCampos(d.cores, nomes, cc);
    for (const n of nomes) {
      if (!f.tem(d.cores, n, cc) || !f.texto(d.cores[n], cc.concat(n))) continue;
      if (d.cores[n] !== '' && !/^#[0-9A-Fa-f]{6}$/.test(d.cores[n])) f.erro(cc.concat(n), 'cor deveria ser "#" + 6 letras/números, ex.: "#19B5A9" (veio ' + JSON.stringify(d.cores[n]) + ')');
    }
  }

  const cf = c.concat('fontes');
  if (f.tem(d, 'fontes', c) && f.objeto(d.fontes, cf)) {
    f.soCampos(d.fontes, ['titulo', 'legenda'], cf);
    for (const n of ['titulo', 'legenda']) if (f.tem(d.fontes, n, cf)) f.texto(d.fontes[n], cf.concat(n));
  }

  // duração em segundos: números, ou "" nos dois (ainda não definida)
  const cd = c.concat('duracao_s');
  if (f.tem(d, 'duracao_s', c) && f.objeto(d.duracao_s, cd)) {
    f.soCampos(d.duracao_s, ['min', 'max'], cd);
    const { min, max } = d.duracao_s;
    if (!(min === '' && max === '')) {
      const ok1 = f.tem(d.duracao_s, 'min', cd) && f.inteiro(min, cd.concat('min'), 1, 3600);
      const ok2 = f.tem(d.duracao_s, 'max', cd) && f.inteiro(max, cd.concat('max'), 1, 3600);
      if (ok1 && ok2 && min > max) f.erro(cd, 'min (' + min + ') é maior que max (' + max + ')');
    }
  }

  if (f.tem(d, 'horarios', c) && f.lista(d.horarios, c.concat('horarios'))) {
    d.horarios.forEach(h => {
      if (typeof h !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) f.erro(c.concat('horarios'), 'horário deveria ser "HH:MM" entre aspas, ex.: "12:00" (veio ' + JSON.stringify(h) + ')');
    });
  }
  for (const k of ['hashtags_fixas', 'regras_conteudo', 'proibido']) if (f.tem(d, k, c)) f.listaDeTextos(d[k], c.concat(k));
  if (f.tem(d, 'repo_robo', c)) f.repo(d.repo_robo, c.concat('repo_robo'), true);
}

// ------------------------------------------------------------------ vencimentos.yml
function validarVencimentos(d, f) {
  const c = ['vencimentos.yml'];
  if (!f.lista(d, c)) return;
  d.forEach((v, i) => {
    const ci = c.concat(nomeItem(i, v, 'item'));
    if (!f.objeto(v, ci)) return;
    f.soCampos(v, ['item', 'vence', 'avisar_dias_antes', 'como_renovar'], ci);
    if (f.tem(v, 'item', ci)) f.texto(v.item, ci.concat('item'), true);
    if (f.tem(v, 'vence', ci)) f.data(v.vence, ci.concat('vence'));
    if (f.tem(v, 'avisar_dias_antes', ci)) f.inteiro(v.avisar_dias_antes, ci.concat('avisar_dias_antes'), 0, 365);
    if (f.tem(v, 'como_renovar', ci)) f.texto(v.como_renovar, ci.concat('como_renovar'));
  });
}

// ------------------------------------------------------------------ calendario.yml
function validarCalendario(d, f) {
  const c = ['calendario.yml'];
  if (!f.lista(d, c)) return;
  d.forEach((e, i) => {
    const ci = c.concat(nomeItem(i, e, 'titulo'));
    if (!f.objeto(e, ci)) return;
    f.soCampos(e, ['data', 'titulo', 'perfis', 'ideia'], ci);
    if (f.tem(e, 'data', ci)) f.data(e.data, ci.concat('data'));
    if (f.tem(e, 'titulo', ci)) f.texto(e.titulo, ci.concat('titulo'), true);
    if (f.tem(e, 'perfis', ci) && f.lista(e.perfis, ci.concat('perfis'))) {
      e.perfis.forEach(p => f.escolha(p, R.PERFIS.concat(['todos']), ci.concat('perfis')));
    }
    if (f.tem(e, 'ideia', ci)) f.texto(e.ideia, ci.concat('ideia'));
  });
}

// ------------------------------------------------------------------ contas-alvo.yml
function validarContasAlvo(d, f) {
  const c = ['contas-alvo.yml'];
  if (!f.objeto(d, c)) return;
  for (const perfil of Object.keys(d)) {
    const cp = c.concat(perfil);
    if (!f.escolha(perfil, R.PERFIS, cp)) continue;
    if (!f.lista(d[perfil], cp)) continue;
    d[perfil].forEach((a, i) => {
      const ci = cp.concat(nomeItem(i, a, 'usuario'));
      if (!f.objeto(a, ci)) return;
      f.soCampos(a, ['usuario', 'rede', 'por_que', 'seguindo'], ci);
      if (f.tem(a, 'usuario', ci)) f.texto(a.usuario, ci.concat('usuario'), true);
      if (f.tem(a, 'rede', ci)) f.escolha(a.rede, R.REDES, ci.concat('rede'));
      if (f.tem(a, 'por_que', ci)) f.texto(a.por_que, ci.concat('por_que'));
      if (f.tem(a, 'seguindo', ci)) f.booleano(a.seguindo, ci.concat('seguindo'));
    });
  }
}

// ------------------------------------------------------------------ aprendizados.yml
function validarAprendizados(d, f) {
  const c = ['aprendizados.yml'];
  if (!f.lista(d, c)) return;
  d.forEach((a, i) => {
    const ci = c.concat(nomeItem(i, a, 'id'));
    if (!f.objeto(a, ci)) return;
    f.soCampos(a, ['id', 'data', 'perfil', 'variavel', 'hipotese', 'resultado', 'status', 'aplicar_em'], ci);
    if (f.tem(a, 'id', ci) && f.texto(a.id, ci.concat('id'), true) && !/^A\d{3,}$/.test(a.id)) {
      f.erro(ci.concat('id'), 'id deveria ser A seguido de 3 números, ex.: A002');
    }
    if (f.tem(a, 'data', ci)) f.data(a.data, ci.concat('data'));
    if (f.tem(a, 'perfil', ci)) f.escolha(a.perfil, R.PERFIS, ci.concat('perfil'));
    if (f.tem(a, 'variavel', ci)) f.escolha(a.variavel, R.VARIAVEIS, ci.concat('variavel'));
    if (f.tem(a, 'hipotese', ci)) f.texto(a.hipotese, ci.concat('hipotese'), true);
    if (f.tem(a, 'resultado', ci)) f.texto(a.resultado, ci.concat('resultado'));
    if (f.tem(a, 'status', ci)) f.escolha(a.status, R.STATUS_APRENDIZADO, ci.concat('status'));
    if (f.tem(a, 'aplicar_em', ci) && f.lista(a.aplicar_em, ci.concat('aplicar_em'))) {
      a.aplicar_em.forEach(p => f.escolha(p, R.PERFIS, ci.concat('aplicar_em')));
    }
  });
  f.semRepetir(d, 'id', c);
}

// ------------------------------------------------------------------ qualidade.yml
function validarQualidade(d, f) {
  const c = ['qualidade.yml'];
  if (!f.lista(d, c)) return;
  d.forEach((q, i) => {
    const ci = c.concat(nomeItem(i, q, 'video'));
    if (!f.objeto(q, ci)) return;
    f.soCampos(q, ['data', 'perfil', 'video', 'notas', 'erro_factual', 'observacao'], ci);
    if (f.tem(q, 'data', ci)) f.data(q.data, ci.concat('data'));
    if (f.tem(q, 'perfil', ci)) f.escolha(q.perfil, R.PERFIS, ci.concat('perfil'));
    if (f.tem(q, 'video', ci)) f.texto(String(q.video), ci.concat('video'), true);
    const cn = ci.concat('notas');
    if (f.tem(q, 'notas', ci) && f.objeto(q.notas, cn)) {
      f.soCampos(q.notas, R.CRITERIOS, cn);
      for (const k of R.CRITERIOS) if (f.tem(q.notas, k, cn)) f.inteiro(q.notas[k], cn.concat(k), 1, 5);
    }
    if (f.tem(q, 'erro_factual', ci)) f.booleano(q.erro_factual, ci.concat('erro_factual'));
    if (f.tem(q, 'observacao', ci)) f.texto(q.observacao, ci.concat('observacao'));
  });
}

// ------------------------------------------------------------------ proteção: nada secreto na página
// A página é pública. Procura em TODOS os textos algo com cara de e-mail ou de token/chave.
function procurarSegredos(valor, caminho, f) {
  if (typeof valor === 'string') {
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(valor)) {
      f.erro(caminho, 'parece um e-mail. A página é pública: e-mail de login não entra aqui');
    }
    if (/(ghp_|github_pat_|gho_|sk-[A-Za-z0-9]{10,}|EAA[A-Za-z0-9]{20,})|[A-Za-z0-9_\-]{32,}/.test(valor)) {
      f.erro(caminho, 'parece um token ou chave. A página é pública: segredos ficam só no GitHub Secrets');
    }
  } else if (Array.isArray(valor)) {
    valor.forEach((v, i) => procurarSegredos(v, caminho.concat('item ' + (i + 1)), f));
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) procurarSegredos(v, caminho.concat(k), f);
  }
}

// ------------------------------------------------------------------ tudo junto
const VALIDADORES = {
  'config.yml': validarConfig,
  'tarefas.yml': validarTarefas,
  'contas.yml': validarContas,
  'vencimentos.yml': validarVencimentos,
  'calendario.yml': validarCalendario,
  'contas-alvo.yml': validarContasAlvo,
  'aprendizados.yml': validarAprendizados,
  'qualidade.yml': validarQualidade,
};

// config.yml, tarefas.yml e contas.yml são o coração da página: esses não podem ficar vazios.
const PODEM_FICAR_VAZIOS = ['vencimentos.yml', 'calendario.yml', 'contas-alvo.yml', 'aprendizados.yml', 'qualidade.yml'];

// Confere todos os arquivos de uma pasta de dados. Devolve a lista de erros ([] = tudo certo).
function validarTudo(pasta = PASTA_PADRAO) {
  const f = criarFiscal();

  for (const nome of R.ARQUIVOS) {
    const lido = lerYaml(path.join(pasta, nome), nome, f);
    if (!lido.ok) continue; // arquivo faltando ou quebrado: já avisado
    // Listas que podem começar vazias (só comentários): tudo certo, nada a conferir.
    if (lido.dados === null && PODEM_FICAR_VAZIOS.includes(nome)) continue;
    VALIDADORES[nome](lido.dados, f);
    procurarSegredos(lido.dados, [nome], f);
  }

  // Fichas: uma por perfil, com o nome do arquivo igual ao id
  const pastaPerfis = path.join(pasta, 'perfis');
  const existentes = fs.existsSync(pastaPerfis) ? fs.readdirSync(pastaPerfis).filter(n => n.endsWith('.yml')) : [];
  for (const n of existentes) {
    const id = n.replace(/\.yml$/, '');
    if (!R.PERFIS.includes(id)) f.erro(['perfis/' + n], 'perfil desconhecido (os arquivos aceitos são: ' + R.PERFIS.map(p => p + '.yml').join(', ') + ')');
  }
  for (const id of R.PERFIS) {
    const nome = 'perfis/' + id + '.yml';
    const lido = lerYaml(path.join(pastaPerfis, id + '.yml'), nome, f);
    if (!lido.ok) continue;
    validarPerfil(lido.dados, id, f);
    procurarSegredos(lido.dados, [nome], f);
  }

  return f.erros;
}

// Rodando direto (npm run validar): mostra o resultado em português
if (require.main === module) {
  const erros = validarTudo();
  if (erros.length === 0) {
    console.log('✅ Todos os arquivos de dados/ estão certos.');
  } else {
    console.log('❌ ' + erros.length + ' problema(s) em dados/:\n');
    for (const e of erros) console.log('  • ' + e);
    process.exitCode = 1;
  }
}

module.exports = { validarTudo, PASTA_PADRAO };
