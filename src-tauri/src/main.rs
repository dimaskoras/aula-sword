#![windows_subsystem = "windows"]
mod audio;
mod power;
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering::SeqCst},
        mpsc, Mutex,
    },
    thread,
    time::Duration,
};
use tauri::{
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
struct Core {
    tx: mpsc::Sender<Value>,
    ready: AtomicBool,
    display_off: AtomicBool,
    exiting: AtomicBool,
    epoch: AtomicU64,
    hover: AtomicU64,
    osd: AtomicU64,
    payload: Mutex<Value>,
    migration: Mutex<Value>,
}
fn send(a: &AppHandle, v: Value) {
    let _ = a.state::<Core>().tx.send(v);
}
fn deliver(w: &WebviewWindow, v: &Value) {
    let _ = w.eval(format!("window.__swordryDeliver?.({v})"));
}
fn visible(a: &AppHandle, b: bool) {
    send(a, json!({"kind":"visibility","visible":b}));
}
fn local(url: &tauri::Url) -> bool {
    matches!(url.host_str(), Some("tauri.localhost"))
        && matches!(url.scheme(), "http" | "https" | "tauri")
}
fn show(a: &AppHandle, reveal: bool) {
    if !a.state::<Core>().ready.load(SeqCst) {
        return;
    }
    a.state::<Core>().epoch.fetch_add(1, SeqCst);
    let w = if let Some(w) = a.get_webview_window("main") {
        w
    } else {
        let init = format!(
            r#"if(location.hostname==='tauri.localhost'){{try{{const old={};if(old&&Object.keys(old).length&&!localStorage.getItem('swordry-imported-2')){{for(const [k,v] of Object.entries(old))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);localStorage.setItem('swordry-imported-2','1')}}}}catch{{}}}}"#,
            a.state::<Core>().migration.lock().unwrap()
        );
        let builder = WebviewWindowBuilder::new(a, "main", WebviewUrl::App("index.html".into()));
        let builder = match std::env::var_os("AULA_USER_DATA") {
            Some(dir) => builder.data_directory(std::path::PathBuf::from(dir).join("WebView2")),
            None => builder,
        };
        let Ok(w) = builder
            .initialization_script(init)
            .transparent(true)
            .effects(
                tauri::window::EffectsBuilder::new()
                    .effect(tauri::window::Effect::Mica)
                    .build(),
            )
            .title("Swordry")
            .inner_size(1360., 780.)
            .min_inner_size(960., 620.)
            .center()
            .decorations(false)
            .on_navigation(local)
            .visible(false)
            .build()
        else {
            return;
        };
        let app = a.clone();
        w.on_window_event(move |e| match e {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                send(
                    &app,
                    json!({"kind":"rpc","label":"main","channel":"app:close"}),
                );
            }
            WindowEvent::Destroyed => {
                send(&app, json!({"kind":"detach"}));
            }
            _ => {}
        });
        w
    };
    if reveal {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        visible(a, true);
    } else {
        idle(a);
    }
}
fn idle(a: &AppHandle) {
    let app = a.clone();
    let gen = app.state::<Core>().epoch.fetch_add(1, SeqCst) + 1;
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(8));
        if app.state::<Core>().epoch.load(SeqCst) != gen {
            break;
        }
        let Some(w) = app.get_webview_window("main") else {
            break;
        };
        if w.is_visible().unwrap_or(true) {
            break;
        }
        let _ = w.eval("window.__swordryIdle?.()");
    });
}
fn hide(a: &AppHandle) {
    if let Some(w) = a.get_webview_window("main") {
        let _ = w.hide();
        visible(a, false);
        idle(a);
    }
}
#[tauri::command]
fn display_off(window: WebviewWindow) -> bool {
    window.state::<Core>().display_off.load(SeqCst)
}
#[tauri::command]
async fn frame_wait(ms: u64) {
    tokio::time::sleep(Duration::from_millis(ms.min(1000))).await;
}
#[tauri::command]
fn unload(window: WebviewWindow) {
    if window.label() == "main"
        && !window.is_visible().unwrap_or(true)
        && !window.state::<Core>().display_off.load(SeqCst)
    {
        let _ = window.destroy();
    }
}
#[tauri::command]
fn drag(window: WebviewWindow, double: bool) {
    if window.label() == "main" {
        if double {
            toggle(&window)
        } else {
            let _ = window.start_dragging();
        }
    }
}
fn toggle(w: &WebviewWindow) {
    let _ = if w.is_maximized().unwrap_or(false) {
        w.unmaximize()
    } else {
        w.maximize()
    };
}
#[tauri::command]
fn dispatch(window: WebviewWindow, mut payload: Value) -> Result<(), String> {
    let label = window.label();
    let channel = payload["channel"].as_str().ok_or("channel")?;
    if label != "main"
        && !matches!(
            channel,
            "devices:list" | "settings:load" | "bluetooth:get" | "app:prefs:load" | "flyout:size"
        )
    {
        return Err("Only available in main window".into());
    }
    if channel == "flyout:size" && label == "flyout" {
        let h = payload["args"][0].as_f64().unwrap_or(220.).clamp(60., 720.);
        place_hover(&window, h);
        return Ok(());
    }
    payload["kind"] = json!("rpc");
    payload["label"] = json!(label);
    window
        .state::<Core>()
        .tx
        .send(payload)
        .map_err(|_| "Worker stopped".into())
}
fn place_hover(w: &WebviewWindow, h: f64) {
    if let Ok(p) = w.app_handle().cursor_position() {
        if let Ok(Some(m)) = w.app_handle().monitor_from_point(p.x, p.y) {
            let area = m.work_area();
            let scale = m.scale_factor();
            let left = area.position.x;
            let top = area.position.y;
            let x = (p.x - 165. * scale) as i32;
            let right = left + area.size.width as i32 - (330. * scale) as i32;
            let bottom = top + area.size.height as i32 - (h * scale) as i32 - 6;
            let y = if p.y < top as f64 + 40. {
                top + 6
            } else {
                bottom.max(top)
            };
            let _ = w.set_size(LogicalSize::new(330., h));
            let _ = w.set_position(PhysicalPosition::new(x.clamp(left, right.max(left)), y));
        }
    }
}
fn hover(a: &AppHandle, enter: bool) {
    let app = a.clone();
    let id = a.state::<Core>().hover.fetch_add(1, SeqCst) + 1;
    if !enter {
        thread::spawn(move || {
            thread::sleep(Duration::from_millis(300));
            if app.state::<Core>().hover.load(SeqCst) == id {
                if let Some(w) = app.get_webview_window("flyout") {
                    let _ = w.destroy();
                }
            }
        });
        return;
    }
    if let Some(w) = a.get_webview_window("flyout") {
        place_hover(&w, 220.);
        return;
    }
    if let Ok(w) = panel(a, "flyout", "flyout", 330., 220., true) {
        place_hover(&w, 220.);
        let _ = w.show();
    }
}
fn panel(
    a: &AppHandle,
    label: &str,
    hash: &str,
    width: f64,
    height: f64,
    top: bool,
) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(
        a,
        label,
        WebviewUrl::App(format!("index.html#{hash}").into()),
    )
    .on_navigation(local)
    .title("Swordry")
    .inner_size(width, height)
    .visible(false)
    .decorations(false)
    .resizable(false)
    .transparent(true)
    .shadow(false)
    .focused(false)
    .focusable(false)
    .skip_taskbar(true)
    .always_on_top(top)
    .build()
}
#[tauri::command]
fn osd_ready(window: WebviewWindow) {
    if window.label().starts_with("osd") {
        deliver(&window, &window.state::<Core>().payload.lock().unwrap())
    }
}
fn osd(a: &AppHandle, msg: &Value) {
    let opts = &msg["opts"];
    let pos = opts["position"].as_str().unwrap_or("bottom-center");
    let packet = json!({"channel":"osd:show","args":[msg["payload"]]});
    *a.state::<Core>().payload.lock().unwrap() = packet.clone();
    let id = a.state::<Core>().osd.fetch_add(1, SeqCst) + 1;
    let screens = if opts["allDisplays"] == true {
        a.available_monitors().unwrap_or_default()
    } else {
        a.primary_monitor().ok().flatten().into_iter().collect()
    };
    for (i, m) in screens.iter().enumerate() {
        let label = format!("osd{i}");
        let area = m.work_area();
        let s = m.scale_factor();
        let w = if let Some(w) = a.get_webview_window(&label) {
            deliver(&w, &packet);
            w
        } else if let Ok(w) = panel(a, &label, "osd", 340., 96., opts["onTop"] != false) {
            w
        } else {
            continue;
        };
        let dx = area.size.width as f64 - 340. * s;
        let dy = area.size.height as f64 - 96. * s;
        let x = if pos.ends_with("left") {
            24. * s
        } else if pos.ends_with("right") {
            dx - 24. * s
        } else {
            dx / 2.
        };
        let y = if pos.starts_with("top") {
            24. * s
        } else if pos.starts_with("bottom") {
            dy - 72. * s
        } else {
            dy / 2.
        };
        let _ = w.set_position(PhysicalPosition::new(
            area.position.x + x as i32,
            area.position.y + y as i32,
        ));
        let _ = w.set_ignore_cursor_events(true);
        let _ = w.show();
    }
    let app = a.clone();
    let ms = match opts["duration"].as_str() {
        Some("short") => 900,
        Some("long") => 3200,
        _ => 1600,
    };
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(ms));
        if id == app.state::<Core>().osd.load(SeqCst) {
            for (name, w) in app.webview_windows() {
                if name.starts_with("osd") {
                    let _ = w.destroy();
                }
            }
        }
    });
}
fn dialog(a: &AppHandle, msg: Value) {
    let tx = a.state::<Core>().tx.clone();
    thread::spawn(move || {
        let p = &msg["payload"];
        let kind = msg["kind"].as_str().unwrap_or("");
        let v = if kind == "confirm" {
            let result = rfd::MessageDialog::new()
                .set_title("Swordry")
                .set_description(format!(
                    "{}\n{}",
                    p["message"].as_str().unwrap_or(""),
                    p["detail"].as_str().unwrap_or("")
                ))
                .set_buttons(rfd::MessageButtons::YesNo)
                .set_level(rfd::MessageLevel::Warning)
                .show();
            json!(result == rfd::MessageDialogResult::Yes)
        } else {
            let mut d = rfd::FileDialog::new();
            if let Some(name) = p["defaultPath"].as_str() {
                let path = std::path::Path::new(name);
                if path.is_dir() {
                    d = d.set_directory(path)
                } else {
                    if let Some(dir) = path.parent() {
                        if dir.is_dir() {
                            d = d.set_directory(dir)
                        }
                    }
                    if let Some(file) = path.file_name() {
                        d = d.set_file_name(file.to_string_lossy())
                    }
                }
            }
            if let Some(filters) = p["filters"].as_array() {
                for f in filters {
                    if let Some(ext) = f["extensions"].as_array() {
                        d = d.add_filter(
                            f["name"].as_str().unwrap_or("Files"),
                            &ext.iter().filter_map(Value::as_str).collect::<Vec<_>>(),
                        )
                    }
                }
            }
            let path = if kind == "save" {
                d.save_file()
            } else if p["properties"]
                .as_array()
                .is_some_and(|v| v.contains(&json!("openDirectory")))
            {
                d.pick_folder()
            } else {
                d.pick_file()
            };
            json!(path)
        };
        let _ = tx.send(json!({"kind":"result","id":msg["id"],"value":v}));
    });
}
fn receive(a: &AppHandle, v: Value) {
    match v["kind"].as_str().unwrap_or("") {
        "ready" => {
            *a.state::<Core>().migration.lock().unwrap() = v["migration"].clone();
            a.state::<Core>().ready.store(true, SeqCst);
            show(a, v["hidden"] != true);
        }
        "event" => {
            for (name, w) in a.webview_windows() {
                if name == "main" || name == "flyout" {
                    deliver(&w, &v)
                }
            }
        }
        "reply" => {
            if let Some(w) = a.get_webview_window(v["label"].as_str().unwrap_or("")) {
                deliver(&w, &v)
            }
        }
        "minimize" => {
            if let Some(w) = a.get_webview_window("main") {
                let _ = w.minimize();
            }
        }
        "maximize" => {
            if let Some(w) = a.get_webview_window("main") {
                toggle(&w)
            }
        }
        "show" => show(a, true),
        "hide" => hide(a),
        "wake" => {
            if a.get_webview_window("main").is_none() {
                show(a, false)
            }
        }
        "osd" => osd(a, &v),
        "notify" => {
            let _ = a
                .notification()
                .builder()
                .title(v["title"].as_str().unwrap_or("Swordry"))
                .body(v["body"].as_str().unwrap_or(""))
                .show();
        }
        "hotkey" => {
            let key = "Ctrl+Alt+Shift+A";
            if v["enable"] == true {
                let _ = a.global_shortcut().on_shortcut(key, |app, _, event| {
                    if event.state == ShortcutState::Pressed {
                        send(app, json!({"kind":"hotkey"}))
                    }
                });
            } else {
                let _ = a.global_shortcut().unregister(key);
            }
        }
        "save" | "open" | "confirm" => dialog(a, v),
        "exit" | "restart" => {
            a.state::<Core>().exiting.store(true, SeqCst);
            if v["kind"] == "restart" {
                a.restart()
            } else {
                a.exit(0)
            }
        }
        _ => {}
    }
}
fn worker() -> Command {
    let root = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    let mut cmd = Command::new(root.join("SwordryWorker.exe"));
    cmd.arg(root.join("resources/core.cjs"))
        .current_dir(root)
        .creation_flags(0x08000000);
    cmd
}
fn main() {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    if args
        .iter()
        .any(|a| a == "--vendor-exes=off" || a == "--vendor-exes=on" || a == "--prepare-sword")
    {
        std::process::exit(
            worker()
                .args(args)
                .status()
                .ok()
                .and_then(|s| s.code())
                .unwrap_or(1),
        );
    }
    let instance = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show(app, true)
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            dispatch,
            drag,
            unload,
            osd_ready,
            display_off,
            frame_wait,
            audio::loopback
        ])
        .setup(move |app| {
            let a = app.handle().clone();
            let (tx, rx) = mpsc::channel::<Value>();
            app.manage(Core {
                tx,
                ready: false.into(),
                display_off: false.into(),
                exiting: false.into(),
                epoch: 0.into(),
                hover: 0.into(),
                osd: 0.into(),
                payload: Mutex::new(Value::Null),
                migration: Mutex::new(Value::Null),
            });
            power::watch(a.clone());
            let menu = MenuBuilder::new(app)
                .text("open", "Swordry")
                .separator()
                .text("exit", "Выход / Exit")
                .build()?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|a, e| match e.id.as_ref() {
                    "exit" => send(a, json!({"kind":"exit"})),
                    "open" => show(a, true),
                    _ => {}
                })
                .on_tray_icon_event(|t, e| match e {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } => show(t.app_handle(), true),
                    TrayIconEvent::Enter { .. } => hover(t.app_handle(), true),
                    TrayIconEvent::Leave { .. } => hover(t.app_handle(), false),
                    _ => {}
                })
                .build(app)?;
            let mut child = worker()
                .args(args)
                .env(
                    "SWORDRY_DOCUMENTS",
                    app.path().document_dir().unwrap_or_default(),
                )
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?;
            let mut input = child.stdin.take().unwrap();
            let out = child.stdout.take().unwrap();
            thread::spawn(move || {
                for v in rx {
                    if writeln!(input, "{v}").is_err() {
                        break;
                    }
                }
            });
            thread::spawn(move || {
                for line in BufReader::new(out).lines().map_while(Result::ok) {
                    if let Ok(v) = serde_json::from_str::<Value>(&line) {
                        let app = a.clone();
                        let _ = a.run_on_main_thread(move || receive(&app, v));
                    }
                }
                let _ = child.wait();
                if !a.state::<Core>().exiting.load(SeqCst) {
                    a.state::<Core>().exiting.store(true, SeqCst);
                    a.exit(1);
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Swordry startup failed");
    instance.run(|app, event| {
        if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() && !app.state::<Core>().exiting.load(SeqCst) {
                api.prevent_exit()
            }
        }
    });
}
