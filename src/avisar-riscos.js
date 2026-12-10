// 🚨 Alerta da tarde (vigia de riscos, 10/12/2026): se às 18h17 algum perfil está em 🔴 (vai ficar sem vídeo,
// cota esgotada, produções falhando), manda no Telegram na hora, sem esperar a mensagem da manhã seguinte.
// Uso (painel.yml, depois de "node src/robos.js"):  node src/avisar-riscos.js
// Lê cache/robos.json e dados/. Sem 🔴 = não manda nada.

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { calcularRiscos } = require('./riscos');
const { lerCache } = require('./robos');
const { enviar } = require('./avisar');

// Texto do alerta, ou '' se não há nada vermelho. nomes = { perfil: nome }
function textoAlerta(riscos, nomes, pagina) {
  const vermelhos = riscos.filter(r => r.nivel === 'vermelho');
  if (!vermelhos.length) return '';
  return ['🚨 Central: risco de ficar sem vídeo', '',
    ...vermelhos.map(r => '🔴 ' + (nomes[r.perfil] || r.perfil) + ': ' + r.texto),
    '', 'Detalhes na aba Robôs: ' + pagina + '#robos'].join('\n');
}

if (require.main === module) {
  (async () => {
    const robos = lerCache();
    if (!robos) { console.log('Sem cache/robos.json: nada para conferir.'); return; }
    const pasta = path.join(__dirname, '..', 'dados');
    const config = yaml.load(fs.readFileSync(path.join(pasta, 'config.yml'), 'utf8'), { schema: yaml.CORE_SCHEMA });
    const nomes = {};
    for (const { perfil } of config.robos || []) {
      try { nomes[perfil] = yaml.load(fs.readFileSync(path.join(pasta, 'perfis', perfil + '.yml'), 'utf8')).nome; } catch { /* fica o id */ }
    }
    const { riscos } = calcularRiscos({ config }, robos, robos.lido_em);
    const texto = textoAlerta(riscos, nomes, 'https://central-p7k3x9.pages.dev/');
    if (!texto) { console.log('✅ Nenhum perfil em 🔴.'); return; }
    console.log(texto);
    await enviar(texto);
  })().catch(e => { console.log('⚠️ ' + e.message); process.exitCode = 1; });
}

module.exports = { textoAlerta };
