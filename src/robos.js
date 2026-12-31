// 🤖 Leitura completa dos robôs no GitHub Actions (abas Agendados e Robôs) + prévias de vídeo/arte.
// A leitura em si (API do GitHub e tradução) fica em src/leitura.js, que também roda na Cloudflare.
// SÓ LEITURA: usa a API do GitHub com o token GH_LEITURA (permissão Contents: read). Nunca escreve nos robôs.
//
// Uso (no workflow): node src/robos.js   → grava cache/robos.json (a página lê esse arquivo)
// Sem o token, ou se algum robô não puder ser lido, grava o que deu e termina com erro (o workflow avisa no Telegram).
//
// O formato de cada post está explicado no começo de src/leitura.js.

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const D = require('./datas');
const L = require('./leitura');
const { DIAS_ATRAS } = L;
const { lerAbertas } = require('./escritorio');
const { contarOfertas } = require('./numeros');

const PASTA_CACHE = path.join(__dirname, '..', 'cache');
const ARQUIVO_CACHE = path.join(PASTA_CACHE, 'robos.json');
const PASTA_PREVIAS = path.join(PASTA_CACHE, 'previas'); // vídeos e artes dos posts que ainda vão sair
const ARQUIVO_METRICAS = path.join(PASTA_CACHE, 'metricas.json'); // números que cada robô coleta (aba Métricas)
const { lerMetricas } = require('./metricas');

// ------------------------------------------------------------------ prévias (só no GitHub Actions: grava arquivos)
// Mesmo que lerArquivo, mas devolve os bytes (imagem). null = não existe.
async function lerBinario(repo, caminho, token) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + caminho, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'central-painel', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) return null;
  return Buffer.from(await r.arrayBuffer());
}

// Cada robô tem o seu bot, e o file_id de um vídeo só vale no bot que o mandou.
// Por isso a prévia usa o token do bot do robô (segredo próprio, opcional: sem ele, fica sem prévia de vídeo).
const TOKEN_DO_BOT = { 'sabia-nao': 'TELEGRAM_TOKEN_SABIA', 'giro-60': 'TELEGRAM_TOKEN_GIRO', varzeiro: 'TELEGRAM_TOKEN_VARZEIRO', 'e-voce': 'TELEGRAM_TOKEN_EVOCE' };

// Baixa um vídeo do Telegram pelo file_id. O endereço tem o token: nunca vai para log nem para a página.
async function baixarDoTelegram(fileId, perfil) {
  const token = process.env[TOKEN_DO_BOT[perfil]];
  if (!token) return null;
  const r = await fetch('https://api.telegram.org/bot' + token + '/getFile?file_id=' + encodeURIComponent(fileId), { signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok || !j.result || !j.result.file_path) return null;
  const v = await fetch('https://api.telegram.org/file/bot' + token + '/' + j.result.file_path, { signal: AbortSignal.timeout(60000) });
  if (!v.ok) return null;
  return Buffer.from(await v.arrayBuffer());
}

// O Cloudflare Pages recusa arquivos acima de 25 MiB, e um só arquivo grande derruba a publicação inteira
// (aconteceu em 04/12/2026 com um vídeo de 27,4 MiB do Jararaca). Prévia maior que isto fica de fora.
const PREVIA_MAX_BYTES = 24 * 1024 * 1024;

// Só os posts que ainda vão sair (na fila ou agendados, de ontem em diante) ganham prévia: os que já saíram têm o link do post.
// Grava em cache/previas/ e põe no post o endereço relativo (ex.: "previas/S261202-2.mp4").
// Se não der para baixar, o post fica sem prévia (nunca derruba a leitura).
async function buscarPrevias(perfil, repo, posts, token, hoje = D.hojeSP(), pasta = PASTA_PREVIAS) {
  const desde = D.somarDias(hoje, -1);
  for (const p of posts) {
    const f = p.fonte_previa;
    delete p.fonte_previa;
    if (!f || !['fila', 'agendado'].includes(p.estado) || D.diaDoInstante(p.quando) < desde) continue;
    try {
      if (f.tipo === 'url') { p.previa = f.url; continue; }
      let bytes = null, ext = '';
      if (f.tipo === 'github') {
        // a arte em .jpg (quando existe) é bem mais leve que a .png
        const jpg = f.caminho.replace(/\.png$/i, '.jpg');
        if (jpg !== f.caminho) { bytes = await lerBinario(repo, jpg, token); ext = '.jpg'; }
        if (!bytes) { bytes = await lerBinario(repo, f.caminho, token); ext = path.extname(f.caminho).toLowerCase(); }
      } else if (f.tipo === 'telegram' && f.mb <= 19) { // o Telegram só entrega arquivos de até 20 MB para bot
        bytes = await baixarDoTelegram(f.file_id, perfil); ext = '.mp4';
      }
      if (!bytes) continue;
      if (bytes.length > PREVIA_MAX_BYTES) {
        console.log('⚠️ ' + perfil + ' ' + p.id + ': sem prévia (arquivo de ' + (bytes.length / 1048576).toFixed(1) + ' MiB passa do limite do Cloudflare)');
        continue;
      }
      const nome = (perfil + '-' + p.id).replace(/[^\w.-]/g, '_') + ext;
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, nome), bytes);
      p.previa = 'previas/' + nome;
    } catch (e) {
      console.log('⚠️ ' + perfil + ' ' + p.id + ': sem prévia (' + e.message + ')');
    }
  }
}

// Ofertas diferentes que o Fafito postou na semana (telão do escritório). null = não deu para ler.
async function lerOfertas(repo, token, hoje) {
  try {
    const canais = JSON.parse((await L.lerArquivo(repo, 'channels', token)) || '[]').filter(x => x.type === 'dir').map(x => x.name);
    const logs = await Promise.all(canais.map(async c => JSON.parse((await L.lerArquivo(repo, 'channels/' + c + '/posts_log.json', token)) || '[]')));
    return logs.length ? contarOfertas(logs, hoje) : null;
  } catch (e) { console.log('⚠️ fafito (ofertas da semana): ' + e.message); return null; }
}

// Lê todos os robôs do config.yml. Devolve { lido_em, robos: { perfil: { ok, erro, posts } } }
async function lerTodos(config, token, hoje = D.hojeSP(), { previas = true } = {}) {
  const resultado = { lido_em: new Date().toISOString(), robos: {} };
  await Promise.all((config.robos || []).map(async ({ perfil, repo }) => {
    // Saúde: lida à parte (se os posts falharem, a saúde aparece do mesmo jeito, e vice-versa)
    const saude = await L.lerSaude(repo, token, resultado.lido_em, config.parado_apos_horas);
    // cotas que o robô anota (vigia de riscos, 10/12/2026); nunca dá erro
    const cotas = await L.lerCotas(repo, token);
    const ultimo_erro = await L.lerUltimoErro(repo, token);   // placar "dias sem erro" do escritório; nunca dá erro
    try {
      // guarda só o que interessa ao calendário (últimos dias e futuro)
      const desde = D.somarDias(hoje, -DIAS_ATRAS);
      const posts = (await L.lerRobo(perfil, repo, token, hoje)).posts.filter(p => p.quando && D.diaDoInstante(p.quando) >= desde);
      if (previas) await buscarPrevias(perfil, repo, posts, token, hoje);
      else posts.forEach(p => delete p.fonte_previa);
      // Escritório (31/12/2026): pautas ainda abertas, resumidas. Se falhar, o escritório só perde as mais velhas.
      const abertas = await lerAbertas(perfil, repo, token, hoje).catch(e => { console.log('⚠️ ' + perfil + ' (pautas abertas): ' + e.message); return null; });
      resultado.robos[perfil] = { ok: true, erro: '', posts, saude, cotas, abertas, ultimo_erro };
      if (perfil === 'fafito') resultado.robos[perfil].ofertas = await lerOfertas(repo, token, hoje);
    } catch (e) {
      resultado.robos[perfil] = { ok: false, erro: e.message, posts: [], saude, cotas, ultimo_erro };
    }
  }));
  return resultado;
}

// Lê cache/robos.json (gravado por este arquivo). null = não existe (página sai sem agendados).
function lerCache(arquivo = ARQUIVO_CACHE) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return null; }
}
// Lê cache/metricas.json. null = não existe (a aba Métricas mostra um aviso).
const lerCacheMetricas = (arquivo = ARQUIVO_METRICAS) => lerCache(arquivo);

if (require.main === module) {
  (async () => {
    const token = process.env.GH_LEITURA;
    fs.mkdirSync(PASTA_CACHE, { recursive: true });
    fs.rmSync(PASTA_PREVIAS, { recursive: true, force: true }); // prévias velhas saem
    if (!token) {
      console.log('❌ Falta o segredo GH_LEITURA (token do GitHub só de leitura). A página sai sem os agendados.');
      process.exit(1);
    }
    // --so-metricas: só os números (análise da semana, analise.yml). Não lê pautas nem baixa vídeos.
    if (process.argv.includes('--so-metricas')) {
      const m = await lerMetricas(token);
      fs.writeFileSync(ARQUIVO_METRICAS, JSON.stringify(m));
      for (const [perfil, x] of Object.entries(m.perfis)) if (x.coleta) console.log((x.ok ? '📊 ' : '⚠️ ') + perfil + ': ' + (x.ok ? x.posts.length + ' posts' : x.erro));
      return;
    }
    const config = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'dados', 'config.yml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    // --sem-previas: só para a mensagem da manhã (não precisa baixar vídeos)
    const r = await lerTodos(config, token, D.hojeSP(), { previas: !process.argv.includes('--sem-previas') });
    fs.writeFileSync(ARQUIVO_CACHE, JSON.stringify(r));
    // Métricas que cada robô coleta (aba Métricas). Não entra na mensagem da manhã (--sem-previas).
    // Problema aqui só deixa a aba sem números: nunca derruba a leitura dos robôs.
    if (!process.argv.includes('--sem-previas')) {
      const m = await lerMetricas(token);
      fs.writeFileSync(ARQUIVO_METRICAS, JSON.stringify(m));
      for (const [perfil, x] of Object.entries(m.perfis)) {
        if (!x.coleta) continue;
        console.log((x.ok ? '📊 ' : '⚠️ ') + perfil + ' (métricas): ' + (x.ok ? x.posts.length + ' posts' : x.erro));
      }
    }
    let falhou = false;
    for (const [perfil, x] of Object.entries(r.robos)) {
      if (x.ok) console.log('✅ ' + perfil + ': ' + x.posts.length + ' posts');
      else { falhou = true; console.log('❌ ' + perfil + ': ' + x.erro); }
      if (x.saude.ok) console.log('   saúde: ' + x.saude.estado + ' (' + x.saude.workflows.length + ' workflows)');
      else { falhou = true; console.log('❌ ' + perfil + ' (saúde): ' + x.saude.erro); }
    }
    if (falhou) process.exit(1);
  })().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
}

// (as funções de leitura vêm de leitura.js; repassadas aqui para quem já usava robos.js)
module.exports = {
  interpretarSaude: L.interpretarSaude, interpretarMotor: L.interpretarMotor, interpretarJararaca: L.interpretarJararaca,
  interpretarFafito: L.interpretarFafito, semEntidades: L.semEntidades,
  baixarDoTelegram, buscarPrevias, PASTA_PREVIAS, PREVIA_MAX_BYTES, lerTodos, lerCache, ARQUIVO_CACHE, lerCacheMetricas, ARQUIVO_METRICAS,
};
