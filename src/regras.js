// 📏 Listas de valores permitidos nos arquivos de dados/.
// Se um dia entrar um perfil, rede ou status novo, é AQUI que se acrescenta
// (e em docs/formatos.md, para a documentação ficar igual).

// Os 5 perfis (o id é o nome do arquivo em dados/perfis/)
const PERFIS = ['sabia-nao', 'giro-60', 'varzeiro', 'e-voce', 'jararaca'];

// As 8 redes do mapa de contas
const REDES = ['youtube', 'instagram', 'tiktok', 'facebook', 'kwai', 'x', 'threads', 'pinterest'];

// Situação de cada conta (contas.yml)
const STATUS_CONTA = ['falta_criar', 'criada', 'configurada', 'verificada', 'monetizada', 'so_reservar', 'pausada'];

// Dias da semana, na ordem do rodízio
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

// No rodízio, além dos perfis, o dia pode ser "geral" (métricas e qualidade) ou "folga"
const RODIZIO_EXTRA = ['geral', 'folga'];

// tarefas.yml
const FREQUENCIAS = ['diaria', 'perfil_do_dia', 'semanal', 'mensal'];
// Em "perfis" de uma tarefa vale um perfil, "todos" ou "geral" (tarefa única, não por perfil)
const PERFIS_TAREFA_EXTRA = ['todos', 'geral'];

// aprendizados.yml
const VARIAVEIS = ['gancho', 'duracao', 'horario', 'tema', 'visual', 'voz', 'outro'];
const STATUS_APRENDIZADO = ['em_teste', 'confirmado', 'descartado'];

// qualidade.yml: as 6 notas, de 1 a 5
const CRITERIOS = ['gancho', 'legenda', 'audio', 'imagem', 'fonte', 'variacao'];

// Fichas de perfil: motores de voz conhecidos ("" = ainda não definido)
const MOTORES_VOZ = ['kokoro', 'gemini', ''];

// Arquivos de dados/ (fora a pasta perfis/). Também são os valores válidos de "registrar_em".
const ARQUIVOS = [
  'config.yml', 'tarefas.yml', 'contas.yml', 'vencimentos.yml', 'calendario.yml',
  'contas-alvo.yml', 'aprendizados.yml', 'qualidade.yml',
];

module.exports = {
  PERFIS, REDES, STATUS_CONTA, DIAS, RODIZIO_EXTRA, FREQUENCIAS, PERFIS_TAREFA_EXTRA,
  VARIAVEIS, STATUS_APRENDIZADO, CRITERIOS, MOTORES_VOZ, ARQUIVOS,
};
