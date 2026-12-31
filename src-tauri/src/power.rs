use super::*;
use std::cell::OnceCell;
use windows_sys::{
    core::{w, GUID},
    Win32::{System::Power::RegisterPowerSettingNotification, UI::WindowsAndMessaging::*},
};
thread_local! {static APP:OnceCell<AppHandle>=const{OnceCell::new()};}
const DISPLAY: GUID = GUID::from_u128(0x6fe69556_704a_47a0_8f24_c28d936fda47);
unsafe extern "system" fn proc(
    hwnd: *mut std::ffi::c_void,
    msg: u32,
    wp: usize,
    lp: isize,
) -> isize {
    if msg == WM_POWERBROADCAST && wp == 0x8013 && lp != 0 {
        // POWERBROADCAST_SETTING has a GUID, a DWORD length, then inline data.
        let data = lp as *const u8;
        if data.cast::<u128>().read_unaligned() == std::mem::transmute::<GUID, u128>(DISPLAY)
            && data.add(16).cast::<u32>().read_unaligned() >= 4
        {
            let state = if data.add(20).cast::<u32>().read_unaligned() == 0 {
                "off"
            } else {
                "on"
            };
            APP.with(|cell| {
                if let Some(a) = cell.get() {
                    a.state::<Core>().display_off.store(state == "off", SeqCst);
                    let host = a.clone();
                    let _ = a.run_on_main_thread(move || {
                        if let Some(w) = host.get_webview_window("main") {
                            deliver(&w, &json!({"channel":"display:power","args":[state]}));
                        } else if state == "off" {
                            show(&host, false)
                        }
                    });
                }
            });
        }
        return 1;
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}
pub fn watch(app: AppHandle) {
    thread::spawn(move || unsafe {
        APP.with(|c| {
            let _ = c.set(app);
        });
        let class = WNDCLASSW {
            lpfnWndProc: Some(proc),
            lpszClassName: w!("SwordryDisplay"),
            ..Default::default()
        };
        if RegisterClassW(&class) == 0 {
            return;
        }
        let h = CreateWindowExW(
            0,
            class.lpszClassName,
            w!(""),
            0,
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null(),
        );
        if h.is_null()
            || RegisterPowerSettingNotification(h, &DISPLAY, DEVICE_NOTIFY_WINDOW_HANDLE) == 0
        {
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            DispatchMessageW(&msg);
        }
    });
}
