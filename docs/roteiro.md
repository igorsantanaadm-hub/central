# Roteiro de construção — Central de Planejamento

Cada etapa termina com algo que **você testa** antes de seguir. Uma etapa por sessão de Claude Code (use `/clear` entre uma e outra).
Para começar uma sessão, cole no Claude Code:

> Leia o CLAUDE.md e o docs/roteiro.md. Vamos fazer a Etapa N. Me explique o plano antes de começar.

As Etapas 1 e 2 não precisam de nenhuma chave. As chaves (Etapa 0) só são necessárias a partir da Etapa 3.

---

## Etapa 0 — Contas e chaves (você, sem código) · ~30 min · antes da Etapa 3

| Item | Onde | Segredo no GitHub |
|---|---|---|
| Bot do Telegram (o mesmo dos robôs) | já existe | `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID` |
| Token da Cloudflare com permissão "Cloudflare Pages: Edit" | dash.cloudflare.com → My Profile → API Tokens | `CF_ACCOUNT_ID`, `CF_PAGES_TOKEN` |
| Token fine-grained do GitHub, **só leitura** (Actions: read, Metadata: read) nos repos dos robôs | github.com → Settings → Developer settings → Fine-grained tokens | `GH_LEITURA` |

✅ **Pronto quando:** os segredos estão cadastrados em Settings → Secrets and variables → Actions.
⚠️ Anote a validade do token do GitHub: vai ser o primeiro item de `vencimentos.yml`.

## Etapa 1 — Esqueleto e dados iniciais · 1 sessão
- Estrutura de pastas, `package.json`, `docs/diario.md`, `docs/custos.md`, `.gitignore`.
- Criar todos os YAML de `dados/` seguindo `docs/formatos.md`:
  - `config.yml` com o rodízio;
  - `tarefas.yml` com o catálogo inicial;
  - `contas.yml` com os 5 perfis × 8 redes e a situação conhecida;
  - `perfis/*.yml` com o que já se sabe;
  - os outros com 1 exemplo cada.
- `npm test` validando todos (campos obrigatórios, valores permitidos, datas válidas, ids de perfil existentes).

✅ **Pronto quando:** `npm test` passa, e se você estragar de propósito um status no `contas.yml`, o teste falha dizendo onde.

## Etapa 2 — Gerar a página (local) · 1–2 sessões
- `src/gerar.js` gera `site/index.html` com as abas Hoje · Contas · Perfis · Agenda · Seguir · Aprendizados · Qualidade (Robôs fica para a Etapa 5).
- Aba **Hoje**: blocos Rotina rápida / Perfil do dia / Semanal-Mensal / Pendências, com ✅ guardado no navegador e soma de minutos × orçamento.
- Teste do gerador com uma data fixa (ex.: "se hoje é quarta, o perfil do dia é o VARzeiro e aparece a tarefa do X").

✅ **Pronto quando:** você abre o `index.html`, encolhe a janela para tamanho de celular, vê a lista de hoje com o tempo total e acha em 10 segundos quais contas faltam criar.

## Etapa 3 — Publicar no Cloudflare Pages · 1 sessão
- `painel.yml`: em push em `dados/` + de 6 em 6 horas → `npm test` → gerar → `wrangler pages deploy`.
- Erro em qualquer passo → aviso no Telegram.

✅ **Pronto quando:** você edita o `contas.yml` pelo site do GitHub **no celular**, e em poucos minutos a página publicada mostra a mudança.

## Etapa 4 — Mensagem da manhã no Telegram · 1 sessão
- `avisos.yml` (7h17): perfil do dia, número de tarefas e tempo estimado, alertas (vencimentos ≤ 7 dias, datas ≤ 3 dias) e link da página.

✅ **Pronto quando:** a mensagem chega de manhã (ou rodando o workflow à mão) com o perfil certo do dia.

## Etapa 5 — Saúde dos robôs · 1 sessão
- Ler as execuções de workflow dos repos em `config.yml` com o `GH_LEITURA`.
- Aba Robôs + alerta na mensagem da manhã (falha ou parado há mais de 26 h).
- Teste offline com respostas de exemplo da API.

✅ **Pronto quando:** a aba mostra o Jararaca com a última execução real, e um robô de teste com falha aparece em vermelho e no aviso.

## Etapa 6 — Preenchimento (você, sem código) · ~1 h, ao longo da semana
- Confirmar o status real de cada conta no `contas.yml`.
- Completar as 5 fichas (Jararaca primeiro).
- 10 a 15 contas-alvo por perfil.
- Vencimentos conhecidos (token Meta, token GitHub).
- Ajustar o catálogo de tarefas e os minutos depois da primeira semana de uso real.

✅ **Pronto quando:** você passa uma semana usando só a aba Hoje para saber o que fazer.

---

## Uso no dia a dia
- **De manhã:** mensagem no Telegram → abrir a aba Hoje.
- **Sábado:** qualidade (`qualidade.yml`), métricas e 1 teste por perfil (`aprendizados.yml`).
- **Conta criada ou configurada:** mudar o status em `contas.yml` (some da lista de pendências).

## Depois (não fazer agora)
Métricas comparadas · cotas grátis · funil de monetização · ideias cruzadas · receitas e custos · diário consolidado · modelo de novo perfil · ligar as fichas ao motor comum de produção.
