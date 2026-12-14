using System;
using System.Collections.Concurrent;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class AulaKnobBridge {
    private delegate IntPtr KeyboardHook(int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll", SetLastError=true)]
    private static extern IntPtr SetWindowsHookEx(int type, KeyboardHook callback, IntPtr module, uint thread);
    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr handle, int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll")]
    private static extern bool UnhookWindowsHookEx(IntPtr handle);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
    private static extern IntPtr GetModuleHandle(string name);
    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")]
    private static extern bool PostThreadMessage(uint thread, uint message, UIntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", SetLastError=true)]
    private static extern uint SendInput(uint count, Input[] events, int size);

    [StructLayout(LayoutKind.Sequential)]
    private struct Input { public uint Type; public InputData Data; }
    [StructLayout(LayoutKind.Explicit)]
    private struct InputData {
        [FieldOffset(0)] public KeyboardInput Keyboard;
        [FieldOffset(0)] public MouseInput Mouse;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardInput {
        public ushort Key, Scan;
        public uint Flags, Time;
        public UIntPtr Extra;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct MouseInput {
        public int Dx, Dy;
        public uint Data, Flags, Time;
        public UIntPtr Extra;
    }

    private static readonly BlockingCollection<int> Hits = new BlockingCollection<int>(128);
    private const int OwnInputTag = 0x41554C41;
    private static readonly KeyboardHook Callback = OnKey;
    private static int armed;
    private static int held;
    private static bool probe;
    private static uint hookThread;

    private static IntPtr OnKey(int code, IntPtr message, IntPtr data) {
        if (code != 0) return CallNextHookEx(IntPtr.Zero, code, message, data);
        int vk = Marshal.ReadInt32(data);
        if (vk < 0xAD || vk > 0xAF || Marshal.ReadIntPtr(data, 16).ToInt64() == OwnInputTag)
            return CallNextHookEx(IntPtr.Zero, code, message, data);
        int flag = 1 << (vk - 0xAD);
        int msg = message.ToInt32();
        bool down = msg == 0x100 || msg == 0x104;
        if (probe) {
            if (down) Hits.TryAdd(vk | (Marshal.ReadInt32(data, 8) << 16));
        } else if ((held & flag) != 0) {
            if (!down) held &= ~flag;
            return new IntPtr(1);
        } else if (down && (Volatile.Read(ref armed) & flag) != 0 && Hits.TryAdd(vk)) {
            held |= flag;
            return new IntPtr(1);
        }
        return CallNextHookEx(IntPtr.Zero, code, message, data);
    }

    private static void ReadCommands() {
        string line;
        while ((line = Console.ReadLine()) != null) {
            string[] p = line.Split(' ');
            int first;
            if (p.Length < 2 || !Int32.TryParse(p[1], NumberStyles.None, CultureInfo.InvariantCulture, out first)) continue;
            if (p[0] == "arm" && p.Length == 2 && first <= 7 && !probe) {
                Volatile.Write(ref armed, first);
                continue;
            }
            int flag;
            if (p.Length != 3 || !Int32.TryParse(p[2], NumberStyles.None, CultureInfo.InvariantCulture, out flag) || probe) continue;
            Input input = new Input();
            if (p[0] == "key" && first > 0 && first <= 254 && flag <= 3) {
                input.Type = 1;
                input.Data.Keyboard = new KeyboardInput { Key = (ushort)first, Flags = (uint)flag, Extra = new UIntPtr(OwnInputTag) };
            } else if (p[0] == "mouse" && (first == 2 || first == 4 || first == 8 || first == 16 ||
                       first == 32 || first == 64 || first == 128 || first == 256 || first == 2048) &&
                       (flag <= 2 || flag == 120 || flag == 65416)) {
                input.Data.Mouse = new MouseInput {
                    Flags = (uint)first, Data = first == 2048 ? unchecked((uint)(short)flag) : (uint)flag
                };
            } else continue;
            if (SendInput(1, new[] { input }, Marshal.SizeOf(typeof(Input))) == 0) Console.Error.WriteLine("input-not-delivered");
        }
        PostThreadMessage(hookThread, 0x12, UIntPtr.Zero, IntPtr.Zero);
    }

    public static void Run(bool passive) {
        probe = passive;
        hookThread = GetCurrentThreadId();
        IntPtr handle = SetWindowsHookEx(13, Callback, GetModuleHandle(null), 0);
        if (handle == IntPtr.Zero) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        try {
            var output = new Thread(() => {
                foreach (int vk in Hits.GetConsumingEnumerable()) Console.WriteLine("hit " + vk);
            }) { IsBackground = true };
            output.Start();
            Console.WriteLine("ready");
            var commands = new Thread(ReadCommands) { IsBackground = true };
            bool started = false;
            Application.Idle += (sender, args) => {
                if (!started) { started = true; commands.Start(); }
            };
            Application.Run();
        } finally {
            UnhookWindowsHookEx(handle);
            Hits.CompleteAdding();
        }
    }
}
