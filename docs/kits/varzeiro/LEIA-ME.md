# Kit de contas — VARzeiro

Tudo pronto para criar **YouTube, TikTok e Facebook** do VARzeiro (pendências da Central).
Arroba em todas as redes: **@var.zeiro** (o mesmo do Instagram). Conferido em 03/12/2026: livre no YouTube e no TikTok.

> ⚠️ Já existe um **@varzeiro** no TikTok (futebol, ~228 mil seguidores) e um canal "Varzeiro" no YouTube.
> Decisão do Igor (03/12/2026): manter @var.zeiro. Por isso a bio sempre diz "giro de notícias", para não parecer a outra conta.

## Imagens
| Arquivo | Onde usar |
|---|---|
| `perfil-800.png` (800×800) | Foto de perfil nas 3 redes (e trocar a do Instagram, se quiser padronizar) |
| `banner-youtube-2560x1440.png` | Banner do YouTube (o texto está dentro da área que aparece no celular) |

Cores (do robô, `varzeiro/robo/visual.js`): verde `#16A34A`, noite `#0A2416`, amarelo `#FACC15`. Fonte: Archivo.

## Textos

**Nome (todas):** VARzeiro

**TikTok — bio (até 80 caracteres):**
```
⚽ O giro do futebol todo dia: notícias e resultados, sem torcer. Feito com IA
```

**Instagram — bio nova (até 150 caracteres; a de hoje ainda é do conceito antigo de "zoeira/tipos de torcedor"):**
```
⚽ O giro do futebol em 1 minuto, todo dia às 12h30
📰 Notícias e resultados com resenha, sem torcer
🤖 Feito com IA, sempre com as fontes
```

**YouTube — descrição do canal:**
```
O giro do futebol todo dia às 12h30: as notícias e os resultados que importam, em menos de 1 minuto.

⚽ De 3 a 5 notícias por vídeo, na ordem do que mais mexeu com o futebol
📰 Cada notícia confirmada por 2 veículos ou pela fonte oficial (CBF, Conmebol, clube), e as fontes vão na descrição
😄 Com humor de resenha, mas sem torcer: aqui ninguém debocha de time, torcida, jogador ou árbitro

🤖 Vídeos feitos com inteligência artificial (roteiro, narração e imagens ilustrativas). As imagens não mostram jogadores, escudos nem lances reais.

Inscreva-se e ative o sininho para receber o giro de hoje.
```
Palavras-chave do canal: `futebol, notícias de futebol, resultados, brasileirão, giro do futebol, mercado da bola, libertadores, seleção brasileira`

**Facebook — Página:**
- Nome: `VARzeiro` · Categoria: `Site de notícias e mídia` (2ª opção: `Esportes`)
- Bio (até 101 caracteres):
```
O giro do futebol todo dia às 12h30: notícias e resultados, com resenha e sem torcer. Feito com IA.
```
- Nome de usuário da Página (depois de criar): `var.zeiro` (se não aceitar ponto: `varzeirogiro`)

## Ao criar cada conta (padrão "configurada" da Central)
1. Foto, bio, link na bio (quando houver), conta **profissional/criador**, **2FA ligado** e **rótulo de IA** ligado.
2. No `central/dados/contas.yml`, mude `status: falta_criar` → `criada` e preencha `usuario`.
3. Para o robô publicar: TikTok e YouTube entram no **Buffer** (rodar "Teste do Buffer" no repo varzeiro e conferir o nome
   antes de preencher `buffer_auto`); Facebook entra pela **Meta** (ver `varzeiro/docs/meta.md`).

Senha, e-mail de login e códigos de verificação: **nunca** neste arquivo (o repositório gera uma página pública).
