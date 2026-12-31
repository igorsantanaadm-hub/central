// 🖼️ Capa do vídeo mais visto de cada canal, para o quadro da sala dele no escritório.
// Os robôs não guardam o endereço do vídeo no YouTube. Por isso a capa é um quadro do próprio vídeo aprovado:
//   Sabia, Giro, VARzeiro, E Você? → o vídeo que está no bot do canal (file_id da pauta; os mesmos segredos das prévias);
//   Jararaca → o vídeo público do jararaca-midia.
// Uso (no workflow, depois de src/robos.js): node src/capas.js → cache/capas/<id>.jpg
// Capa que já está no ar é reaproveitada: só baixa vídeo quando o campeão de views de um canal muda.
// Nada aqui derruba o Painel: sem capa, o quadro mostra o logo do canal.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const yaml = require('js-yaml');
const L = require('./leitura');
const { maisVistos } = require('./numeros');
const { baixarDoTelegram, lerCacheMetricas } = require('./robos');

const PASTA_CAPAS = path.join(__dirname, '..', 'cache', 'capas');
const NO_AR = 'https://central-p7k3x9.pages.dev/capas/';
const ehJpg = (b) => !!b && b.length > 1000 && b[0] === 0xff && b[1] === 0xd8; // o Pages devolve a página inicial quando o arquivo não existe

async function baixar(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}

// De onde vem o vídeo de uma pauta: { url } (só do repositório de mídia), { file_id } ou null
function fonteDoVideo(pauta) {
  const p = pauta || {}, urls = [(p.arte || {}).video_url, ...((p.publicacao || {}).imagens || [])];
  const url = urls.find(u => /^https:\/\/raw\.githubusercontent\.com\/igorsantanaadm-hub\/[\w./-]+\.mp4$/.test(String(u || '')));
  if (url) return { url };
  const v = p.video || {};
  return v.file_id && (v.tamanho_mb || 0) <= 19 ? { file_id: v.file_id } : null; // o Telegram só entrega até 20 MB
}

// Um quadro do 1º segundo, pequeno e em pé
function tirarQuadro(video, destino) {
  const tmp = destino + '.mp4';
  try {
    fs.writeFileSync(tmp, video);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '1', '-i', tmp, '-frames:v', '1', '-vf', 'scale=216:-2', '-q:v', '4', destino], { timeout: 60000 });
  } finally { fs.rmSync(tmp, { force: true }); }
}

async function buscarCapa(perfil, repo, id, token) {
  const destino = path.join(PASTA_CAPAS, id + '.jpg');
  const pronta = await baixar(NO_AR + id + '.jpg').catch(() => null);
  if (ehJpg(pronta)) { fs.writeFileSync(destino, pronta); return 'já estava no ar'; }
  const texto = await L.lerArquivo(repo, 'pautas/' + id + '.json', token);
  const f = fonteDoVideo(texto ? JSON.parse(texto) : null);
  if (!f) return 'sem vídeo na pauta';
  const video = f.url ? await baixar(f.url) : await baixarDoTelegram(f.file_id, perfil);
  if (!video) return 'o vídeo não pôde ser baixado';
  tirarQuadro(video, destino);
  return 'capa nova';
}

if (require.main === module) {
  (async () => {
    fs.rmSync(PASTA_CAPAS, { recursive: true, force: true });
    fs.mkdirSync(PASTA_CAPAS, { recursive: true });
    const config = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'dados', 'config.yml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    const tops = maisVistos(lerCacheMetricas());
    await Promise.all((config.robos || []).filter(r => tops[r.perfil]).map(async ({ perfil, repo }) => {
      // mensagem de erro do ffmpeg ou da rede não vai inteira para o registro (o endereço do Telegram tem o token)
      const r = await buscarCapa(perfil, repo, tops[perfil].id, process.env.GH_LEITURA).catch(e => 'sem capa (' + (e.name || 'erro') + ')');
      console.log('🖼️ ' + perfil + ' ' + tops[perfil].id + ': ' + r);
    }));
  })().catch(e => { console.log('⚠️ capas: ' + (e.name || 'erro')); });
}

module.exports = { PASTA_CAPAS, fonteDoVideo, ehJpg };
