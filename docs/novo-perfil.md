# 🧰 Kit de perfil novo — checklist do 7º perfil em diante

Montado em 10/12/2026 com o que aconteceu de verdade no VARzeiro, no E Você? e no Fafito.
Siga na ordem e marque cada item. Os itens **(você)** são cliques seus. Os itens **(Claude)** você pede numa sessão,
colando: *"Leia o CLAUDE.md e o docs/novo-perfil.md. Vamos fazer a parte X do perfil novo <nome>."*

Antes de começar, escolha:
- **Nome** e **id** (minúsculas, com hífen, ex.: `bola-murcha`). O id não muda nunca mais.
- **Nicho** e **tom**, em uma frase cada.
- **Arroba**: o mesmo em todas as redes. Confira se está livre em todas **antes** de criar a primeira conta.
- **Dia no rodízio** (`config.yml`). Hoje só o domingo está livre (folga).

---

## Parte 1 — Identidade (Claude + você) · ~1 sessão
- [ ] (Claude) Kit visual em `docs/kits/<id>/`: foto 800×800, banner do YouTube 2560×1440, capa do Facebook 1640×624, cores e fonte.
- [ ] (Claude) Bios prontas para copiar, no limite de cada rede (TikTok 80, Instagram 150, YouTube 1.000, X 160), dizendo "feito com IA".
- [ ] (Claude) Ficha `dados/perfis/<id>.yml` (nicho, tom, voz, duração, horários, cores, regras, proibido, hashtags).
- [ ] (Claude) Logo 96×96 em `dados/logos/<id>.png`.

## Parte 2 — Contas (você) · ~1 h
- [ ] Gmail novo só do perfil. **A senha vai para o gerenciador de senhas, nunca para o repo.**
- [ ] Criar as redes principais. Ordem que funcionou: YouTube → TikTok → Instagram → Facebook (página) → X.
- [ ] 2FA em todas. Os códigos de recuperação também vão para o gerenciador de senhas.
- [ ] Instagram como **conta profissional**, ligado à página do Facebook (precisa disso para a Meta publicar e dar números).
- [ ] TikTok como conta comercial (só pelo app).
- [ ] Nome, bio e foto do kit em cada rede.
- [ ] (Claude) Atualizar `dados/contas.yml` com o que foi criado (o @, `principal: true` nas redes principais, pendências).

## Parte 3 — Publicação (você + Claude no repo do robô) · 1–2 sessões
- [ ] Buffer: **uma conta grátis por perfil** (o grátis tem só 3 canais). Conectar as redes que o robô publica por ele.
      ⚠️ Confira se o canal entrou no Buffer **certo**: o TikTok do VARzeiro entrou no do E Você? por engano.
- [ ] Repo do robô: copiar o motor de um robô parecido (Giro 60, VARzeiro e E Você? usam o mesmo motor).
- [ ] Segredos do robô (Settings → Secrets): `BUFFER_API_KEY`, chave da voz (Gemini), `TELEGRAM_TOKEN`/`TELEGRAM_CHAT_ID` de um **bot novo** do perfil, `YOUTUBE_API_KEY` (seguidores) e o token da Meta, se publicar direto no Instagram/Facebook.
- [ ] Rodar o **Teste do Buffer** e pôr os nomes exatos dos canais no `buffer_auto`.
- [ ] Ligar a coleta de métricas (`dados/metricas.jsonl`) e de seguidores (`dados/seguidores.jsonl`) no robô.
- [ ] 1º vídeo de teste aprovado pelo Telegram e conferido no ar em cada rede.

## Parte 4 — Central (Claude) · 1 sessão
- [ ] Id novo em `src/regras.js` → `PERFIS` e nas convenções do `CLAUDE.md`.
- [ ] `dados/config.yml`: dia no `rodizio`, robô em `robos`, lista em `parecidos` (ideias cruzadas).
- [ ] `src/leitura.js` → `TIPO_ROBO` (aba Agendados) e `src/metricas.js` → `FONTES` (aba Métricas).
- [ ] Prévia de vídeo: segredo opcional `TELEGRAM_TOKEN_<PERFIL>` na central (o bot do robô).
- [ ] `dados/vencimentos.yml`: chave do Buffer (vence 1 ano depois de criada) e qualquer outro token com data.
- [ ] Ícone da central (`docs/kits/central/`): tem uma bolinha por perfil. Com o 7º, refazer o desenho com 7.
- [ ] `npm test` verde, página conferida no celular, entrada no `docs/diario.md`.

## Parte 5 — Primeira semana (você)
- [ ] Conferir todo dia na aba **Robôs** se o robô novo está verde.
- [ ] Na aba **Métricas**, ver se os números começaram a chegar (cartão "Coleta de cada robô").
- [ ] Ajustar horários e duração na ficha, conforme os primeiros números.

---
**Custo:** zero. Gmail, redes, Buffer grátis, GitHub Actions (conta da mesma cota de 2.000 min/mês) e chaves grátis do Google.
Antes de ligar um robô novo, confira em `docs/custos.md` se ainda sobra cota de Actions.
