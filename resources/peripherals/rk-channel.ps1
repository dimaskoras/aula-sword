$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class Channel {
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
 static extern SafeFileHandle CreateFile(string path,uint access,uint share,IntPtr security,uint creation,uint attrs,IntPtr template);
 [DllImport("hid.dll")] static extern bool HidD_GetPreparsedData(SafeFileHandle h,out IntPtr p);
 [DllImport("hid.dll")] static extern bool HidD_FreePreparsedData(IntPtr p);
 [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr p,[Out] byte[] caps);
 [DllImport("hid.dll")] static extern int HidP_GetValueCaps(int type,[Out] byte[] values,ref ushort count,IntPtr p);
 public static bool Supports(string path) {
  using(var h=CreateFile(path,0,3,IntPtr.Zero,3,0,IntPtr.Zero)){
   IntPtr p;
   if(h.IsInvalid||!HidD_GetPreparsedData(h,out p))return false;
   try {
    var caps=new byte[64];
    if(HidP_GetCaps(p,caps)!=0x110000 || BitConverter.ToUInt16(caps,8)!=65)return false;
    ushort count=BitConverter.ToUInt16(caps,60);
    if(count==0||count>512)return false;
    var values=new byte[count*72];
    if(HidP_GetValueCaps(2,values,ref count,p)!=0x110000)return false;
    for(int i=0;i<count;i++){
     int at=i*72;
     if(values[at+2]==10 && BitConverter.ToUInt16(values,at+18)*BitConverter.ToUInt16(values,at+20)==512)return true;
    }
    return false;
   } finally { HidD_FreePreparsedData(p); }
  }
 }
}
"@
$paths=@(ConvertFrom-Json ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($args[0]))))
$valid=for ($i=0; $i -lt $paths.Count; $i++) {
 if([Channel]::Supports($paths[$i])){ $i }
}
ConvertTo-Json -InputObject @($valid) -Compress
