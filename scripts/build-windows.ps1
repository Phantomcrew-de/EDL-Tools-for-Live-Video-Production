<#
=============================================================================
 EDL Tool Suite – Autobuild für Windows
 Baut auf einem Windows-PC:  Windows (Setup.exe, x64 + ARM64)  und  Android (APK)

 Aufruf:   Build-Windows.cmd                       (Doppelklick)
           powershell -ExecutionPolicy Bypass -File scripts\build-windows.ps1 [Optionen]

 Optionen: -NoWindows          nur Android bauen
           -NoAndroid          nur Windows bauen
           -Arch x64|arm64     nur eine Windows-Architektur (Standard: beide)
           -SkipTests          Tests/Security-Gate überspringen (nicht empfohlen)
           -Clean              dist\, release\ (und android\) vorher löschen
           -Keystore <Pfad>    Android-Release-Keystore → signiertes Release-APK
           -KeyAlias <Alias>   Alias im Keystore (Standard: edl)
           -NewKeystore        legt einen neuen Release-Keystore an (keytool) und nutzt ihn

 Ohne Keystore entsteht ein Debug-APK (installierbar, nur zum Testen).
 Windows-Signatur: CSC_LINK / CSC_KEY_PASSWORD (Zertifikat .pfx) setzen – sonst unsigniert.
=============================================================================
#>
[CmdletBinding()]
param(
  [switch]$NoWindows,
  [switch]$NoAndroid,
  [ValidateSet('x64', 'arm64', 'both')][string]$Arch = 'both',
  [switch]$SkipTests,
  [switch]$Clean,
  [string]$Keystore,
  [string]$KeyAlias = 'edl',
  [switch]$NewKeystore
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step($t) { Write-Host "`n> $t" -ForegroundColor Cyan }
function Ok($t)   { Write-Host "OK  $t" -ForegroundColor Green }
function Warn($t) { Write-Host "!   $t" -ForegroundColor Yellow }
function Die($t)  { Write-Host "X   $t" -ForegroundColor Red; exit 1 }
function Run($exe, [string[]]$argv) {
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { Die "$exe $($argv -join ' ') ist fehlgeschlagen (Exit $LASTEXITCODE)." }
}

if ($NoWindows -and $NoAndroid) { Die 'Nichts zu bauen (-NoWindows und -NoAndroid gleichzeitig).' }
Write-Host "EDL Tool Suite · Autobuild Windows  ($Root)" -ForegroundColor White

# ------------------------------------------------------------------ Voraussetzungen
Step 'Voraussetzungen prüfen'
if ($env:OS -ne 'Windows_NT') { Die 'Dieses Skript läuft nur unter Windows. Auf dem Mac: Build-macOS.command verwenden.' }
Ok "Windows $([Environment]::OSVersion.Version) · $env:PROCESSOR_ARCHITECTURE"

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Die "Node.js fehlt. Installieren: https://nodejs.org (LTS, ≥ 22.12) oder 'winget install OpenJS.NodeJS.LTS'" }
$nv = [version](& node -p "process.versions.node")
if ($nv -lt [version]'22.12.0') { Die "Node.js ≥ 22.12 wird benötigt (gefunden: $nv). 'winget upgrade OpenJS.NodeJS.LTS'" }
Ok "Node.js $nv · npm $(& npm -v)"

if (-not $NoAndroid) {
  # JDK 21
  if (-not $env:JAVA_HOME) {
    $studioJbr = Join-Path ${env:ProgramFiles} 'Android\Android Studio\jbr'
    if (Test-Path $studioJbr) { $env:JAVA_HOME = $studioJbr }
  }
  if ($env:JAVA_HOME) { $env:Path = "$env:JAVA_HOME\bin;$env:Path" }
  $java = Get-Command java -ErrorAction SilentlyContinue
  if (-not $java) { Die "Java (JDK 21) fehlt. Android Studio installieren (enthält ein JDK) oder 'winget install Microsoft.OpenJDK.21'." }
  $jv = (& java -version 2>&1 | Select-Object -First 1).ToString()
  if ($jv -notmatch '"(2[1-9]|[3-9]\d)') { Warn "Gefundene Java-Version: $jv – empfohlen ist JDK 21." } else { Ok "Java: $jv" }

  # Android SDK
  if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT }
  if (-not $env:ANDROID_HOME) {
    $defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    if (Test-Path $defaultSdk) { $env:ANDROID_HOME = $defaultSdk }
  }
  if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
    Die "Android SDK nicht gefunden. Android Studio installieren, einmal starten (SDK-Setup) oder ANDROID_HOME setzen."
  }
  $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
  $env:Path = "$env:ANDROID_HOME\platform-tools;$env:Path"
  Ok "Android SDK: $env:ANDROID_HOME"
}

$drive = (Get-Item $Root).PSDrive
if ($drive.Free -lt 6GB) { Warn ("Nur {0:N1} GB frei – empfohlen sind ca. 6 GB." -f ($drive.Free / 1GB)) }

# ------------------------------------------------------------------ Abhängigkeiten
if ($Clean) {
  Step 'Aufräumen'
  foreach ($d in @('dist', 'release') + $(if (-not $NoAndroid) { @('android') } else { @() })) {
    if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  }
  Ok 'Build-Ordner gelöscht'
}

Step 'Abhängigkeiten installieren'
if (Test-Path 'package-lock.json') { Run 'npm' @('ci', '--no-fund') }
else {
  Warn 'Keine package-lock.json – sie wird jetzt erzeugt. Bitte danach committen (reproduzierbare Builds).'
  Run 'npm' @('install', '--no-fund')
}
Ok 'node_modules bereit'

# ------------------------------------------------------------------ Prüfen
Step 'Service Worker & SBOM erzeugen'
Run 'node' @('scripts/build-sw.mjs')
Run 'node' @('scripts/sbom-web.mjs')
if ($SkipTests) { Warn 'Tests übersprungen (-SkipTests)' }
else {
  Step 'Tests & Security-Gate'
  Run 'npm' @('test')
  Run 'node' @('scripts/check-security.mjs')
}

# ------------------------------------------------------------------ Windows
if (-not $NoWindows) {
  $archArgs = if ($Arch -eq 'both') { @('--x64', '--arm64') } else { @("--$Arch") }
  Step "Windows bauen ($($archArgs -join ' '))"
  if ($env:CSC_LINK) { Ok 'Code-Signing-Zertifikat (CSC_LINK) gefunden → signierter Build' }
  else { Warn 'Kein Zertifikat (CSC_LINK) → unsignierter Build, SmartScreen zeigt einen Hinweis.'; $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false' }
  Run 'npx' (@('--no-install', 'electron-builder', '--win', 'nsis') + $archArgs + @('--publish', 'never'))
  Ok 'Windows fertig'
}

# ------------------------------------------------------------------ Android
if (-not $NoAndroid) {
  Step 'Android-Projekt vorbereiten'
  if (-not (Test-Path 'android')) { Run 'npm' @('run', 'android:init') } else { Ok 'android\ vorhanden' }
  Run 'npm' @('run', 'android:sync')

  if ($NewKeystore) {
    $Keystore = Join-Path $Root 'release.jks'
    if (Test-Path $Keystore) { Die "$Keystore existiert bereits – nicht überschrieben. -Keystore $Keystore verwenden." }
    Step 'Neuen Release-Keystore anlegen (gut sichern, nie committen!)'
    Run 'keytool' @('-genkeypair', '-v', '-keystore', $Keystore, '-alias', $KeyAlias, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000')
  }

  if ($Keystore) {
    if (-not (Test-Path $Keystore)) { Die "Keystore nicht gefunden: $Keystore" }
    $sec = Read-Host -AsSecureString "Passwort für $Keystore"
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    $env:EDL_KEYSTORE = (Resolve-Path $Keystore).Path
    $env:EDL_KEYSTORE_PASS = $plain
    $env:EDL_KEY_ALIAS = $KeyAlias
    $env:EDL_KEY_PASS = $plain
    Step 'Signiertes Release-APK bauen'
  } else {
    Warn 'Kein Keystore angegeben → Debug-APK (zum Testen). Für ein Release: -Keystore <Pfad> oder -NewKeystore'
    Step 'Debug-APK bauen'
  }
  try { Run 'node' @('scripts/android-build.mjs') }
  finally { Remove-Item Env:EDL_KEYSTORE_PASS, Env:EDL_KEY_PASS -ErrorAction SilentlyContinue }
  Ok 'Android fertig'
}

# ------------------------------------------------------------------ Einsammeln
Step 'Artefakte einsammeln'
Run 'node' @('scripts/collect-artifacts.mjs')
Copy-Item 'sbom/edl-tool-suite.web.cdx.json' 'release/' -ErrorAction SilentlyContinue

Write-Host "`nFertig. Dateien in: $Root\release" -ForegroundColor Green
Get-ChildItem release | Format-Table Name, @{ n = 'MB'; e = { '{0:N1}' -f ($_.Length / 1MB) } } -AutoSize
if ([Environment]::UserInteractive) { Start-Process explorer.exe (Join-Path $Root 'release') }
