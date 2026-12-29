param([Parameter(Mandatory=$true)][string]$Device)
$ErrorActionPreference='Stop'
# One on-demand sample, mouse class only. Return aggregate counts, never positions or input history.
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public sealed class IOInput : NativeWindow {
    [StructLayout(LayoutKind.Sequential)]
    struct Device { public ushort page, usage; public uint flags; public IntPtr target; }
    [DllImport("user32.dll", SetLastError=true)]
    static extern bool RegisterRawInputDevices(Device[] devices, uint count, uint size);
    [DllImport("user32.dll")]
    static extern uint GetRawInputData(IntPtr packet, uint cmd, IntPtr data, ref uint size, uint header);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    static extern uint GetRawInputDeviceInfo(IntPtr device, uint cmd, StringBuilder data, ref uint size);
    readonly string expected;
    readonly IntPtr buffer = Marshal.AllocHGlobal(128);
    readonly Stopwatch clock = new Stopwatch();
    IntPtr mouse;
    int count, buttons, peak;
    long start;
    public IOInput(string name){ expected=name; }
    protected override void WndProc(ref Message msg) {
        if(msg.Msg==0xff) Sample(msg.LParam);
        base.WndProc(ref msg);
    }
    void Sample(IntPtr ptr) {
        uint size=128;
        int header=8+2*IntPtr.Size;
        uint read=GetRawInputData(ptr,0x10000003,buffer,ref size,(uint)header);
        if(read>128 || read<header+24 || Marshal.ReadInt32(buffer)!=0) return;
        IntPtr id=Marshal.ReadIntPtr(buffer,8);
        if(id==IntPtr.Zero) return;
        if(mouse==IntPtr.Zero){
            uint n=1024;
            var name=new StringBuilder((int)n);
            if(GetRawInputDeviceInfo(id,0x20000007,name,ref n)==uint.MaxValue ||
               !String.Equals(expected,name.ToString(),StringComparison.OrdinalIgnoreCase))return;
            mouse=id;
        }
        if(mouse!=id)return;
        buttons|=Marshal.ReadInt16(buffer,header+4)&0x555;
        long ms=clock.ElapsedMilliseconds;
        if(ms-start>=250){
            peak=Math.Max(peak,(int)(count*1000/(ms-start)));
            count=0; start=ms;
        }
        count++;
    }
    public string Measure() {
        try {
            CreateHandle(new CreateParams(){Parent=new IntPtr(-3)});
            var input=new Device(){page=1,usage=2,flags=0x100,target=Handle};
            if(!RegisterRawInputDevices(new[]{input},1,(uint)Marshal.SizeOf(input)))throw new InvalidOperationException();
            clock.Start();
            while(clock.ElapsedMilliseconds<5500){Application.DoEvents();System.Threading.Thread.Sleep(1);}
            return peak.ToString()+","+buttons.ToString();
        } finally {
            if(Handle!=IntPtr.Zero)DestroyHandle();
            Marshal.FreeHGlobal(buffer);
        }
    }
}
'@
$name=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Device))
[IOInput]::new($name).Measure()
