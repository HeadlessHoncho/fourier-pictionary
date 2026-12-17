# Runs from the setup program. Unpacks the game, then installs it.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = Join-Path $PSScriptRoot "game.zip"
$temp = Join-Path $env:TEMP ("fourier-pictionary-setup-" + [guid]::NewGuid().ToString("n"))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $temp)
  & (Join-Path $temp "Install.ps1") -Source $temp
} finally {
  if (Test-Path -LiteralPath $temp) {
    Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
