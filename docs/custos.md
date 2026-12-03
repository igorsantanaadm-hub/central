# Custos e limites grátis

Regra: custo zero, nada que exija cartão de crédito.

| Serviço / dependência | Plano | Limite grátis | Anotado em |
|---|---|---|---|
| js-yaml 4.1.0 (biblioteca npm que lê os YAML) | código aberto (MIT) | sem limite, roda no próprio computador/Actions | 02/12/2026 |
| GitHub Actions | grátis (repo privado) | 2.000 min/mês POR CONTA, somando com os robôs. Estimativa da central (03/12/2026): painel 3 rodadas/dia × ~1–2 min = ~100–150 min/mês (antes, de hora em hora: ~500). Agendados e Robôs atualizam ao abrir a página, pela Cloudflare, sem gastar Actions. Rodada sem mudança não publica (~1 min em vez de ~2). Se apertar: trocar o cron para de 2 em 2 horas (~250 min/mês). Mensagem da manhã (avisos.yml): 1 rodada/dia = ~30 min/mês | 02/12/2026 |
| Cloudflare Pages (publica a página) | grátis (conta que já existe, sem cartão) | 500 publicações/mês; a central usa ~4/dia + 1 por edição em dados/ | 02/12/2026 |
| Cloudflare Pages Functions (leitura ao vivo, `/api/vivo`) | grátis (plano Workers Free) | 100.000 acessos/dia; pouco tempo de CPU por acesso (a função lê só 2 dias) | 03/12/2026 |
| Wrangler 3.90.0 (ferramenta oficial da Cloudflare, roda só no Actions via npx) | código aberto | sem limite | 02/12/2026 |
