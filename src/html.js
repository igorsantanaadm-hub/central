// Ajudante comum: troca os caracteres especiais do HTML, para um "<" ou "&" escrito
// num YAML (ou vindo de um robô) aparecer como texto e não quebrar a página.
function esc(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
module.exports = { esc };
