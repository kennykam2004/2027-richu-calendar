Add-Type -AssemblyName System.Drawing

$tmpDir = "C:\Users\User\.gemini\antigravity\brain\b2cc8489-8970-47ff-8cbd-9642498750de\scratch\bg_build"
$outDir = (Resolve-Path "assets\backgrounds").Path

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 84L)

$bmps = Get-ChildItem -Path $tmpDir -Filter "day-*.bmp" | Sort-Object Name
$count = 0
foreach ($f in $bmps) {
  $jpgName = [System.IO.Path]::GetFileNameWithoutExtension($f.Name) + ".jpg"
  $outPath = Join-Path $outDir $jpgName
  $bmp = New-Object System.Drawing.Bitmap($f.FullName)
  $bmp.Save($outPath, $jpegCodec, $encParams)
  $bmp.Dispose()
  Remove-Item $f.FullName -Force
  $count++
}

# Clean up temporary raw RGB files
Remove-Item (Join-Path $tmpDir "*.rgb") -Force -ErrorAction SilentlyContinue
Write-Host "Converted $count JPEG backgrounds to $outDir"
