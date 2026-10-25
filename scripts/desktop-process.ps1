function Get-AtlasDesktopProcesses {
    param([Parameter(Mandatory=$true)][string]$Executable)
    $expectedPath = [IO.Path]::GetFullPath($Executable).Replace('/', '\')
    foreach ($process in @(Get-Process -Name atlas_desktop -ErrorAction SilentlyContinue)) {
        try {
            $processPath = $process.Path
            if (-not [string]::IsNullOrWhiteSpace($processPath) -and
                [string]::Equals([IO.Path]::GetFullPath($processPath).Replace('/', '\'),
                    $expectedPath, [StringComparison]::OrdinalIgnoreCase)) {
                $process
            }
        } catch [System.InvalidOperationException] {
            # A process can exit while its executable path is being inspected.
        }
    }
}

function Assert-AtlasDesktopNotRunning {
    param([Parameter(Mandatory=$true)][string]$Executable)
    $running = @(Get-AtlasDesktopProcesses $Executable)
    if ($running.Count -gt 0) {
        throw 'O Atlas of Influence ja esta aberto. Salve sua partida e feche a janela antes de recompilar ou executar o teste de abertura. Nenhum processo foi encerrado.'
    }
}

function Show-AtlasDesktopWindow {
    param([Parameter(Mandatory=$true)]$Process, [ValidateRange(0,10000)][int]$WindowWaitMilliseconds = 5000)
    $timer = [Diagnostics.Stopwatch]::StartNew()
    while ($true) {
        try {
            $Process.Refresh()
            if ($Process.HasExited) { return $false }
            $window = $Process.MainWindowHandle
        } catch [System.InvalidOperationException] {
            return $false
        }
        if ($window -ne [IntPtr]::Zero) { break }
        if ($timer.ElapsedMilliseconds -ge $WindowWaitMilliseconds) {
            throw 'O Atlas esta em execucao, mas ainda nao disponibilizou uma janela. Aguarde a abertura antes de iniciar novamente. Nenhum processo foi encerrado.'
        }
        Start-Sleep -Milliseconds 100
    }
    if (-not ('Atlas.Startup.DesktopWindow' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace Atlas.Startup {
    public static class DesktopWindow {
        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr window);
        [DllImport("user32.dll")]
        private static extern bool ShowWindowAsync(IntPtr window, int command);
        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr window);
        public static void Show(IntPtr window) {
            if (window == IntPtr.Zero) return;
            if (IsIconic(window)) ShowWindowAsync(window, 9);
            SetForegroundWindow(window);
        }
    }
}
'@
    }
    [Atlas.Startup.DesktopWindow]::Show($window)
    try {
        $Process.Refresh()
        return -not $Process.HasExited
    } catch [System.InvalidOperationException] {
        return $false
    }
}
