// 📆 Ajudantes de data, sempre no fuso de Brasília (America/Sao_Paulo).
// As datas andam pelo código como texto "ano-mês-dia" (ex.: "2026-12-02"),
// do mesmo jeito que estão nos YAML. Assim não tem confusão de fuso.

const FUSO = 'America/Sao_Paulo';

// Dias da semana na ordem do JavaScript (0 = domingo), com os nomes do rodízio
const DIA_ID = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const DIA_NOME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

// Pedaços da data/hora de um instante, no horário de Brasília
function partesSP(instante = new Date()) {
  const p = {};
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const { type, value } of fmt.formatToParts(instante)) p[type] = value;
  return p;
}

// "Hoje" em Brasília, como "2026-12-02"
function hojeSP(instante = new Date()) {
  const p = partesSP(instante);
  return p.year + '-' + p.month + '-' + p.day;
}

// "02/12/2026 às 14h05" (para o rodapé "atualizado em …")
function agoraTextoSP(instante = new Date()) {
  const p = partesSP(instante);
  return p.day + '/' + p.month + '/' + p.year + ' às ' + p.hour + 'h' + p.minute;
}

// "2026-12-02" → Date em UTC (meio da conta; nunca mostrado)
function paraUTC(data) {
  const [a, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}
function deUTC(dt) {
  return dt.toISOString().slice(0, 10);
}

// Dia da semana do rodízio: "seg", "ter"…
function diaSemana(data) { return DIA_ID[paraUTC(data).getUTCDay()]; }
// Nome por extenso: "quarta"
function nomeDia(data) { return DIA_NOME[paraUTC(data).getUTCDay()]; }

// Soma (ou subtrai) dias: somarDias("2026-12-31", 1) = "2027-01-01"
function somarDias(data, n) {
  const dt = paraUTC(data);
  dt.setUTCDate(dt.getUTCDate() + n);
  return deUTC(dt);
}

// Quantos dias de "de" até "ate" (negativo se "ate" já passou)
function diasEntre(de, ate) {
  return Math.round((paraUTC(ate) - paraUTC(de)) / 86400000);
}

// Último dia do mês da data (28, 29, 30 ou 31)
function ultimoDiaDoMes(data) {
  const dt = paraUTC(data);
  return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
}

// "2026-12-25" → "25/12"  (com ano: "25/12/2026")
function dataBR(data, comAno = false) {
  const [a, m, d] = data.split('-');
  return d + '/' + m + (comAno ? '/' + a : '');
}

// Segunda-feira da semana da data (para agrupar a qualidade por semana)
function segundaDaSemana(data) {
  const dow = paraUTC(data).getUTCDay(); // 0 = domingo
  return somarDias(data, dow === 0 ? -6 : 1 - dow);
}

// Dia (em Brasília) de um instante escrito em texto ISO, ex.: "2026-12-02T22:00:00Z" → "2026-12-02"
function diaDoInstante(iso) { return hojeSP(new Date(iso)); }
// Hora (em Brasília) de um instante ISO: "19:00"
function horaDoInstante(iso) {
  const p = partesSP(new Date(iso));
  return p.hour + ':' + p.minute;
}

module.exports = {
  diaDoInstante, horaDoInstante,
  FUSO, hojeSP, agoraTextoSP, diaSemana, nomeDia, somarDias, diasEntre,
  ultimoDiaDoMes, dataBR, segundaDaSemana,
};
