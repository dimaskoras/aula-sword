param([ValidateSet('Render','Capture')]$Flow, [int]$Value=-1)
$ErrorActionPreference='Stop'
# Resolve an active G435 endpoint only. Never fall back to the system default.
$root="HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\$Flow"
$found=@(Get-ChildItem $root | Where-Object {
  if ($_.GetValue('DeviceState') -ne 1) { return $false }
  $props=Get-Item -LiteralPath ($_.PSPath+'\Properties')
  $props.GetValue('{b3f8fa53-0004-438e-9003-51a46e139bfc},6') -match '\bG435\b' -or
  $props.GetValue('{a45c254e-df1c-4efd-8020-67d146a850e0},14') -match '\bG435\b'
})
if ($found.Count -ne 1) { throw 'No unique active G435 endpoint' }
$prefix=if ($Flow -eq 'Render') {'{0.0.0.00000000}.'} else {'{0.0.1.00000000}.'}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator {}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
interface Devices {
 void EnumAudioEndpoints(); void GetDefaultAudioEndpoint();
 void GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out Endpoint ep);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("D666063F-1587-4E43-81F1-B948E807363F")]
interface Endpoint {
 void Activate(ref Guid iid, uint cls, IntPtr args, [MarshalAs(UnmanagedType.IUnknown)] out object obj);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
interface Volume {
 void Register(); void Unregister(); void Channels(); void SetDb();
 void SetScalar(float value, ref Guid context);
 void GetDb(); void GetScalar(out float value);
 void SetChannelDb(); void SetChannelScalar(); void GetChannelDb(); void GetChannelScalar();
 void SetMute([MarshalAs(UnmanagedType.Bool)] bool state, ref Guid context);
 void GetMute([MarshalAs(UnmanagedType.Bool)] out bool state);
}
public class Audio {
 public static int Apply(string id, bool mic, int value) {
   Endpoint ep; ((Devices)new Enumerator()).GetDevice(id,out ep);
   Guid iid=typeof(Volume).GUID, ctx=Guid.Empty;
   object obj; ep.Activate(ref iid,23,IntPtr.Zero,out obj);
   var volume=(Volume)obj;
   if (mic) {
     if (value==0 || value==1) volume.SetMute(value==1,ref ctx);
     bool muted; volume.GetMute(out muted); return muted ? 1 : 0;
   }
   if (value>=0 && value<=100) volume.SetScalar(value/100f,ref ctx);
   float scalar; volume.GetScalar(out scalar); return (int)Math.Round(scalar*100);
 }
}
"@
[Audio]::Apply($prefix+$found[0].PSChildName,($Flow -eq 'Capture'),$Value)
