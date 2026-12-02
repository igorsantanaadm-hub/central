// 📏 Listas de valores permitidos nos arquivos de dados/.
// Se um dia entrar um perfil, rede ou status novo, é AQUI que se acrescenta
// (e em docs/formatos.md, para a documentação ficar igual).

// Os 6 perfis (o id é o nome do arquivo em dados/perfis/). Fafito entrou em 02/12/2026.
const PERFIS = ['sabia-nao', 'giro-60', 'varzeiro', 'e-voce', 'jararaca', 'fafito'];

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
// edge = voz da Microsoft (edge-tts), usada pelo Fafito
const MOTORES_VOZ = ['kokoro', 'gemini', 'edge', ''];

// Arquivos de dados/ (fora a pasta perfis/). Também são os valores válidos de "registrar_em".
const ARQUIVOS = [
  'config.yml', 'tarefas.yml', 'contas.yml', 'vencimentos.yml', 'calendario.yml',
  'contas-alvo.yml', 'aprendizados.yml', 'qualidade.yml',
];

// ------------------------------------------------------------------ usados pela página
// Nome das redes como aparece na página
const REDE_NOME = {
  youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook',
  kwai: 'Kwai', x: 'X', threads: 'Threads', pinterest: 'Pinterest',
};

// Nome de cada status por extenso (legenda e fichas)
const STATUS_NOME = {
  falta_criar: 'falta criar', criada: 'criada', configurada: 'configurada', verificada: 'verificada',
  monetizada: 'monetizada', so_reservar: 'só reservar', pausada: 'pausada',
};

// Versão bem curta, para a grade perfil × rede (5 colunas num celular)
const STATUS_CURTO = {
  falta_criar: 'falta', criada: 'criada', configurada: 'config.', verificada: 'verif.',
  monetizada: 'R$', so_reservar: 'reserva', pausada: 'pausa',
};

// Conta "ativa" = já existe e está em uso. Só nessas a tarefa com so_com_rede aparece
// (não adianta pedir post no X de um perfil que ainda não tem a conta).
const STATUS_ATIVOS = ['criada', 'configurada', 'verificada', 'monetizada'];

// Minutos estimados das tarefas automáticas (as que vêm de outros arquivos, sem "minutos")
const MINUTOS_AUTOMATICAS = {
  criar_conta: 10,   // criar uma conta numa rede
  pendencia: 5,      // um item de "pendencias" do contas.yml
  vencimento: 5,     // renovar algo que vence
  calendario: 5,     // pensar no post de uma data especial
};
// No máximo quantas contas "falta criar" entram na lista de um dia
const CONTAS_POR_DIA = 3;

module.exports = {
  PERFIS, REDES, STATUS_CONTA, DIAS, RODIZIO_EXTRA, FREQUENCIAS, PERFIS_TAREFA_EXTRA,
  VARIAVEIS, STATUS_APRENDIZADO, CRITERIOS, MOTORES_VOZ, ARQUIVOS,
  REDE_NOME, STATUS_NOME, STATUS_CURTO, STATUS_ATIVOS, MINUTOS_AUTOMATICAS, CONTAS_POR_DIA,
};
