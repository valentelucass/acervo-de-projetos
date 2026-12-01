param([switch]$Headless)
. (Join-Path $PSScriptRoot 'common.ps1')
& (Join-Path $script:AtlasProjectRoot 'tests/engineering/toolchain-startup.tests.ps1')
& (Join-Path $script:AtlasProjectRoot 'tests/engineering/desktop-launcher.tests.ps1')
& (Join-Path $PSScriptRoot 'build.ps1') -Headless:$Headless
$mode = if ($Headless) { 'headless' } else { 'desktop' }
$buildDirectory = Join-Path $script:AtlasBuildRoot ($mode + '-debug')
Invoke-AtlasChecked $script:AtlasCTest @('--test-dir', $buildDirectory, '--output-on-failure')
if (-not $Headless) {
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @('--test', (Join-Path $script:AtlasProjectRoot 'tools/prepare-brazil-regions.test.mjs'))
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @('--test', (Join-Path $script:AtlasProjectRoot 'tools/prepare-reference-data.test.mjs'))
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    Invoke-AtlasChecked $npm @('--prefix', (Join-Path $script:AtlasProjectRoot 'frontend'), 'run', 'test')
    Invoke-AtlasChecked $npm @('--prefix', (Join-Path $script:AtlasProjectRoot 'frontend'), 'run', 'lint')
}
