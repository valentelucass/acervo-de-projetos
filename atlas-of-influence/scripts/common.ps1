$ErrorActionPreference = 'Stop'
$script:AtlasProjectRoot = Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'toolchain.ps1')
$toolchainFile = Join-Path $script:AtlasProjectRoot '.local/toolchain.json'

function Read-AtlasReadyToolchain {
    if (-not (Test-Path -LiteralPath $toolchainFile -PathType Leaf)) { return $null }
    try {
        $configuration = Get-Content -LiteralPath $toolchainFile -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($package in (Get-AtlasToolchainPackages)) {
            $directory = $configuration.($package.Name)
            if ($directory -isnot [string] -or -not (Test-AtlasToolchainInstallation $package $directory)) { return $null }
            $physicalDirectory = Resolve-AtlasPhysicalDirectory $directory
            if (-not (Test-AtlasToolchainInstallation $package $physicalDirectory)) { return $null }
        }
        return $configuration
    } catch { return $null }
}

$script:AtlasToolchain = Read-AtlasReadyToolchain
if ($null -eq $script:AtlasToolchain) {
    Write-Host 'Conferindo e reparando as ferramentas locais do Atlas...'
    & (Join-Path $PSScriptRoot 'bootstrap.ps1')
    $script:AtlasToolchain = Read-AtlasReadyToolchain
    if ($null -eq $script:AtlasToolchain) {
        throw 'As ferramentas do Atlas continuam incompletas depois do reparo. Confira o erro de bootstrap acima.'
    }
}

# Migrate existing configurations without downloading/reextracting healthy tools.
$resolved = @{}
$configurationChanged = $false
foreach ($package in (Get-AtlasToolchainPackages)) {
    $directory = $script:AtlasToolchain.($package.Name)
    $resolved[$package.Name] = Resolve-AtlasPhysicalDirectory $directory
    if ($resolved[$package.Name] -ne $directory) { $configurationChanged = $true }
}
$buildRoot = $script:AtlasToolchain.buildRoot
if ($buildRoot -isnot [string] -or [string]::IsNullOrWhiteSpace($buildRoot)) {
    $buildRoot = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/build/atlas-of-influence'
}
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
$resolved.buildRoot = Resolve-AtlasPhysicalDirectory $buildRoot
if ($resolved.buildRoot -ne $script:AtlasToolchain.buildRoot) { $configurationChanged = $true }
if ($configurationChanged) {
    Write-AtlasToolchainConfiguration $toolchainFile $resolved
}
$script:AtlasToolchain = [pscustomobject]$resolved
$env:PATH = (Join-Path $script:AtlasToolchain.llvm 'bin') + [IO.Path]::PathSeparator +
    (Join-Path $script:AtlasToolchain.cmake 'bin') + [IO.Path]::PathSeparator +
    $script:AtlasToolchain.ninja + [IO.Path]::PathSeparator + $env:PATH
$script:AtlasCMake = Join-Path $script:AtlasToolchain.cmake 'bin/cmake.exe'
$script:AtlasCTest = Join-Path $script:AtlasToolchain.cmake 'bin/ctest.exe'
$script:AtlasBuildRoot = $script:AtlasToolchain.buildRoot
$script:AtlasDownloadCache = Join-Path (Split-Path $script:AtlasToolchain.llvm -Parent) 'downloads'

function Invoke-AtlasChecked {
    param([string]$Executable, [string[]]$Arguments = @())
    if (-not (Test-Path -LiteralPath $Executable -PathType Leaf)) {
        throw "Ferramenta nao encontrada: $Executable. Execute novamente iniciar-atlas-of-influence.bat para reparar a instalacao local."
    }
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE" }
}
