# 🎨 Gera os ícones PNG da Central a partir do mesmo desenho do icone.svg (só Windows, sem instalar nada).
# Uso (no PowerShell, na pasta do repositório):
#   powershell -ExecutionPolicy Bypass -File docs\kits\central\gerar-icones.ps1
# Grava em src/app/ (vão para a página) e em docs/kits/central/ (avatar do bot do Telegram).
# Só precisa rodar de novo se mudar o desenho ou as cores.

Add-Type -AssemblyName System.Drawing
$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')

# Cores: fundo, centro e a cor principal de cada perfil, na ordem do rodízio (seg → sáb)
$fundo  = '#151b2b'
$centro = '#4c8dff'
$perfis = @('#FF6B4A', '#E63946', '#16A34A', '#19B5A9', '#FEC901', '#C2410C')

function Cor($hex, $alfa = 255) {
  $c = [System.Drawing.ColorTranslator]::FromHtml($hex)
  return [System.Drawing.Color]::FromArgb($alfa, $c.R, $c.G, $c.B)
}

# tamanho = lado em pixels; cheio = $true para ícone "maskable" (fundo até a borda e desenho menor,
# porque o Android recorta em círculo ou gota); redondo = cantos arredondados
function Desenhar($tamanho, $arquivo, $cheio = $false) {
  $bmp = New-Object System.Drawing.Bitmap $tamanho, $tamanho
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $k = $tamanho / 512.0                  # escala do desenho de 512
  $z = if ($cheio) { 0.78 } else { 1.0 } # encolhe o desenho no maskable

  $pincelFundo = New-Object System.Drawing.SolidBrush (Cor $fundo)
  if ($cheio) {
    $g.FillRectangle($pincelFundo, 0, 0, $tamanho, $tamanho)
  } else {
    $r = 112 * $k; $d = 2 * $r; $s = $tamanho
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddArc(0, 0, $d, $d, 180, 90); $p.AddArc($s - $d, 0, $d, $d, 270, 90)
    $p.AddArc($s - $d, $s - $d, $d, $d, 0, 90); $p.AddArc(0, $s - $d, $d, $d, 90, 90); $p.CloseFigure()
    $g.FillPath($pincelFundo, $p)
  }

  $cx = 256 * $k; $cy = 256 * $k
  $raio = 150 * $k * $z
  $linha = New-Object System.Drawing.Pen (Cor '#ffffff' 46), (14 * $k * $z)
  $linha.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $linha.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pontos = @()
  for ($i = 0; $i -lt 6; $i++) {
    $ang = (-90 + 60 * $i) * [Math]::PI / 180
    $pontos += ,@(($cx + $raio * [Math]::Cos($ang)), ($cy + $raio * [Math]::Sin($ang)))
  }
  foreach ($pt in $pontos) { $g.DrawLine($linha, [float]$cx, [float]$cy, [float]$pt[0], [float]$pt[1]) }
  $rb = 44 * $k * $z
  for ($i = 0; $i -lt 6; $i++) {
    $b = New-Object System.Drawing.SolidBrush (Cor $perfis[$i])
    $g.FillEllipse($b, [float]($pontos[$i][0] - $rb), [float]($pontos[$i][1] - $rb), [float](2 * $rb), [float](2 * $rb))
  }
  $rc = 64 * $k * $z; $ri = 26 * $k * $z
  $g.FillEllipse((New-Object System.Drawing.SolidBrush (Cor $centro)), [float]($cx - $rc), [float]($cy - $rc), [float](2 * $rc), [float](2 * $rc))
  $g.FillEllipse($pincelFundo, [float]($cx - $ri), [float]($cy - $ri), [float](2 * $ri), [float](2 * $ri))

  $destino = Join-Path $raiz $arquivo
  New-Item -ItemType Directory -Force (Split-Path $destino) | Out-Null
  $bmp.Save($destino, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Output "ok: $arquivo"
}

Desenhar 192 'src\app\icone-192.png'
Desenhar 512 'src\app\icone-512.png'
Desenhar 512 'src\app\icone-maskable-512.png' $true
Desenhar 180 'src\app\apple-touch-icon.png' $true   # o iPhone arredonda sozinho: fundo até a borda
Desenhar 48  'src\app\favicon-48.png'
Desenhar 640 'docs\kits\central\avatar-telegram-640.png' $true
Desenhar 512 'docs\kits\central\icone-512.png'
