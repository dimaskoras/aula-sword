use super::*;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use rustfft::{num_complex::Complex32, FftPlanner};
static ACTIVE: AtomicU64 = AtomicU64::new(0);
const N: usize = 2048;
#[tauri::command]
pub fn loopback(window: WebviewWindow, enable: bool) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only main".into());
    }
    let gen = ACTIVE.fetch_add(1, SeqCst) + 1;
    if !enable {
        return Ok(());
    }
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let stream = capture(window.clone());
        let _ = tx.send(stream.as_ref().map(|_| ()).map_err(|e| e.to_string()));
        if let Ok(_stream) = stream {
            while ACTIVE.load(SeqCst) == gen
                && window.app_handle().get_webview_window("main").is_some()
            {
                thread::sleep(Duration::from_millis(100));
            }
        }
    });
    rx.recv_timeout(Duration::from_secs(3))
        .map_err(|_| "Audio startup timed out".to_string())?
}
fn capture(window: WebviewWindow) -> Result<cpal::Stream, Box<dyn std::error::Error>> {
    let device = cpal::default_host()
        .default_output_device()
        .ok_or("No audio endpoint")?;
    let config = device.default_output_config()?;
    let rate = config.sample_rate().0;
    let channels = config.channels() as usize;
    let (tx, rx) = mpsc::sync_channel(2);
    let mut frame = Vec::with_capacity(N);
    // CPAL uses WASAPI loopback when the input stream targets a render endpoint.
    let stream = device.build_input_stream(
        &config.into(),
        move |samples: &[f32], _| {
            for sample in samples.chunks_exact(channels) {
                frame.push(sample.iter().sum::<f32>() / channels as f32);
                if frame.len() == N {
                    let _ = tx.try_send(std::mem::replace(&mut frame, Vec::with_capacity(N)));
                }
            }
        },
        |_| {},
        None,
    )?;
    stream.play()?;
    thread::spawn(move || {
        let fft = FftPlanner::<f32>::new().plan_fft_forward(N);
        while let Ok(samples) = rx.recv() {
            let mut bins: Vec<_> = samples
                .iter()
                .enumerate()
                .map(|(i, x)| {
                    Complex32::new(
                        x * (0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / N as f32).cos()),
                        0.,
                    )
                })
                .collect();
            fft.process(&mut bins);
            let spectrum: Vec<u8> = bins[..N / 2]
                .iter()
                .map(|c| ((20. * (c.norm() / N as f32).log10() + 80.) * 4.25) as u8)
                .collect();
            if window
                .eval(format!("window.__swordryAudio?.({rate},{spectrum:?})"))
                .is_err()
            {
                break;
            }
        }
    });
    Ok(stream)
}
