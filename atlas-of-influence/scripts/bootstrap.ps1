param([string]$ToolsDirectory = (Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/toolchains'))
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'toolchain.ps1')
$packages = Get-AtlasToolchainPackages
New-Item -ItemType Directory -Path $ToolsDirectory -Force | Out-Null
$ToolsDirectory = Resolve-AtlasPhysicalDirectory $ToolsDirectory
$cacheDirectory = Join-Path $ToolsDirectory 'downloads'
New-Item -ItemType Directory -Path $cacheDirectory -Force | Out-Null
$resolved = @{}
foreach ($package in $packages) {
    $installDirectory = Join-Path $ToolsDirectory $package.Folder
    $installationMarker = Join-Path $installDirectory '.atlas-verified'
    if (-not (Test-AtlasToolchainInstallation $package $installDirectory -RequireMarker)) {
        $archive = Join-Path $cacheDirectory $package.File
        if ((Test-Path -LiteralPath $archive) -and
            (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $package.Sha256) {
            $invalidArchive = $archive + '.invalid-' + [Guid]::NewGuid().ToString('N')
            Move-Item -LiteralPath $archive -Destination $invalidArchive
            Write-Host ('Invalid cached download preserved: ' + $invalidArchive)
        }
        if (-not (Test-Path -LiteralPath $archive)) {
            Write-Host ('Downloading {0} {1}...' -f $package.Name, $package.Version)
            $partialArchive = $archive + '.partial'
            Invoke-WebRequest -Uri $package.Url -OutFile $partialArchive -UseBasicParsing
            if ((Get-FileHash -LiteralPath $partialArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $package.Sha256) {
                throw ('Checksum mismatch: {0}. The partial archive was preserved for inspection.' -f $partialArchive)
            }
            Move-Item -LiteralPath $partialArchive -Destination $archive
        }
        if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $package.Sha256) {
            throw ('Checksum mismatch: {0}. The archive was preserved for inspection.' -f $archive)
        }
        Write-Host ('Extracting {0}...' -f $package.Name)
        if ($package.Name -eq 'ninja') {
            Expand-Archive -LiteralPath $archive -DestinationPath $installDirectory -Force
        } else {
            Expand-Archive -LiteralPath $archive -DestinationPath $ToolsDirectory -Force
        }
        if (-not (Test-AtlasToolchainInstallation $package $installDirectory)) { throw "Incomplete extraction: $installDirectory" }
        [IO.File]::WriteAllText($installationMarker, $package.Sha256, [Text.UTF8Encoding]::new($false))
    }
    $resolved[$package.Name] = Resolve-AtlasPhysicalDirectory $installDirectory
}
$buildRoot = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/build/atlas-of-influence'
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
$resolved.buildRoot = Resolve-AtlasPhysicalDirectory $buildRoot
Write-AtlasToolchainConfiguration (Join-Path $projectRoot '.local/toolchain.json') $resolved
Write-Host 'Portable tools ready. No global PATH or registry changes were made.'
