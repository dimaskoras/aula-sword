$ErrorActionPreference='SilentlyContinue'
$pattern='(?i)\bIO[ _-]|Red Square|G435|G522|G535|G733|G PRO X [23]|Logitech|SteelSeries|HyperX|Razer|Corsair|AJAZZ|NACODEX|AULA|SC[ _-]*590|Royal Kludge|Dark Project|Redragon|Glorious|Keychron|Wooting|Akko|Ducky|Varmilo|Epomaker|Attack Shark|Machenike|Dareu|Pulsar|Lamzu|ASUS|MSI|Cooler Master|Zowie|Roccat|Endgame Gear|Xtrfy|Cougar|A4Tech|Bloody|Genesis|Trust|Mad Catz|Madlions|Zet Gaming|Defender|Ardor|VGN|Fantech|Havit|Gigabyte|Aorus|Sennheiser|JBL|Mouse|Keyboard|Headset'
$audio=@(Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render'|Where-Object {$_.GetValue('DeviceState') -eq 1}|ForEach-Object {
  $props=Get-Item -LiteralPath ($_.PSPath+'\Properties')
  @($props.GetValue('{b3f8fa53-0004-438e-9003-51a46e139bfc},6'),$props.GetValue('{a45c254e-df1c-4efd-8020-67d146a850e0},14')) -join ' '
})
$nodes=Get-PnpDevice -PresentOnly|Where-Object {$_.InstanceId -match '^BTH' -and $_.FriendlyName -match $pattern}
$rows=foreach($node in $nodes){
 $props=Get-PnpDeviceProperty -InstanceId $node.InstanceId
 $level=($props|Where-Object KeyName -Match 'BatteryLifePercent|BatteryLevel|\{104ea319-6ee2-4701-bd47-8ddbf425bbe5\} 2$'|Select-Object -First 1).Data
 $connected=(Get-PnpDeviceProperty -InstanceId $node.InstanceId -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15').Data
 $container=($props|Where-Object KeyName -eq 'DEVPKEY_Device_ContainerId').Data
 $name=$node.FriendlyName
 if($name -match '\b(G435|G522|G535|G733|G PRO X [23])\b'){$name='Logitech '+$Matches[1].ToUpper()}
 if($container){[PSCustomObject]@{name=$name;group=[string]$container;level=$level;connected=[bool]$connected}}
}
$result=@(foreach($group in ($rows|Group-Object group)){
 $name=$group.Group[0].name
 $ioName=$group.Group | Where-Object { $_.name -match '^(Red Square )?IO[ _-]' } | Select-Object -First 1
 if($ioName){$name=$ioName.name}
 if($group.Group.connected -contains $true){
  $value=($group.Group|Where-Object {$null -ne $_.level -and $_.level -ge 0 -and $_.level -le 100}|Select-Object -First 1).level
  [PSCustomObject]@{name=$name;container=$group.Name; battery=$value;link='Bluetooth'}
 }
})
if(($audio -match 'G435') -and !($result.name -match 'G435')){
 $result+= [PSCustomObject]@{name='Logitech G435';battery=$null;link='Windows audio'}
}
foreach($item in ($audio | Sort-Object -Unique)){
 if($item -match 'G435|virtual|loopback|sonar|broadcast') {continue}
 $model=$item.Trim()
 if($model -match '\(([^()]+)\)$'){$model=$Matches[1]}
 if($model -and $model -notin $result.name){$result+=[PSCustomObject]@{name=$model;battery=$null;link='Windows audio'}}
}
ConvertTo-Json -InputObject @($result) -Compress
