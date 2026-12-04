# Kit de contas — Fafito Ofertas

Tudo pronto para criar **YouTube e Instagram** do Fafito Ofertas (pendências da Central, 04/12/2026).
Arroba em todas as redes: **@fafitoofertas** (o mesmo do TikTok e do X). Se não estiver livre: `@fafito.ofertas`.

## Imagens
| Arquivo | Onde usar |
|---|---|
| `perfil-800.png` (800×800) | Foto de perfil no YouTube e no Instagram (o mascote, fundo laranja) |
| `banner-youtube-2560x1440.png` | Banner do YouTube (texto e mascote dentro da área que aparece no celular) |

Cores (da ficha `dados/perfis/fafito.yml`): laranja `#C2410C`, azul `#1D4ED8`. Fonte: DejaVu Sans.

## Textos

**Nome (todas):** Fafito Ofertas

**Instagram — bio (até 150 caracteres):**
```
🛒 Promoção boa de verdade, todo dia
🔥 Shopee, AliExpress, Amazon e Mercado Livre
💸 Preço sujeito a alteração · links de afiliado
```
Link na bio: o canal geral do Telegram (o link de convite do canal "Fafito Ofertas (Geral)").

**YouTube — descrição do canal:**
```
As melhores promoções do dia em vídeos curtinhos: Shopee, AliExpress, Amazon e Mercado Livre.

🛒 Ofertas de tecnologia, casa, beleza, moda, pet, fitness, bebê e livros
🔥 Só entra o que está com desconto de verdade
💸 Preços sujeitos a alteração: confira no site antes de comprar

Os links são de afiliado: você paga o mesmo preço e o canal ganha uma pequena comissão, que ajuda a manter as ofertas no ar.

Inscreva-se e ative o sininho para não perder a próxima promoção.
```
Palavras-chave do canal: `ofertas, promoção, achadinhos, shopee, aliexpress, amazon, mercado livre, desconto, cupom`

## Ao criar cada conta (padrão "configurada" da Central)
1. Foto, bio, link na bio, conta **profissional/criador** e **2FA ligado**.
2. No `central/dados/contas.yml`, mude `status: falta_criar` → `criada` e preencha `usuario`.
3. Para o robô publicar: o **YouTube** entra no **Buffer**, e o nome do canal no Buffer precisa ter "fafito"
   (o robô só usa canais com "fafito" no nome, para não postar oferta nos canais do Jararaca).
   O **Instagram** ainda não recebe vídeo do robô: hoje ele publica só no TikTok, no X e no YouTube (`fafito-ofertas/src/buffer_redes.py`).

Senha, e-mail de login e códigos de verificação: **nunca** neste arquivo (o repositório gera uma página pública).
