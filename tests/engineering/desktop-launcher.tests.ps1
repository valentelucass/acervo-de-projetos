$ErrorActionPreference = 'Stop'

# Run in a child scope: every process/window mock disappears when the test ends.
& {
    $projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
    foreach ($name in @('run.ps1', 'build.ps1', 'desktop-process.ps1')) {
        if (-not (Test-Path -LiteralPath (Join-Path $projectRoot ('scripts/' + $name)) -PathType Leaf)) {
            throw "Script necessario para o teste: scripts/$name"
        }
    }
    $fixtureRoot = Join-Path $projectRoot ('work/desktop-launcher-' + [Guid]::NewGuid().ToString('N'))
    $previousStateVariable = Get-Variable -Name AtlasDesktopLauncherTestState -Scope Global -ErrorAction SilentlyContinue
    $hadPreviousState = $null -ne $previousStateVariable
    $previousState = if ($hadPreviousState) { $previousStateVariable.Value } else { $null }
    $previousExitCodeVariable = Get-Variable -Name LASTEXITCODE -Scope Global -ErrorAction SilentlyContinue
    $hadPreviousExitCode = $null -ne $previousExitCodeVariable
    $previousExitCode = if ($hadPreviousExitCode) { $previousExitCodeVariable.Value } else { $null }
    $script:launcherChecks = 0

    function Assert-Launcher {
        param([bool]$Condition, [string]$Message)
        if (-not $Condition) { throw $Message }
        $script:launcherChecks++
        Write-Host ('PASS: ' + $Message)
    }

    function New-LauncherState {
        [pscustomobject]@{
            Processes = @()
            Events = [Collections.Generic.List[object]]::new()
            ShowResults = @{}
            ShowDefault = $true
            StartExitCode = 0
            ExpectedExecutable = ''
        }
    }

    function New-FakeDesktop {
        param([string]$Path, [int]$Identifier = 41001)
        $fake = [pscustomobject]@{
            Id = $Identifier
            Path = $Path
            ProcessName = 'atlas_desktop'
            MainWindowHandle = [IntPtr]::Zero
            HasExited = $false
            RefreshCount = 0
        }
        $fake | Add-Member -MemberType ScriptMethod -Name Refresh -Value { $this.RefreshCount++ }
        return $fake
    }

    # Never query, launch, close, or wait for a real process in this suite.
    function Get-Process {
        [CmdletBinding()]
        param([Parameter(Position=0)][string[]]$Name)
        if (@($Name).Count -ne 1 -or $Name[0] -ne 'atlas_desktop') {
            throw 'Consulta inesperada de processo no teste isolado.'
        }
        $global:AtlasDesktopLauncherTestState.Processes
    }

    function Start-Process {
        [CmdletBinding()]
        param([string]$FilePath, [string]$WorkingDirectory, [switch]$Wait,
            [switch]$PassThru, [string[]]$ArgumentList = @())
        $state = $global:AtlasDesktopLauncherTestState
        if (-not [string]::Equals([IO.Path]::GetFullPath($FilePath),
                [IO.Path]::GetFullPath($state.ExpectedExecutable), [StringComparison]::OrdinalIgnoreCase)) {
            throw 'O teste recusou iniciar um caminho diferente do executavel da fixture.'
        }
        $state.Events.Add([pscustomobject]@{
            Kind = 'launch'; Executable = $FilePath; WorkingDirectory = $WorkingDirectory
            Arguments = @($ArgumentList); Wait = [bool]$Wait; PassThru = [bool]$PassThru
        })
        [pscustomobject]@{ ExitCode = $state.StartExitCode }
    }

    function Stop-Process {
        [CmdletBinding()]
        param([object]$Id, [object]$Name, [switch]$Force)
        $global:AtlasDesktopLauncherTestState.Events.Add([pscustomobject]@{ Kind = 'forbidden-stop' })
        throw 'O teste proibe encerrar qualquer processo.'
    }

    function Get-Command {
        [CmdletBinding()]
        param([Parameter(Position=0)][string[]]$Name)
        $global:AtlasDesktopLauncherTestState.Events.Add([pscustomobject]@{
            Kind = 'frontend-boundary'; Command = (@($Name) -join ',')
        })
        # The real build reaches this only after its running-desktop guard.
        # Do not let a successful guard test execute npm, Node, or a compiler.
        throw 'ATLAS_TEST_FRONTEND_BOUNDARY'
    }

    $commonStub = @'
$script:AtlasProjectRoot = Split-Path $PSScriptRoot -Parent
$script:AtlasBuildRoot = Join-Path $script:AtlasProjectRoot 'build'
$script:AtlasDownloadCache = Join-Path $script:AtlasProjectRoot 'downloads'
$script:AtlasCMake = Join-Path $script:AtlasProjectRoot 'tools/cmake.exe'
$script:AtlasToolchain = [pscustomobject]@{
    llvm = (Join-Path $script:AtlasProjectRoot 'tools/llvm')
    ninja = (Join-Path $script:AtlasProjectRoot 'tools/ninja')
}
function Invoke-AtlasChecked {
    param([string]$Executable, [string[]]$Arguments = @())
    $global:AtlasDesktopLauncherTestState.Events.Add([pscustomobject]@{
        Kind = 'checked-command'; Executable = $Executable; Arguments = @($Arguments)
    })
}
'@

    $buildStub = @'
$fixture = Split-Path $PSScriptRoot -Parent
$global:AtlasDesktopLauncherTestState.Events.Add([pscustomobject]@{ Kind = 'build' })
$binary = Join-Path $fixture 'build/desktop-debug/bin/atlas_desktop.exe'
[IO.Directory]::CreateDirectory((Split-Path $binary -Parent)) | Out-Null
[IO.File]::WriteAllText($binary, 'fixture executable; never executed')
'@

    $showStub = @'

# Override only presentation; process matching and the build guard stay real.
function Show-AtlasDesktopWindow {
    param($Process)
    $state = $global:AtlasDesktopLauncherTestState
    $shown = if ($state.ShowResults.ContainsKey([int]$Process.Id)) {
        [bool]$state.ShowResults[[int]$Process.Id]
    } else { [bool]$state.ShowDefault }
    $state.Events.Add([pscustomobject]@{ Kind = 'show'; ProcessId = $Process.Id; Reused = $shown })
    if (-not $shown) {
        # The process ended after enumeration. Later checks must not see it alive.
        $state.Processes = @($state.Processes | Where-Object { $_.Id -ne $Process.Id })
    }
    return $shown
}
'@

    function New-LauncherFixture {
        param([string]$Name, [switch]$RealBuild, [switch]$WithoutExecutable)
        $directory = Join-Path $fixtureRoot $Name
        $scripts = Join-Path $directory 'scripts'
        [IO.Directory]::CreateDirectory($scripts) | Out-Null
        [IO.File]::WriteAllText((Join-Path $scripts 'common.ps1'), $commonStub, [Text.UTF8Encoding]::new($false))
        Copy-Item -LiteralPath (Join-Path $projectRoot 'scripts/run.ps1') -Destination (Join-Path $scripts 'run.ps1')
        Copy-Item -LiteralPath (Join-Path $projectRoot 'scripts/desktop-process.ps1') -Destination (Join-Path $scripts 'desktop-process.ps1')
        [IO.File]::AppendAllText((Join-Path $scripts 'desktop-process.ps1'), $showStub, [Text.UTF8Encoding]::new($false))
        if ($RealBuild) {
            Copy-Item -LiteralPath (Join-Path $projectRoot 'scripts/build.ps1') -Destination (Join-Path $scripts 'build.ps1')
        } else {
            [IO.File]::WriteAllText((Join-Path $scripts 'build.ps1'), $buildStub, [Text.UTF8Encoding]::new($false))
        }
        $executable = Join-Path $directory 'build/desktop-debug/bin/atlas_desktop.exe'
        if (-not $WithoutExecutable) {
            [IO.Directory]::CreateDirectory((Split-Path $executable -Parent)) | Out-Null
            [IO.File]::WriteAllText($executable, 'fixture executable; never executed')
        }
        [pscustomobject]@{ Root = $directory; Scripts = $scripts; Executable = $executable }
    }

    function Invoke-LauncherFixture {
        param($Fixture, [hashtable]$Parameters = @{}, [switch]$Build)
        $scriptName = if ($Build) { 'build.ps1' } else { 'run.ps1' }
        $global:AtlasDesktopLauncherTestState.ExpectedExecutable = $Fixture.Executable
        $global:LASTEXITCODE = 0
        $before = (Get-Location).Path
        $failure = $null
        try { & (Join-Path $Fixture.Scripts $scriptName) @Parameters | Out-Null } catch { $failure = $_ }
        $result = [pscustomobject]@{
            Error = $failure; ExitCode = $global:LASTEXITCODE
            Events = @($global:AtlasDesktopLauncherTestState.Events.ToArray())
            LocationPreserved = ((Get-Location).Path -eq $before)
        }
        [IO.File]::WriteAllText((Join-Path $Fixture.Root 'events.json'),
            (ConvertTo-Json -InputObject @($result.Events) -Depth 5), [Text.UTF8Encoding]::new($false))
        return $result
    }

    function Assert-RunOutcome {
        param($Result, [string]$Label, [int]$Builds, [int]$Launches, [int]$Shows,
            [switch]$Blocked, [switch]$Smoke)
        if ($Blocked) {
            Assert-Launcher ($null -ne $Result.Error -and $Result.Error.Exception.Message -match 'Atlas' -and
                $Result.Error.Exception.Message -match 'salv|fech|abert|execu|running|close') ($Label + ': explica como preservar e fechar a partida.')
        } else {
            Assert-Launcher ($null -eq $Result.Error -and $Result.ExitCode -eq 0) ($Label + ': conclui sem erro.')
        }
        $buildEvents = @($Result.Events | Where-Object Kind -eq 'build')
        $launchEvents = @($Result.Events | Where-Object Kind -eq 'launch')
        $showEvents = @($Result.Events | Where-Object Kind -eq 'show')
        Assert-Launcher ($buildEvents.Count -eq $Builds -and $launchEvents.Count -eq $Launches -and
            $showEvents.Count -eq $Shows) ($Label + ': respeita build, abertura e reutilizacao esperados.')
        Assert-Launcher ($Result.LocationPreserved -and
            @($Result.Events | Where-Object Kind -eq 'forbidden-stop').Count -eq 0) ($Label + ': preserva diretorio e processos.')
        if ($Builds -gt 0 -and $Launches -gt 0) {
            $workEvents = @($Result.Events | Where-Object { $_.Kind -eq 'build' -or $_.Kind -eq 'launch' })
            Assert-Launcher ($workEvents[0].Kind -eq 'build' -and $workEvents[-1].Kind -eq 'launch') ($Label + ': compila antes de iniciar.')
        }
        if ($Launches -gt 0) {
            $expectedArguments = if ($Smoke) { '--smoke' } else { '' }
            Assert-Launcher (($launchEvents[0].Arguments -join ',') -eq $expectedArguments -and
                $launchEvents[0].Wait -and $launchEvents[0].PassThru) ($Label + ': conserva argumentos e verificacao de saida.')
        }
    }

    try {
        # Exercise the real process-path matcher independently of launcher stubs.
        . (Join-Path $projectRoot 'scripts/desktop-process.ps1')
        $matchingFixture = New-LauncherFixture 'matching'
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $equivalentPath = $matchingFixture.Executable.Replace('\', '/').ToUpperInvariant()
        $otherPath = Join-Path $fixtureRoot 'other-install/atlas_desktop.exe'
        $global:AtlasDesktopLauncherTestState.Processes = @(
            (New-FakeDesktop $equivalentPath 41001), (New-FakeDesktop $otherPath 41002),
            (New-FakeDesktop $null 41003)
        )
        $matched = @(Get-AtlasDesktopProcesses $matchingFixture.Executable)
        Assert-Launcher ($matched.Count -eq 1 -and $matched[0].Id -eq 41001) 'Matcher real aceita caixa/barras equivalentes e ignora outra instalacao e caminho vazio.'

        # Both cases return before Win32 activation; every handle is zero.
        $exitedProcess = New-FakeDesktop $matchingFixture.Executable
        $exitedProcess.HasExited = $true
        $showFailure = $null
        $reused = $null
        try { $reused = Show-AtlasDesktopWindow $exitedProcess -WindowWaitMilliseconds 0 } catch { $showFailure = $_ }
        Assert-Launcher ($null -eq $showFailure -and $reused -is [bool] -and -not $reused -and
            $exitedProcess.RefreshCount -gt 0) 'Show real retorna false para processo encerrado antes de ativar janela.'

        $windowlessProcess = New-FakeDesktop $matchingFixture.Executable
        $showFailure = $null
        try { Show-AtlasDesktopWindow $windowlessProcess -WindowWaitMilliseconds 0 | Out-Null } catch { $showFailure = $_ }
        Assert-Launcher ($null -ne $showFailure -and $showFailure.Exception.Message -match 'janela' -and
            $showFailure.Exception.Message -match 'aguard|abert' -and $windowlessProcess.RefreshCount -gt 0) 'Show real explica processo vivo sem janela ao esgotar espera zero.'

        $runningCases = @(
            @{ Name = 'running-normal'; Parameters = @{}; Builds = 0; Launches = 0; Shows = 1; Blocked = $false; Smoke = $false },
            @{ Name = 'running-no-build'; Parameters = @{ NoBuild = $true }; Builds = 0; Launches = 0; Shows = 1; Blocked = $false; Smoke = $false },
            @{ Name = 'running-rebuild'; Parameters = @{ Rebuild = $true }; Builds = 0; Launches = 0; Shows = 0; Blocked = $true; Smoke = $false },
            @{ Name = 'running-smoke-build'; Parameters = @{ Smoke = $true }; Builds = 0; Launches = 0; Shows = 0; Blocked = $true; Smoke = $true },
            @{ Name = 'running-no-build-smoke'; Parameters = @{ NoBuild = $true; Smoke = $true }; Builds = 0; Launches = 1; Shows = 0; Blocked = $false; Smoke = $true },
            @{ Name = 'running-no-build-rebuild'; Parameters = @{ NoBuild = $true; Rebuild = $true }; Builds = 0; Launches = 0; Shows = 0; Blocked = $true; Smoke = $false }
        )
        foreach ($case in $runningCases) {
            $fixture = New-LauncherFixture $case.Name
            $global:AtlasDesktopLauncherTestState = New-LauncherState
            $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $fixture.Executable))
            $result = Invoke-LauncherFixture $fixture $case.Parameters
            Assert-RunOutcome $result $case.Name $case.Builds $case.Launches $case.Shows -Blocked:$case.Blocked -Smoke:$case.Smoke
        }

        $closedCases = @(
            @{ Name = 'closed-normal'; Parameters = @{}; Builds = 1; Smoke = $false; Missing = $false },
            @{ Name = 'closed-no-build'; Parameters = @{ NoBuild = $true }; Builds = 0; Smoke = $false; Missing = $false },
            @{ Name = 'closed-rebuild'; Parameters = @{ Rebuild = $true }; Builds = 1; Smoke = $false; Missing = $false },
            @{ Name = 'closed-smoke'; Parameters = @{ Smoke = $true }; Builds = 1; Smoke = $true; Missing = $false },
            @{ Name = 'closed-no-build-smoke'; Parameters = @{ NoBuild = $true; Smoke = $true }; Builds = 0; Smoke = $true; Missing = $false },
            @{ Name = 'missing-no-build'; Parameters = @{ NoBuild = $true }; Builds = 1; Smoke = $false; Missing = $true }
        )
        foreach ($case in $closedCases) {
            $fixture = New-LauncherFixture $case.Name -WithoutExecutable:$case.Missing
            $global:AtlasDesktopLauncherTestState = New-LauncherState
            $result = Invoke-LauncherFixture $fixture $case.Parameters
            Assert-RunOutcome $result $case.Name $case.Builds 1 0 -Smoke:$case.Smoke
        }

        $fixture = New-LauncherFixture 'other-install-running'
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $otherPath))
        $result = Invoke-LauncherFixture $fixture @{ NoBuild = $true }
        Assert-RunOutcome $result 'Outra instalacao aberta' 0 1 0

        foreach ($noBuild in @($false, $true)) {
            $label = if ($noBuild) { 'process-exited-no-build' } else { 'process-exited-normal' }
            $fixture = New-LauncherFixture $label
            $global:AtlasDesktopLauncherTestState = New-LauncherState
            $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $fixture.Executable))
            $global:AtlasDesktopLauncherTestState.ShowDefault = $false
            $parameters = if ($noBuild) { @{ NoBuild = $true } } else { @{} }
            $result = Invoke-LauncherFixture $fixture $parameters
            $builds = if ($noBuild) { 0 } else { 1 }
            Assert-RunOutcome $result $label $builds 1 1
        }

        $fixture = New-LauncherFixture 'first-exited-second-alive'
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $global:AtlasDesktopLauncherTestState.Processes = @(
            (New-FakeDesktop $fixture.Executable 41001), (New-FakeDesktop $fixture.Executable 41002)
        )
        $global:AtlasDesktopLauncherTestState.ShowResults[41001] = $false
        $result = Invoke-LauncherFixture $fixture
        Assert-RunOutcome $result 'Uma referencia terminou e outra continua viva' 0 0 2
        $shown = @($result.Events | Where-Object Kind -eq 'show')
        Assert-Launcher ($shown[-1].ProcessId -eq 41002 -and $shown[-1].Reused) 'A segunda referencia viva e reutilizada sem iniciar outra partida.'

        $fixture = New-LauncherFixture 'native-exit-error'
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $global:AtlasDesktopLauncherTestState.StartExitCode = 7
        $result = Invoke-LauncherFixture $fixture @{ NoBuild = $true }
        Assert-Launcher ($null -ne $result.Error -and $result.Error.Exception.Message -match '7') 'Codigo de saida nativo diferente de zero continua sendo erro.'
        Assert-Launcher ($result.LocationPreserved) 'Falha nativa tambem restaura o diretorio de trabalho.'

        # Copy the REAL build; stop at its first frontend command lookup.
        $fixture = New-LauncherFixture 'direct-build-running' -RealBuild
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $fixture.Executable))
        $result = Invoke-LauncherFixture $fixture -Build
        Assert-RunOutcome $result 'Build desktop direto com EXE em uso' 0 0 0 -Blocked
        Assert-Launcher ($result.Events.Count -eq 0) 'Guard do build real bloqueia antes de npm, assets, CMake e linker.'

        $fixture = New-LauncherFixture 'headless-with-desktop-running' -RealBuild
        $global:AtlasDesktopLauncherTestState = New-LauncherState
        $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $fixture.Executable))
        $result = Invoke-LauncherFixture $fixture @{ Headless = $true } -Build
        $checked = @($result.Events | Where-Object Kind -eq 'checked-command')
        Assert-Launcher ($null -eq $result.Error -and $checked.Count -eq 2 -and
            @($result.Events | Where-Object Kind -eq 'frontend-boundary').Count -eq 0) 'Build headless real avanca somente para comandos CMake simulados, com desktop aberto.'

        foreach ($hasOtherProcess in @($false, $true)) {
            $label = if ($hasOtherProcess) { 'direct-build-other-install' } else { 'direct-build-closed' }
            $fixture = New-LauncherFixture $label -RealBuild
            $global:AtlasDesktopLauncherTestState = New-LauncherState
            if ($hasOtherProcess) { $global:AtlasDesktopLauncherTestState.Processes = @((New-FakeDesktop $otherPath)) }
            $result = Invoke-LauncherFixture $fixture -Build
            Assert-Launcher ($null -ne $result.Error -and $result.Error.Exception.Message -eq 'ATLAS_TEST_FRONTEND_BOUNDARY' -and
                @($result.Events | Where-Object Kind -eq 'frontend-boundary').Count -eq 1) ($label + ': guard libera alvo que nao esta em uso, sem executar frontend real.')
        }

        Write-Host ("Launcher checks passed: $script:launcherChecks. Fixtures preserved at $fixtureRoot")
    } finally {
        if ($hadPreviousState) {
            Set-Variable -Name AtlasDesktopLauncherTestState -Scope Global -Value $previousState
        } else {
            Remove-Variable -Name AtlasDesktopLauncherTestState -Scope Global -ErrorAction SilentlyContinue
        }
        if ($hadPreviousExitCode) {
            Set-Variable -Name LASTEXITCODE -Scope Global -Value $previousExitCode
        } else {
            Remove-Variable -Name LASTEXITCODE -Scope Global -ErrorAction SilentlyContinue
        }
    }
}
