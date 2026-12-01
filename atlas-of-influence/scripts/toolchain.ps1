function Get-AtlasToolchainPackages {
    @(
        @{ Name='cmake'; Version='4.4.4'; File='cmake-4.4.4-windows-x86_64.zip'; Url='https://github.com/Kitware/CMake/releases/download/v4.4.4/cmake-4.4.4-windows-x86_64.zip'; Sha256='bace36e94b31c68ab6fa295f26dfa11219e0701cf7c94b0284a7d1cb13dac536'; Folder='cmake-4.4.4-windows-x86_64'; RequiredFiles=@('bin/cmake.exe', 'bin/ctest.exe') },
        @{ Name='ninja'; Version='1.13.2'; File='ninja-win.zip'; Url='https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip'; Sha256='07fc8261b42b20e71d1720b39068c2e14ffcee6396b76fb7a795fb460b78dc65'; Folder='ninja-1.13.2'; RequiredFiles=@('ninja.exe') },
        @{ Name='llvm'; Version='20261020'; File='llvm-mingw-20261020-ucrt-x86_64.zip'; Url='https://github.com/mstorsjo/llvm-mingw/releases/download/20261020/llvm-mingw-20261020-ucrt-x86_64.zip'; Sha256='fd5462b7f5d93b2ff981fcd3f9c7e427e47f3203c64ea91c27bcc444eebd74cd'; Folder='llvm-mingw-20261020-ucrt-x86_64'; RequiredFiles=@('bin/clang.exe', 'bin/clang++.exe', 'bin/libc++.dll', 'bin/libunwind.dll') }
    )
}

function Test-AtlasToolchainInstallation {
    param($Package, [string]$Directory, [switch]$RequireMarker)
    if ([string]::IsNullOrWhiteSpace($Directory)) { return $false }
    foreach ($relativePath in $Package.RequiredFiles) {
        if (-not (Test-Path -LiteralPath (Join-Path $Directory $relativePath) -PathType Leaf)) { return $false }
    }
    if ($RequireMarker) {
        $marker = Join-Path $Directory '.atlas-verified'
        if (-not (Test-Path -LiteralPath $marker -PathType Leaf)) { return $false }
        $markerText = Get-Content -LiteralPath $marker -Raw
        if ([string]::IsNullOrWhiteSpace($markerText) -or $markerText.Trim() -ne $Package.Sha256) { return $false }
    }
    return $true
}

function Resolve-AtlasPhysicalDirectory {
    param([Parameter(Mandatory=$true)][string]$Path)
    # Resolve-Path preserves the logical AppData path inside an MSIX process.
    # Resolve the opened directory instead, so an external launcher sees it too.
    if (-not ('Atlas.Startup.WindowsPaths' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
namespace Atlas.Startup {
    public static class WindowsPaths {
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateFileW(string path, uint access, uint share,
            IntPtr security, uint creation, uint flags, IntPtr template);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern uint GetFinalPathNameByHandleW(SafeFileHandle handle,
            StringBuilder path, uint capacity, uint flags);
        public static string Directory(string path) {
            using (var handle = CreateFileW(path, 0, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero)) {
                if (handle.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error(), path);
                var buffer = new StringBuilder(512);
                uint length = GetFinalPathNameByHandleW(handle, buffer, (uint)buffer.Capacity, 0);
                if (length == 0) throw new Win32Exception(Marshal.GetLastWin32Error(), path);
                if (length >= buffer.Capacity) {
                    buffer.Capacity = checked((int)length + 1);
                    length = GetFinalPathNameByHandleW(handle, buffer, (uint)buffer.Capacity, 0);
                    if (length == 0 || length >= buffer.Capacity)
                        throw new Win32Exception(Marshal.GetLastWin32Error(), path);
                }
                string result = buffer.ToString();
                if (result.StartsWith(@"\\?\UNC\", StringComparison.OrdinalIgnoreCase))
                    return @"\\" + result.Substring(8);
                return result.StartsWith(@"\\?\", StringComparison.Ordinal) ? result.Substring(4) : result;
            }
        }
    }
}
'@
    }
    return [Atlas.Startup.WindowsPaths]::Directory([IO.Path]::GetFullPath($Path))
}

function Write-AtlasToolchainConfiguration {
    param([string]$Path, $Configuration)
    New-Item -ItemType Directory -Path (Split-Path $Path -Parent) -Force | Out-Null
    $temporaryPath = $Path + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    [IO.File]::WriteAllText($temporaryPath, ($Configuration | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $temporaryPath -Destination $Path -Force
}
