# Builds the zip and the Windows setup program for one release.
param(
  [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$stage = Join-Path $dist "stage"
if (Test-Path $dist) { Remove-Item -LiteralPath $dist -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stage "resources") | Out-Null

$names = @(
  "Play.html", "Add.html", "Build.html", "Animate.html",
  "Play.bat", "Install.ps1", "Uninstall.ps1",
  "README.md", "START HERE.txt", "CREDITS.md", "LICENSE",
  "resources\pool.js", "resources\pack.js", "resources\engine.js", "resources\circles.js"
)
foreach ($name in $names) {
  Copy-Item -LiteralPath (Join-Path $root $name) -Destination (Join-Path $stage $name) -Force
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath = Join-Path $dist "FourierPictionary-$Version.zip"
$zip = [IO.Compression.ZipFile]::Open($zipPath, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($name in $names) {
    $entry = $name.Replace("\", "/")
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $stage $name), $entry) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$setupDir = Join-Path $dist "setup-src"
New-Item -ItemType Directory -Force -Path $setupDir | Out-Null
Copy-Item -LiteralPath $zipPath -Destination (Join-Path $setupDir "game.zip") -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot "setup.ps1") -Destination (Join-Path $setupDir "setup.ps1") -Force

$setupExe = Join-Path $dist "FourierPictionary-Setup.exe"
$sed = Join-Path $dist "setup.sed"
@"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=Install Fourier Pictionary?
DisplayLicense=
FinishMessage=Fourier Pictionary is installed.
TargetName=$setupExe
FriendlyName=Fourier Pictionary
AppLaunched=powershell.exe -NoProfile -ExecutionPolicy Bypass -File setup.ps1
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
SourceFiles=SourceFiles
[SourceFiles]
SourceFiles0=$setupDir
[SourceFiles0]
%FILE0%=
%FILE1%=
[Strings]
FILE0="game.zip"
FILE1="setup.ps1"
"@ | Set-Content -LiteralPath $sed -Encoding ASCII

$iexpress = Join-Path $env:SystemRoot "System32\iexpress.exe"
$proc = Start-Process -FilePath $iexpress -ArgumentList @("/N", $sed) -Wait -PassThru -WindowStyle Hidden
if ($proc.ExitCode -ne 0) { throw "IExpress exited $($proc.ExitCode)" }
if (-not (Test-Path -LiteralPath $setupExe)) { throw "Setup program was not written." }
Write-Output $zipPath
Write-Output $setupExe
