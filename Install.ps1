# Copies the game onto this computer and adds Start menu shortcuts.
param(
  [string]$Source = $PSScriptRoot,
  [string]$Destination = (Join-Path $env:LOCALAPPDATA "Fourier Pictionary"),
  [switch]$NoShortcut,
  [switch]$NoLaunch
)

$ErrorActionPreference = "Stop"
$names = @(
  "Play.html",
  "Add.html",
  "Build.html",
  "Animate.html",
  "Play.bat",
  "Install.ps1",
  "Uninstall.ps1",
  "README.md",
  "START HERE.txt",
  "CREDITS.md",
  "LICENSE",
  "resources\pool.js",
  "resources\pack.js",
  "resources\engine.js",
  "resources\circles.js"
)

New-Item -ItemType Directory -Force -Path $Destination | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Destination "resources") | Out-Null

$sourceFull = [IO.Path]::GetFullPath($Source)
$destFull = [IO.Path]::GetFullPath($Destination)
foreach ($name in $names) {
  $from = Join-Path $sourceFull $name
  $to = Join-Path $destFull $name
  if (-not (Test-Path -LiteralPath $from)) {
    throw "Missing $from"
  }
  if ($from -ne $to) {
    Copy-Item -LiteralPath $from -Destination $to -Force
  }
}

if (-not $NoShortcut) {
  $programs = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
  $shell = New-Object -ComObject WScript.Shell
  $play = $shell.CreateShortcut((Join-Path $programs "Fourier Pictionary.lnk"))
  $play.TargetPath = Join-Path $destFull "Play.bat"
  $play.WorkingDirectory = $destFull
  $play.WindowStyle = 7
  $play.Description = "Fourier Pictionary"
  $play.Save()

  $remove = $shell.CreateShortcut((Join-Path $programs "Uninstall Fourier Pictionary.lnk"))
  $remove.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $remove.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $destFull "Uninstall.ps1")`""
  $remove.WorkingDirectory = $destFull
  $remove.WindowStyle = 7
  $remove.Description = "Remove Fourier Pictionary"
  $remove.Save()
}

Write-Output "Installed to $destFull"
if (-not $NoLaunch) {
  Start-Process -FilePath (Join-Path $destFull "Play.bat") -WorkingDirectory $destFull
}
