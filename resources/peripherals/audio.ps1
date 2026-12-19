param([ValidateSet('Render','Capture')]$Flow, [int]$Value=-1, [int]$AppId=-1, [int]$Gain=0, [string]$Model64='RzQzNQ==')
$ErrorActionPreference='Stop'
# Require one active endpoint matching the selected headset, never the default.
$model=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Model64))
$words=@($model -split '[^\p{L}\d]+' | Where-Object { $_ })
if (!$words.Count) { throw 'Empty audio model' }
$pattern='(?i)(?<![\p{L}\d])'+(($words | ForEach-Object {[regex]::Escape($_)}) -join '[^\p{L}\d]*')+'(?![\p{L}\d])'
if ($model -ne 'G435') { $pattern += '\s*\)?$' }
$root="HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\$Flow"
$found=@(Get-ChildItem $root | Where-Object {
  if ($_.GetValue('DeviceState') -ne 1) { return $false }
  $props=Get-Item -LiteralPath ($_.PSPath+'\Properties')
  $props.GetValue('{b3f8fa53-0004-438e-9003-51a46e139bfc},6') -match $pattern -or
  $props.GetValue('{a45c254e-df1c-4efd-8020-67d146a850e0},14') -match $pattern
})
if ($found.Count -ne 1) { throw 'No unique active headset endpoint' }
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
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
interface Manager {
 void GetAudioSessionControl(); void GetSimpleAudioVolume(); void GetSessionEnumerator(out Sessions list);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
interface Sessions {
 void GetCount(out int n);
 void GetSession(int i,[MarshalAs(UnmanagedType.IUnknown)]out object session);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")]
interface Session {
 void GetState(out int state); void GetDisplayName(); void SetDisplayName(); void GetIconPath(); void SetIconPath();
 void GetGroupingParam(); void SetGroupingParam(); void Register(); void Unregister();
 void GetSessionIdentifier(); void GetSessionInstanceIdentifier(); void GetProcessId(out int pid);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
interface SimpleVolume {
 void SetMasterVolume(float level,ref Guid context); void GetMasterVolume(out float level);
}
public class MixRow {public int pid; public string name; public int level;}
public class Audio {
 public static MixRow[] Mix(string id,int app,int value) {
   Endpoint ep; ((Devices)new Enumerator()).GetDevice(id,out ep);
   Guid iid=typeof(Manager).GUID, ctx=Guid.Empty;
   object obj; ep.Activate(ref iid,23,IntPtr.Zero,out obj);
   Sessions list; ((Manager)obj).GetSessionEnumerator(out list);
   int n; list.GetCount(out n);
   var rows=new System.Collections.Generic.Dictionary<int,MixRow>();
   for(int i=0;i<n;i++) {
     object session; list.GetSession(i,out session);
     int pid,state; ((Session)session).GetState(out state);
     if(state==2)continue;
     ((Session)session).GetProcessId(out pid);
     if(pid<=0)continue;
     string name;
     try {name=System.Diagnostics.Process.GetProcessById(pid).ProcessName;}catch{continue;}
     var v=(SimpleVolume)session;
     if(app==pid && value>=0 && value<=100)v.SetMasterVolume(value/100f,ref ctx);
     float level;v.GetMasterVolume(out level);
     rows[pid]=new MixRow{pid=pid,name=name,level=(int)Math.Round(level*100)};
   }
   return new System.Collections.Generic.List<MixRow>(rows.Values).ToArray();
 }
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
$id=$prefix+$found[0].PSChildName
if ($AppId -ge 0) {
  [Console]::OutputEncoding=[Text.Encoding]::UTF8
  ConvertTo-Json -InputObject @([Audio]::Mix($id,$AppId,$Value)) -Compress
} else {
  [Audio]::Apply($id,($Flow -eq 'Capture' -and !$Gain),$Value)
}
