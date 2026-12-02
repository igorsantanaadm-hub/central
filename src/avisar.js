// 🚨 Manda um aviso no Telegram quando um passo do workflow falha.
// Uso (dentro do GitHub Actions): node src/avisar.js "nome do passo que falhou"
// Usa os segredos TELEGRAM_TOKEN e TELEGRAM_CHAT_ID (os mesmos dos robôs). Nunca imprime os segredos.

// texto (opcional) troca a mensagem padrão de "página não atualizada"
async function avisar(passo, textoProprio) {
  const token = process.env.TELEGRAM_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  // Link da execução no GitHub, para ver o erro completo
  const link = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? process.env.GITHUB_SERVER_URL + '/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + process.env.GITHUB_RUN_ID
    : '';
  const texto = textoProprio ? '⚠️ Central: ' + textoProprio + '\nPasso: ' + passo + (link ? '\nDetalhes: ' + link : '') : '❌ Central: a página NÃO foi atualizada.\n' +
    'Passo que falhou: ' + passo + '\n' +
    'A página de antes continua no ar.' + (link ? '\nDetalhes: ' + link : '');

  if (!token || !chat) {
    // Sem os segredos não dá para avisar: deixa bem claro no registro do workflow
    console.log('⚠️ TELEGRAM_TOKEN ou TELEGRAM_CHAT_ID não cadastrados: aviso não enviado.\n' + texto);
    process.exitCode = 1;
    return;
  }
  const r = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: texto, disable_web_page_preview: true }),
  });
  if (!r.ok) {
    console.log('⚠️ O Telegram recusou o aviso (código ' + r.status + ').');
    process.exitCode = 1;
  } else {
    console.log('Aviso enviado no Telegram.');
  }
}

if (require.main === module) {
  avisar(process.argv[2] || 'desconhecido', process.argv[3]).catch(e => {
    console.log('⚠️ Não deu para avisar no Telegram: ' + e.message);
    process.exitCode = 1;
  });
}

module.exports = { avisar };
