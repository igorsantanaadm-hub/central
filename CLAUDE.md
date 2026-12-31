# CLAUDE.md — Central de Planejamento (Indústria Digital + Jararaca)

## O que é este repositório
Painel único para o Igor não se perder entre 6 perfis e ~40 contas de redes sociais.
Perfis: **Sabia Não?**, **Giro 60**, **VARzeiro**, **E Você?**, **Jararaca** (@jararacacorp, perfil libertário) e **Fafito Ofertas** (ofertas com link de afiliado, entrou em 02/12/2026).
A central **não produz vídeo e não publica nada**. Ela mostra o que fazer hoje, o estado das contas e dos robôs, e avisa o que está para vencer ou quebrar.

- Etapas de construção: `docs/roteiro.md`
- Formato de cada arquivo de `dados/`: `docs/formatos.md` → **leia só quando a tarefa mexer em `dados/` ou no gerador**.

## Quem é o dono
Igor: pouca experiência com programação, constrói com IA. Portanto:
- Explique em português simples o que você vai fazer **antes** de fazer, e o que ele precisa clicar, passo a passo.
- Código legível e comentado em português. Pode usar bibliotecas conhecidas e dividir em arquivos quando isso deixar mais claro. Evite só a complexidade que ele não conseguiria entender ou consertar com a sua ajuda.
- Antes de adicionar **qualquer serviço, conta ou dependência nova**, pergunte e diga se tem custo ou limite grátis.

## Regras que não se quebram
1. **Custo zero.** Nada que exija cartão de crédito.
2. **A página é pública (endereço difícil de adivinhar), então nunca mostra:** senha, token, chave, e-mail de login, código 2FA. Senhas ficam num gerenciador de senhas, nunca no repo.
3. **Segredos só no GitHub Secrets.** Nunca escreva uma chave em arquivo, log ou commit. Nunca imprima variáveis de ambiente.
   Exceções (aprovadas pelo Igor): o `painel.yml` guarda uma cópia do `GH_LEITURA` (só leitura) como segredo do projeto na Cloudflare, para a leitura ao vivo (03/12/2026); o `despertador.yml` guarda uma cópia do `GH_DISPARO` (só o repo central) como segredo do Worker do despertador (08/12/2026).
4. **Testes rodam sem chaves nem internet** (`npm test`). Eles validam todos os arquivos de `dados/`. Arquivo errado = página não publicada + erro no Telegram.
5. **A central só lê os repos dos robôs.** Nunca escreve neles nem dispara workflow deles.
6. **Funções aprovadas, e só elas:** tarefas do dia, mapa de contas, saúde dos robôs, vencimentos, ficha de cada perfil, calendário de datas, contas-alvo por nicho, banco de aprendizados, histórico de qualidade, calendário de agendados (só leitura dos robôs, aprovado em 02/12/2026), métricas dos robôs (só leitura dos números que cada robô já coleta, aprovado em 04/12/2026), ideias cruzadas (post muito acima do normal vira sugestão de tema para os perfis `parecidos` do `config.yml`, aprovado em 10/12/2026), análise da semana (aba Qualidade: o que funcionou e o que melhorar, por conta + 3 sugestões do Gemini por perfil aos sábados, aprovado em 10/12/2026; desde 30/12/2026 com o radar de formatos, `src/radar.js`: em 60 dias, o que estoura e o que está cansando em cada canal, sem IA; toda comparação sai marcada como **pista** ou **sinal firme**, regra em `src/prova.js`), vigia de riscos (avisar ANTES de um perfil ficar sem vídeo: vídeos agendados acabando, nenhum post há X h, cotas que os robôs anotam em `dados/cotas.json`, aprovado em 10/12/2026), escritório dos canais (página `escritorio.html`: o que os robôs de Sabia Não?, Giro 60, VARzeiro, E Você? e Jararaca estão fazendo agora, em pixel art, só leitura, com a mesa do Igor, resumo desde ontem, buraco na agenda e avisos de vídeo parado, prazo e texto que envelhece; aprovado em 24/12/2026 só para o Jararaca e em 31/12/2026 para os cinco; no mesmo dia: uma sala por canal, telões com as views na semana, sala Servidores com views e erros, e a loja do Fafito com as ofertas na semana), assuntos quentes (o que as pessoas estão procurando, separado por canal, com o botão "gerar vídeo", que abre o Telegram do robô com o `/pauta` escrito (nome do bot em `config.yml → robos → bot`; a central não envia nada), aprovado em 24/12/2026; sem cenas nem imagens por enquanto: o Igor está mudando o jeito de fazer as cenas).

## Como funciona
- **Dados em YAML** na pasta `dados/`. O Igor edita pelo site do GitHub (lápis), no celular ou no notebook.
- **`src/gerar.js`** lê os YAML, consulta a API do GitHub (saúde dos robôs) e gera uma página estática em `site/`. Sem IA: a operação não gasta token.
  **1ª exceção** (aprovada pelo Igor em 10/12/2026): `analise.yml` (sábado 8h47) → `src/robos.js --so-metricas` → `src/analise-ia.js` pede ao Gemini (segredo `GEMINI_API_KEY`, grátis; modelos em `config.yml → analise`) 3 sugestões por perfil a partir da análise sem IA (`src/analise.js`), grava `analises/AAAA-MM-DD.json` (commit do próprio workflow, só na central) e chama o Painel. Se falhar, a aba Qualidade fica só com a parte sem IA.
  **2ª exceção** (24/12/2026): `assuntos.yml` (5h47, 11h47 e 17h47, antes do Painel) → `src/assuntos.js` lê Google Trends, IBGE e Wikipédia (grátis, sem chave), pede ao Gemini para separar por canal **só os assuntos novos** (no máximo 1 pergunta por rodada) e grava `assuntos/base.json`. A aba 🔥 Assuntos é `src/aba-assuntos.js`. Se o Gemini falhar, os assuntos ficam guardados e a próxima rodada tenta de novo. É pista, não fato: quem confere é o robô do canal.
  **3ª exceção, temporária** (30/12/2026): `teste-youtube.yml` → `src/teste-youtube.js` testa por 7 dias a busca oficial do YouTube (segredo `YOUTUBE_API_KEY`, só da central) e grava temas e contagens em `teste-youtube/`. Nenhum robô nem aba usa. **Nunca** gravar nem mostrar no registro título, link ou número vindo do YouTube.
- **`painel.yml`**: a cada push em `dados/` e 3 vezes por dia (6h17, 12h17, 18h17, chamado pelo **despertador** da Cloudflare em `despertador/`: Worker com Cron Trigger → `repository_dispatch`; o cron do GitHub é reserva 30 min depois, porque ele atrasa ou pula horários) → `npm test` → ler os robôs (`src/robos.js`, token `GH_LEITURA`, só leitura) → gerar → publicar só se a página mudou (`site/versao.txt`) no **Cloudflare Pages** (`wrangler pages deploy`). Não usar GitHub Pages (não publica repo privado na conta grátis).
- **Leitura ao vivo** (`functions/api/vivo.js` → `src/vivo.js`, Cloudflare Pages Functions, grátis): ao abrir a página, o navegador pede `/api/vivo`, que lê os robôs na hora (pautas dos últimos 2 dias + execuções) e devolve as abas Agendados e Robôs; se a página for de outro dia, devolve também a aba **Hoje** com a data de agora (`src/aba-hoje.js`, 09/12/2026); o resto vem do `vivo.json` do painel. Se falhar, ficam as abas do painel. `src/leitura.js` é o código de leitura comum (sem `fs`: roda no Actions e na Cloudflare).
- **Escritório dos canais** (`src/app/escritorio.html` → `/api/escritorio` = `functions/api/escritorio.js` → `src/escritorio.js`, sem `fs`): 3 pessoas por canal (redação, revisão, produção) com o trabalho real, lido das execuções do Actions, das pautas e do `videos.jsonl`. A Cloudflare grátis aceita 50 pedidos por acesso: ao vivo só entram as pautas mais novas; as velhas ainda abertas vêm resumidas do Painel (`lerAbertas` em `src/robos.js` → `abertas` no `vivo.json`). A página pede de 60 em 60 s (30 com algo rodando, só com a tela visível); a resposta fica 25 s no cache. Luz da porta: verde trabalhando, vermelha parado ou falha, amarela esperando o Igor, apagada livre. Telões = `src/numeros.js` (mesma conta da aba Métricas), gravados pelo Painel em `vivo.json → numeros`. Aniversário dos canais: `NASCEU` em `src/escritorio.js`. **O trabalho e os números nunca são inventados** (faltou = "sem dado"); passeios, nomes, estúdio, Paulinho, Tonhão, Dona Cida, Réu, Lucy, Romário, Iza e as conversinhas são enfeite, e conversinha nunca fala de vídeo. Três cenas seguem a leitura: a redação leva a caixa até o Igor quando sai uma pauta (só fica na mesa se precisa do ok dele), a equipe comemora quando um post entra no ar e o Parafuso vai à sala do robô que falhou. Vendas e comissões do Fafito ficam fora: a página é pública. Encomendar só copia o texto e abre o GitHub (regra 5). Mudou nome de workflow, rodada ou horário de post num robô → ajustar `WORKFLOWS` e `CANAIS`. Quadro de horários, troféu, metas, quadro do vídeo mais visto e dias sem erro (31/12/2026): a capa sai do próprio vídeo (`src/capas.js`, no Painel, com ffmpeg). Aprovar pela mesa só abre o Telegram com o texto pronto; quem entende é o `lerDecisao` do robô do Jararaca.
- **Métricas** (`src/metricas.js` → `cache/metricas.json` → `src/aba-metricas.js`): no mesmo passo de `src/robos.js`, lê o que cada robô grava (Jararaca: `metricas/ultimo.json` e `metricas/AAAA-MM-DD.json`; Sabia, Giro, VARzeiro, E Você? e Fafito: `dados/metricas.jsonl`; todos: `dados/seguidores.jsonl`). A central não fala com as redes nem com o Buffer: quem coleta é o robô.
- **Vigia de riscos** (`src/riscos.js`, sem `fs`: roda também na Cloudflare): a saúde só vê ❌ no Actions; o vigia pergunta "o vídeo vai sair?". Regras por perfil em `config.yml → vigia` (`estoque_horas` ou `sem_post_horas`); cotas lidas de `dados/cotas.json` de cada robô (+ `dados/cota_imagens.json` antigo do Sabia) por `L.lerCotas`. Aparece no topo da aba Robôs, na mensagem da manhã e no alerta das 18h17 (`src/avisar-riscos.js`, passo do `painel.yml`, só 🔴). Contrato do arquivo dos robôs em `docs/formatos.md`.
- **`avisos.yml`** (7h17): uma mensagem no Telegram com o perfil do dia e o número de tarefas, mais os alertas (vencimento em até 7 dias, robô com falha ou parado há mais de 26 h, data do calendário em até 3 dias) e o link da página.
- Bot do Telegram: **próprio da central** (`TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`; cada robô tem o seu bot). Prévia de vídeo usa os bots dos robôs (`TELEGRAM_TOKEN_SABIA`, `_GIRO`, `_VARZEIRO`, `_EVOCE`, todos opcionais), porque o file_id só vale no bot que mandou o vídeo.

## A página
- **Celular primeiro.** Abas, nesta ordem: **Hoje** · 🔥 Assuntos · Agendados · Contas · Perfis · Robôs · Métricas · Agenda · Qualidade, em quantas linhas precisar (sem arrastar).
  Seguir e Aprendizados estão **escondidas** desde 05/12/2026 (os arquivos `contas-alvo.yml` e `aprendizados.yml` continuam).
  A aba Qualidade virou **Análise da semana** em 10/12/2026 (`src/aba-qualidade.js`): sem notas manuais; `qualidade.yml` só aparece se alguém escrever nele.
- **Sem minutos** (decisão de 05/12/2026): a aba Hoje e a mensagem da manhã mostram só o número de tarefas, sem tempo nem orçamento.
- HTML + CSS + um pouco de JS, sem framework. Rodapé: "atualizado em <data e hora>".
- **App no celular** (10/12/2026): `src/app/` (ícones + `manifest.webmanifest`) vai para a raiz de `site/`; dá para "Adicionar à tela inicial". Sem service worker. Kit visual e ícone em `docs/kits/central/`. Checklist de perfil novo: `docs/novo-perfil.md`.
- Cada aba tem um link "editar" que abre o YAML correspondente no site do GitHub.
- Os ✅ da aba Hoje ficam guardados **no navegador** (por data, zeram no dia seguinte; sempre com try/catch). Não sincronizam entre celular e notebook. Tarefas de uma vez só (ex.: criar conta) são concluídas mudando o YAML, não pelo ✅.

## Convenções
- Fuso: `America/Sao_Paulo`. Cron em UTC e fora da hora cheia.
- IDs de perfil: `sabia-nao`, `giro-60`, `varzeiro`, `e-voce`, `jararaca`, `fafito`.
- Erros: avisar no Telegram com o nome do passo que falhou. Nunca falhar em silêncio.
- Gasto estimado de GitHub Actions da central: ~3 a 5 min por dia. Anotar o real em `docs/custos.md`.

## Diário de bordo (obrigatório)
Ao terminar cada tarefa: acrescente em `docs/diario.md` uma entrada com data, o que foi feito,
decisões e problemas (máximo 5 linhas). Mensagens de commit em português, explicando o porquê.
Novo serviço → anote em `docs/custos.md`.
