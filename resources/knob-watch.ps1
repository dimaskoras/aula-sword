param([switch]$Probe)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms,System,System.Core -Path (Join-Path $PSScriptRoot 'KnobBridge.cs')
[AulaKnobBridge]::Run($Probe.IsPresent)
