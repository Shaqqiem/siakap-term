# Run from any directory on a supported Windows development host.
# No release publishing or installer installation. Build installers only when asked.
param([switch]$BuildInstallers)
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'Use this script on Windows with Node.js 22+, Rust stable MSVC, C++ build tools, SDK and WebView2.'
}
$root = Split-Path -Parent $PSScriptRoot
function Invoke-Gate {
    param([string]$Executable, [string[]]$Arguments)
    Write-Host ('> {0} {1}' -f $Executable, ($Arguments -join ' '))
    & $Executable @Arguments
    $code = $LASTEXITCODE
    if ($code -ne 0) { throw "Verification stopped: $Executable exited with code $code." }
}
foreach ($tool in @('node.exe','npm.cmd','cargo.exe','rustc.exe')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "Missing required tool: $tool. Install the prerequisites in BUILD-AND-CONTINUE.md."
    }
}
# This default release gate is offline with respect to actual terminal devices.
# Run live SSH tests separately with a disposable test account and explicit opt-in.
$previousSshTest = $env:SIAKAP_TEST_SSH
Push-Location $root
try {
    Remove-Item Env:SIAKAP_TEST_SSH -ErrorAction SilentlyContinue
    Invoke-Gate 'node.exe' @('--version')
    $major = [int](& node.exe -p 'Number(process.versions.node.split(".")[0])')
    if ($LASTEXITCODE -ne 0 -or $major -lt 22) { throw 'Node.js 22 or newer is required.' }
    Invoke-Gate 'cargo.exe' @('--version')
    Invoke-Gate 'rustc.exe' @('--version')
    Invoke-Gate 'cargo.exe' @('clippy','--version')
    Invoke-Gate 'npm.cmd' @('ci')
    Invoke-Gate 'npm.cmd' @('test')
    Invoke-Gate 'npm.cmd' @('run','build')
    Invoke-Gate 'cargo.exe' @('test','-p','siakap-core','--locked')
    Invoke-Gate 'cargo.exe' @('test','-p','siakap-terminal','--locked')
    Invoke-Gate 'cargo.exe' @('clippy','--workspace','--locked','--all-targets','--','-D','warnings')
    if ($BuildInstallers) {
        Invoke-Gate 'npm.cmd' @('run','tauri','build')
        $nsis = @(Get-ChildItem 'target/release/bundle/nsis' -Filter '*.exe' -File)
        $msi = @(Get-ChildItem 'target/release/bundle/msi' -Filter '*.msi' -File)
        if ($nsis.Count -eq 0 -or $msi.Count -eq 0) { throw 'Expected NSIS and MSI installer files were not found.' }
        @($nsis + $msi) | Sort-Object FullName | ForEach-Object {
            Write-Host ('{0}  {1}' -f (Get-FileHash -Algorithm SHA256 $_.FullName).Hash.ToLowerInvariant(), $_.Name)
        }
    }
    Write-Host 'Selected automated build gates passed. Native manual tests and security sign-off are still required.'
} finally {
    if ($null -eq $previousSshTest) {
        Remove-Item Env:SIAKAP_TEST_SSH -ErrorAction SilentlyContinue
    } else {
        $env:SIAKAP_TEST_SSH = $previousSshTest
    }
    Pop-Location
}
