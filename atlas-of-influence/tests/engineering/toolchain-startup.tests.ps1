$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
. (Join-Path $projectRoot 'scripts/toolchain.ps1')
$fixtureRoot = Join-Path $projectRoot ('work/toolchain-startup-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path (Join-Path $fixtureRoot 'scripts') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $fixtureRoot '.local') -Force | Out-Null
foreach ($name in @('common.ps1', 'toolchain.ps1')) {
    Copy-Item -LiteralPath (Join-Path $projectRoot ('scripts/' + $name)) -Destination (Join-Path $fixtureRoot ('scripts/' + $name))
}
$bootstrapStub = @'
$fixture = Split-Path $PSScriptRoot -Parent
if (Test-Path -LiteralPath (Join-Path $fixture '.local/fail-bootstrap')) { throw 'Fixture bootstrap failed.' }
$counter = Join-Path $fixture '.local/bootstrap-count'
$count = if (Test-Path -LiteralPath $counter) { [int](Get-Content -LiteralPath $counter -Raw) } else { 0 }
[IO.File]::WriteAllText($counter, [string]($count + 1))
$configuration = @{}
foreach ($package in (Get-AtlasToolchainPackages)) {
    $directory = Join-Path $fixture ('tools/' + $package.Name)
    foreach ($relativePath in $package.RequiredFiles) {
        $file = Join-Path $directory $relativePath
        New-Item -ItemType Directory -Path (Split-Path $file -Parent) -Force | Out-Null
        [IO.File]::WriteAllText($file, 'fixture')
    }
    $configuration[$package.Name] = $directory
}
$configuration.buildRoot = Join-Path $fixture 'build'
Write-AtlasToolchainConfiguration (Join-Path $fixture '.local/toolchain.json') $configuration
'@
[IO.File]::WriteAllText((Join-Path $fixtureRoot 'scripts/bootstrap.ps1'), $bootstrapStub)
$configurationFile = Join-Path $fixtureRoot '.local/toolchain.json'
$counterFile = Join-Path $fixtureRoot '.local/bootstrap-count'
$script:passed = 0
function Assert-Startup {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
    $script:passed++
    Write-Host ('PASS: ' + $Message)
}
function Invoke-FixtureStartup {
    $originalPath = $env:PATH
    try {
        . (Join-Path $fixtureRoot 'scripts/common.ps1')
        return $script:AtlasToolchain
    } finally { $env:PATH = $originalPath }
}

$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '1') 'Missing configuration is repaired before startup continues.'
Assert-Startup ($configuration.buildRoot -eq (Resolve-AtlasPhysicalDirectory (Join-Path $fixtureRoot 'build'))) 'Build root is persisted as an existing physical directory.'

[IO.File]::WriteAllText($configurationFile, '{invalid json')
$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '2') 'Malformed configuration is repaired and reread.'

$missingCmake = Join-Path $configuration.cmake 'bin/cmake.exe'
Remove-Item -LiteralPath $missingCmake
$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '3' -and (Test-Path -LiteralPath $missingCmake -PathType Leaf)) 'Existing configuration with missing CMake is repaired.'

$missingCTest = Join-Path $configuration.cmake 'bin/ctest.exe'
Remove-Item -LiteralPath $missingCTest
$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '4' -and (Test-Path -LiteralPath $missingCTest -PathType Leaf)) 'Missing CTest also makes the installation incomplete.'

$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '4') 'Healthy legacy tools without markers do not cause downloads or extraction.'

$configuration.llvm = @('invalid', 'path')
Write-AtlasToolchainConfiguration $configurationFile $configuration
$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '5') 'Invalid toolchain field types trigger repair.'

$cmakePackage = (Get-AtlasToolchainPackages | Where-Object Name -eq 'cmake')
$marker = Join-Path $configuration.cmake '.atlas-verified'
[IO.File]::WriteAllText($marker, '')
Assert-Startup (-not (Test-AtlasToolchainInstallation $cmakePackage $configuration.cmake -RequireMarker)) 'Bootstrap rejects an empty marker without throwing.'
[IO.File]::WriteAllText($marker, 'wrong-hash')
Assert-Startup (-not (Test-AtlasToolchainInstallation $cmakePackage $configuration.cmake -RequireMarker)) 'Bootstrap rejects a marker with the wrong archive hash.'
[IO.File]::WriteAllText($marker, $cmakePackage.Sha256)
Assert-Startup (Test-AtlasToolchainInstallation $cmakePackage $configuration.cmake -RequireMarker) 'Bootstrap accepts a complete installation with the pinned marker.'

$missingDirectoryFailed = $false
try { Resolve-AtlasPhysicalDirectory (Join-Path $fixtureRoot 'does-not-exist') | Out-Null } catch { $missingDirectoryFailed = $true }
Assert-Startup ($missingDirectoryFailed -and -not (Test-Path -LiteralPath (Join-Path $fixtureRoot 'does-not-exist'))) 'Resolving a missing directory fails without creating it.'

$unicodeRoot = Join-Path $fixtureRoot ('paths with spaces Jo' + [char]0x00e3 + 'o')
foreach ($package in (Get-AtlasToolchainPackages)) {
    $directory = Join-Path $unicodeRoot $package.Name
    foreach ($relativePath in $package.RequiredFiles) {
        $file = Join-Path $directory $relativePath
        New-Item -ItemType Directory -Path (Split-Path $file -Parent) -Force | Out-Null
        [IO.File]::WriteAllText($file, 'fixture')
    }
    $configuration.($package.Name) = $directory
}
$configuration.buildRoot = Join-Path $unicodeRoot 'build'
Write-AtlasToolchainConfiguration $configurationFile $configuration
$configuration = Invoke-FixtureStartup
Assert-Startup ((Get-Content -LiteralPath $counterFile -Raw) -eq '5' -and $configuration.llvm -eq (Resolve-AtlasPhysicalDirectory (Join-Path $unicodeRoot 'llvm'))) 'UTF-8 paths with spaces and Unicode roundtrip without a repair loop.'

Remove-Item -LiteralPath (Join-Path $configuration.cmake 'bin/cmake.exe')
[IO.File]::WriteAllText((Join-Path $fixtureRoot '.local/fail-bootstrap'), 'fixture')
$repairFailed = $false
try { Invoke-FixtureStartup | Out-Null } catch { $repairFailed = $_.Exception.Message -like '*Fixture bootstrap failed*' }
Assert-Startup $repairFailed 'A failed repair stops startup instead of using the incomplete toolchain.'
Write-Host ("Startup checks passed: $script:passed. Fixtures preserved at $fixtureRoot")
