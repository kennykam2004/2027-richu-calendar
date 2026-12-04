Add-Type -AssemblyName System.Drawing

$tmpDir = "C:\Users\User\.gemini\antigravity\brain\b2cc8489-8970-47ff-8cbd-9642498750de\scratch\bg_build"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

function Export-RawRgb($srcPath, $outPath, $w, $h) {
  $srcImg = [System.Drawing.Image]::FromFile($srcPath)
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($srcImg, 0, 0, $w, $h)
  $g.Dispose()
  $srcImg.Dispose()

  $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $stride = $data.Stride
  $bytes = New-Object byte[] ($stride * $h)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data)
  $bmp.Dispose()

  $rgb = New-Object byte[] ($w * $h * 3)
  for ($y = 0; $y -lt $h; $y++) {
    $srcRow = $y * $stride
    $dstRow = $y * $w * 3
    for ($x = 0; $x -lt $w; $x++) {
      # Format24bppRgb is BGR in memory
      $rgb[$dstRow + $x * 3]     = $bytes[$srcRow + $x * 3 + 2]
      $rgb[$dstRow + $x * 3 + 1] = $bytes[$srcRow + $x * 3 + 1]
      $rgb[$dstRow + $x * 3 + 2] = $bytes[$srcRow + $x * 3]
    }
  }
  [System.IO.File]::WriteAllBytes($outPath, $rgb)
  Write-Host "Exported raw RGB: $outPath"
}

Export-RawRgb (Resolve-Path "assets\backgrounds\bg-twilight-lake.jpg").Path (Join-Path $tmpDir "lake.rgb") 720 960
Export-RawRgb (Resolve-Path "assets\backgrounds\bg-midnight-moon.jpg").Path (Join-Path $tmpDir "moon.rgb") 720 960
Export-RawRgb (Resolve-Path "assets\backgrounds\bg-morning-mist.jpg").Path (Join-Path $tmpDir "mist.rgb") 720 960
