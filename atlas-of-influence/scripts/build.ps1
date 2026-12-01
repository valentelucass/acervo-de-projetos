param([switch]$Headless, [ValidateSet('Debug','Release')][string]$Configuration = 'Debug')
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot 'desktop-process.ps1')
$mode = if ($Headless) { 'headless' } else { 'desktop' }
$buildDirectory = Join-Path $script:AtlasBuildRoot ($mode + '-' + $Configuration.ToLowerInvariant())
if (-not $Headless) {
    Assert-AtlasDesktopNotRunning (Join-Path $buildDirectory 'bin/atlas_desktop.exe')
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    $lockHash = (Get-FileHash -LiteralPath (Join-Path $script:AtlasProjectRoot 'frontend/package-lock.json') -Algorithm SHA256).Hash
    $lockStamp = Join-Path $script:AtlasProjectRoot '.local/frontend-lock.sha256'
    $installedHash = if (Test-Path -LiteralPath $lockStamp) { (Get-Content -LiteralPath $lockStamp -Raw).Trim() } else { '' }
    if ($installedHash -ne $lockHash -or -not (Test-Path -LiteralPath (Join-Path $script:AtlasProjectRoot 'frontend/node_modules/.bin/tsc.cmd'))) {
        Invoke-AtlasChecked $npm @('--prefix', (Join-Path $script:AtlasProjectRoot 'frontend'), 'ci', '--include=dev')
        [IO.File]::WriteAllText($lockStamp, $lockHash, [Text.UTF8Encoding]::new($false))
    }
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @((Join-Path $script:AtlasProjectRoot 'tools/prepare-maps.mjs'))
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @((Join-Path $script:AtlasProjectRoot 'tools/prepare-country-catalog.mjs'))
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @((Join-Path $script:AtlasProjectRoot 'tools/prepare-reference-assets.mjs'))
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @((Join-Path $script:AtlasProjectRoot 'tools/prepare-branding.mjs'))
    Invoke-AtlasChecked (Get-Command node -ErrorAction Stop).Source @((Join-Path $script:AtlasProjectRoot 'tools/verify-assets.mjs'))
    Invoke-AtlasChecked $npm @('--prefix', (Join-Path $script:AtlasProjectRoot 'frontend'), 'run', 'build')
}
$desktop = if ($Headless) { 'OFF' } else { 'ON' }
$cmakeArguments = @('-S', $script:AtlasProjectRoot, '-B', $buildDirectory, '-G', 'Ninja',
    "-DCMAKE_BUILD_TYPE=$Configuration", "-DATLAS_BUILD_DESKTOP=$desktop", '-DBUILD_TESTING=ON',
    "-DATLAS_DOWNLOAD_CACHE=$script:AtlasDownloadCache",
    # Keep dependency subbuilds separate from caches created with logical MSIX paths.
    ('-DFETCHCONTENT_BASE_DIR=' + (Join-Path $buildDirectory 'dependencies')),
    ('-DCMAKE_MAKE_PROGRAM=' + (Join-Path $script:AtlasToolchain.ninja 'ninja.exe')),
    ('-DCMAKE_C_COMPILER=' + (Join-Path $script:AtlasToolchain.llvm 'bin/clang.exe')),
    ('-DCMAKE_CXX_COMPILER=' + (Join-Path $script:AtlasToolchain.llvm 'bin/clang++.exe')))
$cacheFile = Join-Path $buildDirectory 'CMakeCache.txt'
if (Test-Path -LiteralPath $cacheFile -PathType Leaf) {
    $cachedDirectory = Select-String -LiteralPath $cacheFile -Pattern '^CMAKE_CACHEFILE_DIR:INTERNAL=(.*)$'
    if ($cachedDirectory -and
        $cachedDirectory.Matches[0].Groups[1].Value.Replace('\', '/') -ne $buildDirectory.Replace('\', '/')) {
        Write-Host 'Atualizando o cache de compilacao para os caminhos fisicos das ferramentas...'
        $cmakeArguments += '--fresh'
    }
}
Invoke-AtlasChecked $script:AtlasCMake $cmakeArguments
Invoke-AtlasChecked $script:AtlasCMake @('--build', $buildDirectory, '--parallel', '8')
Write-Host "Build ready: $buildDirectory"
