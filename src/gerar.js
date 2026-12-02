// 🏗️ Gera a página da Central: lê dados/, confere tudo e grava site/index.html.
//
// Uso:
//   npm run gerar                         → página de hoje (horário de Brasília)
//   npm run gerar -- --data 2026-12-05    → página como se hoje fosse 05/12 (para testar)
//
// Se algum arquivo de dados/ estiver errado, NÃO gera a página e mostra onde está o erro
// (é melhor ficar com a página de ontem do que publicar uma página quebrada).

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const R = require('./regras');
const D = require('./datas');
const { validarTudo, PASTA_PADRAO } = require('./validar');
const { montarPagina } = require('./pagina');
const { lerCache, PASTA_PREVIAS } = require('./robos');
const crypto = require('node:crypto');

const PASTA_SITE = path.join(__dirname, '..', 'site');

// Lê um YAML do jeito do validador (datas ficam como texto "2026-12-25")
function ler(arquivo) {
  const d = yaml.load(fs.readFileSync(arquivo, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return d === undefined ? null : d;
}

// Lê todos os arquivos de dados/ num objeto só. Só chamar DEPOIS de validarTudo() passar.
function carregarDados(pasta = PASTA_PADRAO) {
  const p = (nome) => ler(path.join(pasta, nome));
  const perfis = {};
  for (const id of R.PERFIS) perfis[id] = ler(path.join(pasta, 'perfis', id + '.yml'));
  return {
    config: p('config.yml'),
    tarefas: p('tarefas.yml') || [],
    contas: p('contas.yml') || {},
    vencimentos: p('vencimentos.yml') || [],
    calendario: p('calendario.yml') || [],
    contasAlvo: p('contas-alvo.yml') || {},
    aprendizados: p('aprendizados.yml') || [],
    qualidade: p('qualidade.yml') || [],
    perfis,
    logos: lerLogos(pasta),
  };
}

// Logotipos em dados/logos/<id do perfil>.png (ou .jpg/.webp). Devolve { perfil: 'logos/arquivo' }.
// Perfil sem logo aparece com as iniciais na cor da ficha.
function lerLogos(pasta = PASTA_PADRAO) {
  const logos = {};
  let arquivos = [];
  try { arquivos = fs.readdirSync(path.join(pasta, 'logos')); } catch { return logos; }
  for (const a of arquivos) {
    const m = /^([a-z0-9-]+)\.(png|jpe?g|webp)$/i.exec(a);
    if (m && R.PERFIS.includes(m[1])) logos[m[1]] = 'logos/' + a;
  }
  return logos;
}

// Copia todos os arquivos de uma pasta para outra (logos e prévias). Devolve os bytes copiados (para a versão).
function copiarPasta(origem, destino) {
  const copiados = [];
  let arquivos = [];
  try { arquivos = fs.readdirSync(origem).sort(); } catch { return copiados; }
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(destino, { recursive: true });
  for (const a of arquivos) {
    const bytes = fs.readFileSync(path.join(origem, a));
    fs.writeFileSync(path.join(destino, a), bytes);
    copiados.push(a, bytes);
  }
  return copiados;
}

// Confere, lê e monta. Devolve { ok, erros, html }.
// robos: undefined = lê cache/robos.json (se existir); null = sem agendados.
function gerar({ pasta = PASTA_PADRAO, data = D.hojeSP(), agoraTexto = D.agoraTextoSP(), robos } = {}) {
  const erros = validarTudo(pasta);
  if (erros.length) return { ok: false, erros, html: '' };
  const html = montarPagina(carregarDados(pasta), data, agoraTexto, robos === undefined ? lerCache() : robos);
  return { ok: true, erros: [], html, versao: versaoDaPagina(html) };
}

// "Impressão digital" do conteúdo, sem o rodapé (que muda a cada execução).
// O workflow compara com a página no ar: igual = não publica de novo (economiza minutos do Actions).
// extras = nomes e bytes dos arquivos que vão junto (logos, prévias): trocou um logo = publica de novo.
function versaoDaPagina(html, extras = []) {
  const h = crypto.createHash('sha256').update(html.replace(/<footer>[\s\S]*?<\/footer>/, ''));
  for (const x of extras) h.update(x);
  return h.digest('hex').slice(0, 16);
}

// Rodando direto (npm run gerar)
if (require.main === module) {
  const i = process.argv.indexOf('--data');
  const data = i > -1 ? process.argv[i + 1] : D.hojeSP();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) {
    console.log('❌ Use a data no formato ano-mês-dia, ex.: npm run gerar -- --data 2026-12-05');
    process.exit(1);
  }
  const r = gerar({ data });
  if (!r.ok) {
    console.log('❌ Página NÃO gerada: ' + r.erros.length + ' problema(s) em dados/:\n');
    for (const e of r.erros) console.log('  • ' + e);
    process.exit(1);
  }
  fs.mkdirSync(PASTA_SITE, { recursive: true });
  const destino = path.join(PASTA_SITE, 'index.html');
  fs.writeFileSync(destino, r.html);
  const extras = copiarPasta(path.join(PASTA_PADRAO, 'logos'), path.join(PASTA_SITE, 'logos'))
    .concat(copiarPasta(PASTA_PREVIAS, path.join(PASTA_SITE, 'previas')));
  fs.writeFileSync(path.join(PASTA_SITE, 'versao.txt'), versaoDaPagina(r.html, extras) + '\n');
  console.log('✅ Página gerada para ' + D.nomeDia(data) + ', ' + D.dataBR(data, true) + ': site/index.html (' + Math.round(r.html.length / 1024) + ' KB)');
}

module.exports = { gerar, carregarDados, versaoDaPagina };
