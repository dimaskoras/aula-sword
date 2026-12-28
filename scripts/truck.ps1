$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force release/truck | Out-Null
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'MSVC x64 required' }
Import-Module "$vs\Common7\Tools\Microsoft.VisualStudio.DevShell.dll"
Enter-VsDevShell -VsInstallPath $vs -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64' | Out-Null
Copy-Item native/truck/sdk/sdk_license.txt release/truck/
cl.exe /nologo /std:c++17 /O2 /MT /LD /Inative/truck/sdk/include native/truck/TruckSync.cpp /Forelease/truck/TruckSync.obj /Ferelease/truck/SwordryTruckSync.dll ws2_32.lib /link /Brepro /EXPORT:scs_telemetry_init /EXPORT:scs_telemetry_shutdown
if ($LASTEXITCODE) {throw 'Truck Sync build failed'}

cl.exe /nologo /std:c++17 /MT /Inative/truck/sdk/include native/truck/Smoke.cpp /Forelease/truck/Smoke.obj /Ferelease/truck/Smoke.exe ws2_32.lib
if ($LASTEXITCODE) {throw 'Truck Sync SDK smoke build failed'}
& ./release/truck/Smoke.exe
if ($LASTEXITCODE) {throw 'Truck Sync SDK smoke failed'}
Write-Output 'Truck Sync: DLL exports, callbacks, frames, pause and shutdown passed'
