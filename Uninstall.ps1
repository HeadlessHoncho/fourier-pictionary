# Removes the installed copy and its Start menu shortcuts.
$ErrorActionPreference = "Stop"
$installed = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA "Fourier Pictionary"))
$programs = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
foreach ($name in @("Fourier Pictionary.lnk", "Uninstall Fourier Pictionary.lnk")) {
  $link = Join-Path $programs $name
  if (Test-Path -LiteralPath $link) {
    Remove-Item -LiteralPath $link -Force
  }
}
if (Test-Path -LiteralPath $installed) {
  Remove-Item -LiteralPath $installed -Recurse -Force
  Write-Output "Removed $installed"
} else {
  Write-Output "No installed copy was found."
}
