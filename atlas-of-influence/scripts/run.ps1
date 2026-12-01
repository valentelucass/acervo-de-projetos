param([switch]$Rebuild, [switch]$NoBuild, [switch]$Smoke)
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot 'desktop-process.ps1')
$executable = Join-Path $script:AtlasBuildRoot 'desktop-debug/bin/atlas_desktop.exe'
$needsBuild = -not $NoBuild -or $Rebuild -or -not (Test-Path -LiteralPath $executable -PathType Leaf)
if ($Rebuild -or ($Smoke -and $needsBuild)) {
    Assert-AtlasDesktopNotRunning $executable
} elseif (-not $Smoke) {
    foreach ($running in @(Get-AtlasDesktopProcesses $executable)) {
        if (Show-AtlasDesktopWindow $running) {
            Write-Host 'O Atlas of Influence ja esta aberto. Reutilizando a janela existente.'
            return
        }
    }
}
if ($needsBuild) {
    & (Join-Path $PSScriptRoot 'build.ps1')
}
Push-Location $script:AtlasProjectRoot
try {
    $gameArguments = if ($Smoke) { @('--smoke') } else { @() }
    $launchOptions = @{
        FilePath = $executable
        WorkingDirectory = $script:AtlasProjectRoot
        Wait = $true
        PassThru = $true
    }
    if ($gameArguments.Count -gt 0) { $launchOptions.ArgumentList = $gameArguments }
    $gameProcess = Start-Process @launchOptions
    if ($gameProcess.ExitCode -ne 0) {
        throw "Atlas of Influence failed with exit code $($gameProcess.ExitCode)"
    }
} finally { Pop-Location }
