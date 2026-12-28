using Microsoft.Win32;
using RazerSdkReader;
using RazerSdkReader.Structures;

// A read-only subscriber. The pipe carries only SDK status and 6x22 RGB frames.
using var sdk64 = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64);
using var sdk32 = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry32);
using var sdk = sdk64.OpenSubKey(@"SOFTWARE\Razer Chroma SDK") ?? sdk32.OpenSubKey(@"SOFTWARE\Razer Chroma SDK");
if (sdk == null && !File.Exists(Path.Combine(Environment.SystemDirectory,"RzChromaSDK64.dll"))) {
    Console.WriteLine("missing");
    return;
}

var gate = new object();
var pixels = new byte[ChromaKeyboard.COUNT * 3];
var dirty = false;
var ready = false;
uint? owner = null;
long lastFrame = 0;
long lastSent = 0;
try {
    using var reader = new ChromaReader {
        EnableMouse=false, EnableMousepad=false, EnableKeypad=false,
        EnableChromaLink=false, EnableHeadset=false
    };
    reader.Exception += (_,_) => { lock(gate) { ready=false; Console.WriteLine("fault"); } };
    reader.AppDataUpdated += (object? _, in ChromaAppData info) => {
        lock(gate) {
            if(owner == info.CurrentAppId) return;
            if(owner != null || info.CurrentAppId == 0) {
                dirty=false;
                lastFrame=0;
                Console.WriteLine("idle");
            }
            owner = info.CurrentAppId;
        }
    };
    reader.KeyboardUpdated += (object? _, in ChromaKeyboard keys) => {
        lock(gate) {
            if(owner == 0) return;
            for(int i=0;i<keys.Count;i++) {
                var color=keys.GetColor(i);
                pixels[3*i]=color.R;
                pixels[3*i+1]=color.G;
                pixels[3*i+2]=color.B;
            }
            lastFrame=Environment.TickCount64;
            dirty=true;
        }
    };
    reader.Start();
    lock(gate) { ready=true; Console.WriteLine("ready"); }
    // Throttle before IPC, always keeping the newest complete frame.
    using var timer=new Timer(_ => {
        lock(gate) {
            if(!ready || lastFrame==0) return;
            long now=Environment.TickCount64;
            // Chroma may publish a static scene just once. Keep it while the SDK
            // still identifies the active app, never beyond a change of owner.
            if(!dirty && (owner is null or 0 || now-lastSent<1000)) return;
            dirty=false;
            lastSent=now;
            Console.WriteLine(Convert.ToBase64String(pixels));
        }
    },null,0,45);
    // Main closes the pipe on disable, disconnect or shutdown.
    Console.ReadLine();
} catch(Exception) {
    Console.WriteLine("fault");
}
