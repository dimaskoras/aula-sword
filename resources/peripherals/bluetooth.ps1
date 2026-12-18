$ErrorActionPreference = 'SilentlyContinue'
$nodes = Get-PnpDevice -PresentOnly | Where-Object {
  $_.InstanceId -match '^BTH' -and $_.FriendlyName -match '\b(G435|G522|G535|G733|G PRO X [23])\b'
}
$rows = foreach ($node in $nodes) {
  $props = Get-PnpDeviceProperty -InstanceId $node.InstanceId
  $level = ($props | Where-Object KeyName -Match 'BatteryLifePercent|BatteryLevel|\{104ea319-6ee2-4701-bd47-8ddbf425bbe5\} 2$' | Select-Object -First 1).Data
  $connected = (Get-PnpDeviceProperty -InstanceId $node.InstanceId -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15').Data
  $container = ($props | Where-Object KeyName -eq 'DEVPKEY_Device_ContainerId').Data
  if ($container -and $node.FriendlyName -match '\b(G435|G522|G535|G733|G PRO X [23])\b') {
    [PSCustomObject]@{ name=$Matches[1].ToUpper(); group=[string]$container; level=$level; connected=[bool]$connected }
  }
}
$result = foreach ($group in ($rows | Group-Object group)) {
  if ($group.Group.connected -contains $true) {
    $value = ($group.Group | Where-Object { $null -ne $_.level -and $_.level -ge 0 -and $_.level -le 100 } | Select-Object -First 1).level
    [PSCustomObject]@{ name=$group.Group[0].name; battery=$value }
  }
}
ConvertTo-Json -InputObject @($result) -Compress
