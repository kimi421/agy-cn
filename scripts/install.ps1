[CmdletBinding()]
param(
    [switch]$Restore,
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity'),
    [string]$UserDataDir = (Join-Path $env:APPDATA 'Antigravity'),
    [string]$BuildDir
)
$ErrorActionPreference = 'Stop'
$InstallDir = [IO.Path]::GetFullPath($InstallDir)
$UserDataDir = [IO.Path]::GetFullPath($UserDataDir)
if (-not $BuildDir) {
    $version = (Get-Item -LiteralPath (Join-Path $InstallDir 'Antigravity.exe')).VersionInfo.FileVersion
    if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Could not identify the installed Antigravity version.' }
    $BuildDir = Join-Path (Split-Path -Parent $PSScriptRoot) "releases\$version"
}
$BuildDir = [IO.Path]::GetFullPath($BuildDir)
$targetAsar = Join-Path $InstallDir 'resources\app.asar'
$targetUi = Join-Path $UserDataDir 'zh_cn_ui_main.js'
$statePath = Join-Path $BuildDir 'install-state.json'
$manifestPath = Join-Path $BuildDir 'patch-manifest.json'
if (-not (Test-Path -LiteralPath $manifestPath)) {
    throw "No patch manifest for this installation: $manifestPath"
}
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
function Get-Sha256([string]$File) {
    $stream = [IO.File]::OpenRead($File)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $algorithm.Dispose(); $stream.Dispose() }
}
function Assert-Hash([string]$File, [string]$Expected) {
    if ((Get-Sha256 $File) -ine $Expected) {
        throw "File fingerprint mismatch: $File"
    }
}
function Assert-Closed {
    $appExe = Join-Path $InstallDir 'Antigravity.exe'
    $serverExe = Join-Path $InstallDir 'resources\bin\language_server.exe'
    $server = Get-Process -Name language_server -ErrorAction SilentlyContinue | Where-Object Path -ieq $serverExe
    if ($server) { throw 'Save your work and fully exit Antigravity, including its tray icon, before continuing.' }
    $exe = [regex]::Escape($appExe)
    $sidecarLoader = '^\s*(?:"' + $exe + '"|' + $exe + ')\s+--import(?:=|\s+)"?file:///[^\s"]*/sidecar_sdk/[^\s"]*register_loader\.js"?(?:\s|$)'
    $running = @(Get-Process -Name Antigravity -ErrorAction SilentlyContinue | Where-Object {
        if ($_.Path -ine $appExe) { return $false }
        if ($_.MainWindowHandle -ne 0) { return $true }
        # The Sidecar SDK runs Node through Antigravity.exe and can outlive the desktop.
        # Treat an unrecognized or unreadable process as a running desktop client.
        $commandLine = (Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$($_.Id)" -ErrorAction SilentlyContinue).CommandLine
        return $commandLine -notmatch $sidecarLoader
    })
    if ($running.Count) { throw 'Save your work and fully exit Antigravity, including its tray icon, before continuing.' }
}
function Restore-Backup($State) {
    Copy-Item -LiteralPath (Join-Path $State.backupDirectory 'app.asar') -Destination $targetAsar -Force
    if ($State.previousUiExisted) {
        Copy-Item -LiteralPath (Join-Path $State.backupDirectory 'zh_cn_ui_main.js') -Destination $targetUi -Force
    } elseif (Test-Path -LiteralPath $targetUi) {
        Remove-Item -LiteralPath $targetUi -Force
    }
}
if ($Restore) {
    $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($state.installDir -ine $InstallDir -or $state.userDataDir -ine $UserDataDir) {
        throw 'InstallDir and UserDataDir must match the recorded installation.'
    }
    Assert-Hash $targetAsar $manifest.patchedAsarSha256
    Assert-Hash (Join-Path $state.backupDirectory 'app.asar') $manifest.originalAsarSha256
    if ($state.previousUiExisted) {
        Assert-Hash (Join-Path $state.backupDirectory 'zh_cn_ui_main.js') $state.previousUiSha256
    }
    Assert-Closed
    Restore-Backup $state
    Assert-Hash $targetAsar $manifest.originalAsarSha256
    Write-Host 'Original files restored. You may reopen Antigravity.'
    exit 0
}
Assert-Hash (Join-Path $BuildDir 'app.asar') $manifest.patchedAsarSha256
Assert-Hash (Join-Path $BuildDir 'zh_cn_ui_main.js') $manifest.translatedUiSha256
Assert-Hash (Join-Path $InstallDir 'resources\bin\language_server.exe') $manifest.languageServerSha256
$currentHash = Get-Sha256 $targetAsar
if ($currentHash -ieq $manifest.patchedAsarSha256) {
    Assert-Hash $targetUi $manifest.translatedUiSha256
    if (-not (Test-Path -LiteralPath $statePath)) { throw 'Already patched, but no backup record exists in this build directory.' }
    Write-Host 'This exact patch is already installed.'
    exit 0
}
Assert-Hash $targetAsar $manifest.originalAsarSha256
Assert-Closed
if (Test-Path -LiteralPath $statePath) {
    $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($state.installDir -ine $InstallDir -or $state.userDataDir -ine $UserDataDir) { throw 'The backup belongs to another installation.' }
    Assert-Hash (Join-Path $state.backupDirectory 'app.asar') $manifest.originalAsarSha256
    if ($state.previousUiExisted) { Assert-Hash (Join-Path $state.backupDirectory 'zh_cn_ui_main.js') $state.previousUiSha256 }
} else {
    $backupDirectory = Join-Path $BuildDir ('backup-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $backupDirectory | Out-Null
    Copy-Item -LiteralPath $targetAsar -Destination (Join-Path $backupDirectory 'app.asar')
    $previousUiExisted = Test-Path -LiteralPath $targetUi
    $previousUiSha256 = $null
    if ($previousUiExisted) {
        Copy-Item -LiteralPath $targetUi -Destination (Join-Path $backupDirectory 'zh_cn_ui_main.js')
        $previousUiSha256 = Get-Sha256 $targetUi
    }
    $state = [pscustomobject]@{
        installDir = $InstallDir; userDataDir = $UserDataDir; backupDirectory = $backupDirectory
        previousUiExisted = $previousUiExisted; previousUiSha256 = $previousUiSha256
    }
    $state | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
}
try {
    New-Item -ItemType Directory -Path $UserDataDir -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $BuildDir 'zh_cn_ui_main.js') -Destination $targetUi -Force
    Copy-Item -LiteralPath (Join-Path $BuildDir 'app.asar') -Destination $targetAsar -Force
    Assert-Hash $targetAsar $manifest.patchedAsarSha256
    Assert-Hash $targetUi $manifest.translatedUiSha256
} catch {
    Restore-Backup $state
    throw
}
Write-Host 'Chinese localization installed. You may reopen Antigravity.'
Write-Host "Backup: $($state.backupDirectory)"
