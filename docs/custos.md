# Custos e limites grátis

Regra: custo zero, nada que exija cartão de crédito.

| Serviço / dependência | Plano | Limite grátis | Anotado em |
|---|---|---|---|
| js-yaml 4.1.0 (biblioteca npm que lê os YAML) | código aberto (MIT) | sem limite, roda no próprio computador/Actions | 02/12/2026 |
| GitHub Actions | grátis (repo privado) | 2.000 min/mês POR CONTA, somando com os robôs. Estimativa da central (03/12/2026): painel 3 rodadas/dia × ~1–2 min = ~100–150 min/mês (antes, de hora em hora: ~500). Agendados e Robôs atualizam ao abrir a página, pela Cloudflare, sem gastar Actions. Rodada sem mudança não publica (~1 min em vez de ~2). Se apertar: trocar o cron para de 2 em 2 horas (~250 min/mês). Mensagem da manhã (avisos.yml): 1 rodada/dia = ~30 min/mês | 02/12/2026 |
| Cloudflare Pages (publica a página) | grátis (conta que já existe, sem cartão) | 500 publicações/mês; a central usa ~4/dia + 1 por edição em dados/ | 02/12/2026 |
| Cloudflare Pages Functions (leitura ao vivo, `/api/vivo`) | grátis (plano Workers Free) | 100.000 acessos/dia; pouco tempo de CPU por acesso (a função lê só 2 dias) | 03/12/2026 |
| Cloudflare Workers Cron Trigger (despertador do Painel, `despertador/`) | grátis (plano Workers Free) | 3 acordadas/dia; o plano grátis permite até 5 horários por conta e 100.000 execuções/dia | 08/12/2026 |
| Wrangler 3.90.0 (ferramenta oficial da Cloudflare, roda só no Actions via npx) | código aberto | sem limite | 02/12/2026 |
| YouTube Data API v3 (inscritos de cada canal, lida pelos robôs, não pela central) | grátis (projeto no Google Cloud, sem cartão; chave YOUTUBE_API_KEY nos Secrets de cada robô) | 10.000 unidades/dia por projeto; os 5 robôs usam ~5/dia | 04/12/2026 |
| GitHub Actions — workflow "Jararaca Métricas" (novo, no robô Jararaca) | grátis (mesma conta) | ~1 min/dia = ~30 min/mês, somando nos 2.000 min/mês da conta | 04/12/2026 |
| Gemini API (Google AI Studio) — análise da semana (`analise.yml`, aba Qualidade) | grátis (sem cartão; segredo GEMINI_API_KEY na central) | cota grátis por modelo (pedidos por dia/minuto); a central faz **1 pedido por semana** (até 2 com o modelo reserva) | 10/12/2026 |
| GitHub Actions — workflow "Análise da semana" | grátis (mesma conta) | ~1–2 min/semana = ~6 min/mês | 10/12/2026 |
| Google Trends (feed RSS "em alta" do Brasil), IBGE (API de notícias e calendário) e Wikipédia (artigos mais lidos) — assuntos quentes | grátis, sem chave nem conta | 3 leituras/dia de cada. O feed do Trends não é uma API com garantia: se sair do ar, as outras fontes seguem. A Wikipédia recusa quem não se identifica: vai o link deste repositório, sem e-mail | 24/12/2026 |
| Gemini API — assuntos quentes (`assuntos.yml`) | grátis (mesmo segredo GEMINI_API_KEY da análise) | até 3 perguntas/dia, só quando há assunto novo (mais se precisar repetir ou usar o modelo reserva) | 24/12/2026 |
| GitHub Actions — workflow "Assuntos quentes" | grátis | ~1 min × 3 por dia = ~90 min/mês (repositório público não gasta a cota de minutos; se voltar a ser privado, conta nos 2.000) | 24/12/2026 |
| YouTube Data API v3 — teste da busca (`teste-youtube.yml`, 7 dias) | grátis (sem cartão; projeto e chave SÓ da central: o YouTube pede 1 projeto por aplicação) | 100 buscas/dia; o teste usa **45** (15 × 3 leituras) + até 15 das 10.000 unidades/dia das outras consultas. O código para em 90 buscas em 24 h | 30/12/2026 |
| Gemini API e GitHub Actions — teste da busca do YouTube | grátis (mesmos da central) | 3 perguntas/dia e ~1 min × 3 por dia, só durante os 7 dias | 30/12/2026 |
