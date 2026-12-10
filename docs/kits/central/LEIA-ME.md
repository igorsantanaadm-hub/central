# 🎨 Kit visual da Central

## O ícone
Um centro azul (a central) ligado a 6 bolinhas: uma para cada perfil, na **cor principal da ficha** e
na **ordem do rodízio**, começando no alto e seguindo no sentido do relógio:

| Posição | Perfil | Dia | Cor |
|---|---|---|---|
| alto | Sabia Não? | seg | `#FF6B4A` |
| alto, direita | Giro 60 | ter | `#E63946` |
| baixo, direita | VARzeiro | qua | `#16A34A` |
| baixo | E Você? | qui | `#19B5A9` |
| baixo, esquerda | Jararaca | sex | `#FEC901` |
| alto, esquerda | Fafito Ofertas | sáb | `#C2410C` |

## Cores da Central
| Nome | Cor | Onde |
|---|---|---|
| Fundo do ícone / barra do app | `#151b2b` | ícone, barra do celular quando a Central abre como app |
| Azul da Central | `#4c8dff` (escuro) · `#1f6feb` (claro) | centro do ícone, links e botões da página |
| Verde / amarelo / vermelho | os da página (`src/pagina.css`) | ok · atenção · problema |

Fonte: a do próprio celular/computador (`system-ui`). Não precisa baixar nada.

## Arquivos
| Arquivo | Para quê |
|---|---|
| `icone.svg` | desenho original (abre no navegador; dá para mudar as cores num editor de texto) |
| `icone-512.png` | ícone com cantos arredondados, para usar onde quiser |
| `avatar-telegram-640.png` | **foto do bot da Central no Telegram** (veja abaixo) |
| `gerar-icones.ps1` | refaz todos os PNG depois de mudar cores ou desenho |
| `../../../src/app/` | ícones e `manifest.webmanifest` que vão junto com a página (app no celular) |

## Pôr a foto no bot do Telegram (você, 1 min)
1. Baixe o `avatar-telegram-640.png` no celular (no GitHub: abrir o arquivo → botão de baixar).
2. No Telegram, abra o **@BotFather** → `/setuserpic` → escolha o bot da Central → mande a imagem.

## Instalar a Central como app no celular
- **Android (Chrome):** abra a página → menu ⋮ → **Adicionar à tela inicial** (ou **Instalar app**).
- **iPhone (Safari):** abra a página → botão compartilhar ⬆️ → **Adicionar à Tela de Início**.

O ícone aparece na tela inicial e a Central abre direto na aba Hoje, em tela cheia, sem a barra do navegador.
Continua sendo a mesma página: atualiza sozinha e os ✅ continuam guardados no celular.
