# Formatos dos arquivos de `dados/`

Todos em YAML, editáveis pelo site do GitHub. O `npm test` valida cada um (regras em `src/validar.js`, listas de valores em `src/regras.js`).
Os arquivos de lista (vencimentos, calendário, contas-alvo, aprendizados, qualidade) podem ficar só com comentários.
Em qualquer arquivo, texto com cara de e-mail ou de token é barrado (a página é pública).

---

## `config.yml`
```yaml
rodizio:            # perfil do dia
  seg: sabia-nao
  ter: giro-60
  qua: varzeiro
  qui: e-voce
  sex: jararaca
  sab: fafito       # também dia das tarefas semanais (métricas e qualidade); "geral" continua valendo
  dom: folga
parado_apos_horas: 26
robos:
  - { perfil: jararaca,  repo: igorsantanaadm-hub/Jararaca, bot: jararacanewsbot }   # bot: opcional, sem @ (botão "gerar vídeo" da aba Assuntos)
  - { perfil: sabia-nao, repo: igorsantanaadm-hub/sabia-nao }
parecidos:          # opcional (10/12/2026): ideias cruzadas da aba Métricas
  giro-60: [e-voce, jararaca, varzeiro]   # post muito acima do normal no Giro → sugere o tema para estes
  fafito: []                              # lista vazia = não sugere nada
```
`parecidos`: cada chave é um id de perfil, cada valor uma lista de outros ids (o próprio perfil não vale). Perfil fora da lista = não sugere.

---

## `tarefas.yml` — tarefas do dia
Catálogo de tarefas recorrentes. A aba **Hoje** monta a lista do dia assim:
1. Tarefas `diaria` (bloco **Rotina rápida**), repetidas para cada perfil quando `perfis: [todos]`.
2. Tarefas `perfil_do_dia` (bloco **Perfil do dia**), só para o perfil do rodízio.
3. Tarefas `semanal` cujo `dia` é hoje, e `mensal` cujo `dia_do_mes` é hoje.
4. **Automáticas** (bloco **Pendências**), geradas de outros arquivos:
   - cada conta `falta_criar` em `contas.yml` → "Criar <rede> — <perfil>" (no máximo 3 por dia, as de rede principal primeiro);
   - cada item de `pendencias` em `contas.yml`;
   - vencimentos em até 7 dias; datas do calendário em até 3 dias.


Detalhes da regra (código em `src/hoje.js`, valores em `src/regras.js`):
- **Rede ativa** (para `so_com_rede`) = status `criada`. Conta `falta_criar` não conta: a tarefa do X só aparece para quem já tem o X.
- Sem minutos (05/12/2026): a lista mostra só quantas tarefas há; nenhum arquivo tem tempo estimado.
- Contas a criar: principais primeiro, depois as do perfil do dia, depois a ordem de sempre (perfis e redes).
- Vencimento entra na lista quando faltam `avisar_dias_antes` dias ou menos (e continua, em vermelho, depois de vencido).
- Mensal com `dia_do_mes` maior que o mês (ex.: 31 em novembro) cai no último dia do mês.
- A lista é montada quando a página é gerada (data de Brasília). Se o navegador já estiver em outro dia, aparece um aviso.

Campos: `id`, `titulo`, `frequencia` (`diaria` | `perfil_do_dia` | `semanal` | `mensal`) e, conforme o caso `perfis` (`[todos]` ou lista), `so_com_rede` (só perfis com essa rede ativa), `quantidade`, `dia` (`seg`…`dom`), `dia_do_mes`, `registrar_em` (arquivo onde o resultado é anotado).

**Catálogo inicial** (em 02/12/2026 o Igor tirou T02 "Responder comentários" e T03 "Fixar comentário": os posts ainda não têm comentários; voltam quando tiverem):
```yaml
# --- Rotina rápida (todo dia, todos os perfis) ---
- { id: T01, titulo: "Conferir se o vídeo saiu em todas as redes", frequencia: diaria, perfis: [todos] }
- { id: T02, titulo: "Responder comentários (prioridade: 1ª hora após o post)", frequencia: diaria, perfis: [todos] }
- { id: T03, titulo: "Fixar comentário com uma pergunta", frequencia: diaria, perfis: [todos] }
- { id: T04, titulo: "Repostar o vídeo nos Stories do Instagram", frequencia: diaria, perfis: [todos] }
- { id: T05, titulo: "Ver avisos de erro dos robôs no Telegram", frequencia: diaria, perfis: [geral] }

# --- Perfil do dia (rodízio) ---
- { id: T10, titulo: "Seguir e interagir com contas-alvo (comentário útil, não só 'top')", frequencia: perfil_do_dia, quantidade: 15 }
- { id: T11, titulo: "X: 2 a 3 posts ou respostas sobre assunto do momento", frequencia: perfil_do_dia, so_com_rede: x }
- { id: T12, titulo: "Ver o que está bombando no nicho e anotar ideias de tema", frequencia: perfil_do_dia }
- { id: T13, titulo: "Revisar pendências e ficha do perfil", frequencia: perfil_do_dia }

# --- Semanal ---
- { id: T20, titulo: "Ler a análise da semana (aba Qualidade) e escolher 1 mudança por perfil", frequencia: semanal, dia: sab }
- { id: T21, titulo: "Métricas da semana por perfil (melhor e pior vídeo)", frequencia: semanal, dia: sab }
- { id: T23, titulo: "Agendar o lote semanal do YouTube", frequencia: semanal, dia: sab }
- { id: T24, titulo: "Olhar o calendário das próximas 2 semanas", frequencia: semanal, dia: dom, registrar_em: calendario.yml }

# --- Mensal ---
- { id: T30, titulo: "Saúde das contas: avisos, restrições, strikes", frequencia: mensal, dia_do_mes: 1 }
- { id: T31, titulo: "Progresso até as metas de monetização", frequencia: mensal, dia_do_mes: 1 }
- { id: T32, titulo: "Decidir se alguma rede deve ser pausada", frequencia: mensal, dia_do_mes: 1, registrar_em: contas.yml }
- { id: T33, titulo: "Revisar bios e links na bio", frequencia: mensal, dia_do_mes: 1 }
```

---

## `contas.yml` — mapa de contas
Uma entrada por perfil × rede. Redes: `youtube`, `instagram`, `tiktok`, `facebook`, `kwai`, `x`, `threads`, `pinterest`.
Status (só dois desde 04/12/2026, pedido do Igor): `falta_criar` · `criada`.
Na página: vermelho = falta criar, azul = criada, **amarelo = criada com algo em `pendencias`** (ex.: mudar para conta profissional).
Os antigos `configurada`, `verificada`, `monetizada`, `so_reservar` e `pausada` saíram: as contas "só reservar" viraram `falta_criar` (não são principais, então entram por último na fila da aba Hoje).

```yaml
sabia-nao:
  youtube:   { status: criada, usuario: "", principal: true, pendencias: [verificar canal] }
  instagram: { status: criada, usuario: "@canal.sabia.nao", principal: true, pendencias: [] }
  kwai:      { status: falta_criar, usuario: "", principal: false, pendencias: [] }
  x:         { status: falta_criar, usuario: "", principal: false, pendencias: [] }
```

Regra de redes (02/12/2026):
- **Todos:** YouTube, Instagram, TikTok, Facebook, Kwai. Nenhum tem Kwai ainda → `falta_criar`.
- **X ativo:** Giro 60, VARzeiro, E Você?, Jararaca e Fafito. No Sabia Não?, `falta_criar` (era `so_reservar` até 04/12/2026).
- **Threads e Pinterest:** `falta_criar` em todos (eram `so_reservar` até 04/12/2026).

Situação conhecida em 02/12/2026: Instagram criado nos 5 (@canal.sabia.nao, @giro.60, @var.zeiro, @canalevoce, @jararacacorp); YouTube criado no Sabia Não? e no Giro 60; TikTok (@canal.sabia.nao) e Facebook do Sabia Não? criados (o robô já publica neles). O resto: `falta_criar` até o Igor confirmar.

A aba mostra uma **grade perfil × rede** colorida por status e o contador de pendências no topo.

---

## `perfis/<id>.yml` — ficha de cada perfil
Formato pensado para servir também de arquivo de variáveis do futuro motor comum de produção (não integrar agora).

```yaml
id: sabia-nao
nome: "Sabia Não?"
nicho: curiosidades
tom: "conversa animada, como quem conta uma novidade surpreendente para um amigo"
voz: { motor: gemini, id: Kore, pitch: 0 }
voz_reserva: { motor: kokoro, id: pf_dora, pitch: 0 }   # opcional
cores: { primaria: "#19B5A9", secundaria: "#FF5A6E", fundo: "#2ED3C6", texto: "#1B1446" }
fontes: { titulo: Fredoka, legenda: Fredoka }
bio_padrao: ""
hashtags_fixas: ["#sabianao"]
duracao_s: { min: 25, max: 45 }
horarios: ["12:00", "19:00"]
regras_conteudo: []
proibido: []
repo_robo: igorsantanaadm-hub/sabia-nao
```
- `voz.motor`: `kokoro`, `gemini`, `edge` (voz da Microsoft, usada pelo Fafito) ou `""`. `pitch` em % (−10 = 10% mais grave). `voz_reserva` é opcional.
- Cores em `"#RRGGBB"`; horários em `"HH:MM"`; `duracao_s` com `min` ≤ `max`, ou `""` nos dois enquanto não definido.
- Campo de texto vazio (`""`) = ainda não definido.

Já conhecidos (02/12/2026): Sabia Não? voz Gemini `Kore` com reserva Kokoro `pf_dora`, 25–45 s (como no robô); Giro 60 Gemini `Charon` com reserva Kokoro `pm_alex` (corrigido em 02/12/2026, lido do robô giro60); VARzeiro `pm_santa`; E Você? `pf_dora` com pitch −10% (duração 45–60 s). Jararaca: a preencher.

---

## `vencimentos.yml`
```yaml
- item: "Token da Meta — Sabia Não?"
  vence: 2027-01-30
  avisar_dias_antes: 7
  como_renovar: ""
```
Cores: vermelho (vencido), amarelo (≤ 7 dias), verde.

---

## `calendario.yml`
```yaml
- data: 2026-12-25
  titulo: "Natal"
  perfis: [todos]
  ideia: ""
```
A página mostra os próximos 30 dias. **Não inventar datas** de jogos ou eventos sem fonte.

---

## `contas-alvo.yml` — quem seguir à mão
```yaml
jararaca:
  - { usuario: "@exemplo", rede: x, por_que: "", seguindo: false }
```
Filtro por rede; "ainda não sigo" primeiro.

---

## `aprendizados.yml` — banco de aprendizados
```yaml
- id: A001
  data: 2026-12-02
  perfil: sabia-nao
  variavel: gancho        # gancho | duracao | horario | tema | visual | voz | outro
  hipotese: ""
  resultado: ""
  status: em_teste        # em_teste | confirmado | descartado
  aplicar_em: []
```
Destaca os `confirmado`. Em cada perfil, mostra os aprendizados de outros perfis que o citam em `aplicar_em`.

---

## `qualidade.yml` — histórico de qualidade (manual, desde 10/12/2026 opcional)
A aba Qualidade virou **Análise da semana** (seção abaixo). Este arquivo continua válido; se tiver itens, aparecem em "Notas manuais".

```yaml
- data: 2026-12-06
  perfil: sabia-nao
  video: S261205-1
  notas: { gancho: 4, legenda: 5, audio: 5, imagem: 4, fonte: 5, variacao: 3 }   # 1 a 5
  erro_factual: false
  observacao: ""
```
`variacao` = quanto o vídeo difere dos anteriores (defesa contra a regra de conteúdo inautêntico do YouTube).
Mostra a média semanal por perfil e por critério; `erro_factual: true` em vermelho.

---

## `analises/AAAA-MM-DD.json` — sugestões do Gemini (gravado pelo workflow analise.yml, não editar)
```json
{ "data": "2026-12-12", "gerado_em": "<ISO>", "modelo": "gemini-3.6-flash",
  "perfis": { "giro-60": { "sugestoes": [ { "sugestao": "…", "porque": "…" } ] } } }
```
Até 3 sugestões por perfil, cada texto com até 280 caracteres. A página usa o arquivo mais novo. Modelos: `config.yml → analise: { modelo, modelo_reserva }` (nomes `gemini-…`).
O resto da aba (foi bem/mal, horário, tendência, engajamento) é calculado na hora por `src/analise.js` a partir de `cache/metricas.json`.

## Saúde dos robôs (não é arquivo, é consulta)
- API do GitHub: últimas execuções de cada workflow dos repos em `config.yml`.
- Token fine-grained só leitura (`Actions: read`, `Metadata: read`) → segredo `GH_LEITURA`.
- Por robô: último sucesso, última falha (nome do workflow) e "parado" se não roda há mais de `parado_apos_horas`.
- Feito em `src/robos.js → interpretarSaude` (últimas 100 execuções, `actions/runs`). Regras:
  **vermelho** = a última execução terminada de alguma tarefa falhou (failure, timed_out, startup_failure) há no máximo 48 h;
  **amarelo** = nenhuma execução há mais de `parado_apos_horas`; cancelada não conta como falha.
- Aparece na aba Robôs e na mensagem da manhã (🔴 falhou / 🟠 parado / ⚠️ não deu para ler).

## Agendados (não é arquivo, é consulta)
- `src/robos.js` lê pela API do GitHub (token `GH_LEITURA`, `Contents: read`), sem escrever nada, e grava `cache/robos.json` (fora do repo).
- Sabia Não? e Giro 60: `dados/videos.jsonl` + `pautas/<id>.json` dos últimos 8 dias. Jararaca: `pautas/J*.json`. Fafito: `channels/videos_log.json`.
- Estados: **esperando seu ok** (pauta ou vídeo sem aprovação, só dos últimos 3 dias), **aprovado, sem horário** (estado `fila` no código: pronto e aprovado, ainda sem dia e hora),
  **agendado** (horário no futuro), **no ar** (publicado, ou horário já passou: o Buffer não volta para avisar).
- Se um robô mudar o formato desses arquivos, ajustar `interpretarMotor`/`interpretarJararaca`/`interpretarFafito` e os testes em `test/robos.test.js`.
- **Prévia** (só posts na fila ou agendados, de ontem em diante): Sabia/Giro = o vídeo pronto, baixado do Telegram pelo `video.file_id` da pauta
  (token do bot do robô: `TELEGRAM_TOKEN_SABIA`/`_GIRO`/`_VARZEIRO`/`_EVOCE`, até 20 MB); Jararaca = `arte.video_url` (link público) ou `arte.arquivos[0]` (prefere a .jpg). Vai para `site/previas/`.
  O Instagram não tem link de prévia: o robô só manda o post na hora.

## `logos/` — logotipo de cada perfil
`dados/logos/<id do perfil>.png` (ou .jpg/.webp), quadrado e pequeno (96×96 basta). Aparece na aba Agendados.
Sem arquivo, o perfil aparece com as iniciais na cor primária da ficha. Para trocar: GitHub → dados/logos → Add file → Upload files.

## Leitura ao vivo (`/api/vivo`, não é arquivo)
- `site/vivo.json` (gerado pelo painel): `{ dados: {config.robos, parado_apos_horas, perfis{nome,cores}, logos}, robos: <cache/robos.json> }`. Público: nada de segredo.
- A função lê só as pautas dos últimos `DIAS_VIVO` (2) dias, `videos.jsonl` e as execuções; junta com o `vivo.json` (`juntarPosts`): post conferido agora vale o de agora
  (herdando a prévia se ainda vai sair); post do painel que a leitura não conferiu continua. Robô que não respondeu mostra a leitura do painel com o aviso.
- ~35 pedidos à API do GitHub por abertura (limite: 5.000/hora e 50 por acesso na Cloudflare grátis). O navegador reaproveita a resposta por 1 minuto.

## Vigia de riscos (10/12/2026) — `dados/cotas.json` gravado por CADA ROBÔ (a central só lê)
A central avisa **antes** de um perfil ficar sem vídeo. Cada robô grava, no próprio repositório, `dados/cotas.json`
(e faz commit junto com o resto, como já faz com `dados/metricas.jsonl`). Atualizar a cada produção e quando uma cota acabar.
```json
{
  "atualizado_em": "2026-12-10T15:00:00Z",
  "cotas": [
    { "nome": "Imagens (Cloudflare)", "usado": 5800, "limite": 10000, "unidade": "neurons",
      "zera_em": "2026-12-11T00:00:00Z", "esgotada_em": null, "conta": "cloudflare-sabia" },
    { "nome": "Voz (Gemini TTS)", "usado": 4, "limite": null, "unidade": "pedidos", "esgotada_em": "2026-12-10T13:00:00Z", "conta": "google-ai-studio" }
  ],
  "producao": { "ultima_ok": "2026-12-10T14:58:00Z", "falhas_seguidas": 0, "ultimo_erro": "" }
}
```
- `usado`/`limite`: o que o robô contou hoje (limite `null` = o serviço não publica o limite; aí só `esgotada_em` vale).
- `esgotada_em`: quando o serviço respondeu "acabou a cota" (ISO) ou `null`. `zera_em`: quando volta (se souber).
- `conta`: nome livre da conta/chave usada. **Nunca** a chave, o token ou o e-mail. Contas iguais em robôs diferentes = cota compartilhada (a central mostra).
- `producao.falhas_seguidas`: produções seguidas que falharam (inclusive as que o robô não marca como erro no Actions); zera quando um vídeo fica pronto.
- `ultimo_erro`: texto curto, sem segredo (a central corta em 120 caracteres e esconde o que parecer chave).

Alertas da central: cota esgotada nas últimas 24 h ou `falhas_seguidas` ≥ 2 = 🔴; cota ≥ 80% = 🟠; arquivo sem atualizar há mais de 48 h = 🟠.
O Sabia também tem o `dados/cota_imagens.json` antigo (`{ esgotada_em, avisado_em }`), que a central lê enquanto ele existir.

`config.yml → vigia` (na central): por perfil, `estoque_horas` (perfil que agenda com antecedência: 🔴 se os vídeos agendados acabam em menos que isso, 🟠 em menos que o dobro) ou `sem_post_horas` (perfil do dia a dia: 🔴 se nenhum post saiu nesse tempo).

## Escritório dos canais (`/api/escritorio`, não é arquivo)
- Resposta: `{ ok, lido_em, rodando, canais, alertas, amanha, resumo: {no_ar, espera, parados, falhas}, nomes, avisos }`. Público: nada de segredo.
- `canais[]`: `{ id, humano, erro, linha: [{id, titulo, etapa, estado, rodando, desde, criado, vence, palavra, reserva, falta}], agenda: [{id,titulo,quando}], ar: [{id,titulo,quando,hoje,url}], reserva, trabalho: [{k,tarefa,etapa,etapas,progresso,url}], falhas, hist: {0,1,2}, proxima, busca }`.
- `etapa`: 0 pauta, 1 revisão, 2 produção, 3 conferência, 4 agenda. `estado`: `normal`, `parado` (24 h sem andar), `falha`, `espera` (falta o ok do Igor, só no Jararaca). `k`: 0 redação, 1 revisão, 2 produção.
- `alertas[].tipo`: `parado`, `falha`, `validade`, `texto` (diz "hoje", "amanhã"… e foi escrito em outro dia), `buraco` (passou 2 h do horário e o post não saiu), `leitura`.
- `amanha[].buraco` só vale para quem agenda antes (Sabia Não?) ou depende do Igor (Jararaca); os outros fazem o vídeo no próprio dia.
- `vivo.json → numeros`: telões do escritório (`src/numeros.js`): `{ de, ate, coleta, views: { perfil: número ou null }, ofertas }`. `ofertas` = ofertas diferentes que o Fafito postou nos 7 dias (`channels/*/posts_log.json`).
- `numeros.metas`: `config.yml → metas_views_semana`. `numeros.tops.<perfil>`: vídeo mais visto de todos os tempos, somando as redes: `{ id, titulo, views, capa }` (`capa` = `capas/<id>.jpg`, feita por `src/capas.js`; vazio = o quadro mostra o logo).
- `sem_erro`: placar da sala Servidores: `{ dias, robos: { perfil: { dias, nome, quando, url } } }`. Junta `vivo.json → robos.<perfil>.ultimo_erro` (histórico inteiro, lido pelo Painel) com as execuções lidas na hora. `dias: null` = não deu para saber.
- `canais[].bot`: bot do Telegram do canal, para os botões Aprovar e Descartar da mesa (abrem a conversa com `/pauta aprovar J…` escrito).
- `vivo.json → robos.<perfil>.abertas`: pautas ainda abertas dos últimos 45 dias, resumidas (`resumir` em `src/escritorio.js`), gravadas pelo Painel.

---

## `assuntos/base.json` — assuntos quentes (gravado pelo workflow assuntos.yml, não editar)
```json
{ "atualizado_em": "…", "fontes": { "trends": { "ok": true, "lidos": 10 } }, "erro_ia": "",
  "agenda": [{ "data": "2026-12-29", "titulo": "…" }],
  "itens": [{ "id": "indice de calor", "fonte": "trends", "termo": "índice de calor", "volume": 10000,
    "noticias": [{ "titulo": "…", "link": "…", "veiculo": "G1" }], "primeira": "…", "ultima": "…",
    "situacao": "ideia", "nota": 8, "validade": "dias", "canais": [{ "perfil": "giro-60", "pauta": "…", "gancho": "…" }] }] }
```
- `situacao`: `novo` (falta o Gemini separar), `ideia` (tem canal), `descartado` (não serve; não é perguntado de novo).
- `validade`, contada da última vez em que apareceu: `horas` = 1 dia, `dias` = 3 dias, `semanas` = 14 dias. Vencido some da página; depois de 30 dias sai do arquivo.

## `teste-youtube/` — teste da busca do YouTube (30/12/2026)
- `buscas.yml` (pode editar): o que cada canal procura, janela em dias, `minimo_visualizacoes` (geral ou do canal) e `escolhe_as` (hora em que o robô escolhe a pauta). Conferido no `npm test`; máximo de 90 buscas por dia.
- `resultados.json` (não editar): `{ vistos: { <marca>: quando }, leituras: [{ versao, quando, buscas, erro_ia, canais: { <id>: { encontrados, achados, novos, serviram, falhas } } }], temas: [{ versao, quando, canal, tema, nota, videos }] }`. `encontrados` = antes do corte de visualizações; `achados` = depois; `serviram` = assuntos diferentes. `versao` = regra da leitura (`VERSAO` no código): só a atual entra no placar; as antigas contam na cota. `marca` é um código que não volta ao vídeo. **Nunca** gravar título, canal, link ou visualizações do YouTube.
- `RESUMO.md` (não editar): o placar, refeito a cada leitura.
