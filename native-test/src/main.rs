//! Does native Rust draw Verdun faster than the browser on this machine?
//! Plays one recorded battle natively and in Chrome, and the game itself, in
//! turn, and writes the times side by side. See README.md.

mod convert;
mod player;
mod recording;
mod server;
mod stats;

use player::{GpuTimes, Player, Timing};
use recording::Recording;
use serde_json::{json, Value};
use stats::{round, spread, Frames};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver};
use std::sync::Arc;
use std::time::{Duration, Instant};
use wgpu::*;
use winit::application::ApplicationHandler;
use winit::dpi::{LogicalPosition, LogicalSize};
use winit::event::WindowEvent;
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::window::{Window, WindowId};

/// Frames a second a native game has to hold.
const GOAL: f64 = 72.0;
/// Seconds of each run left out while caches fill.
const WARM: f64 = 2.0;

#[derive(Clone)]
enum Kind {
    /// `paced`: a frame every 1/72 s, else as many as the machine can.
    /// `script`: share of the game's script time spent before each frame.
    Native {
        paced: bool,
        script: f64,
        timing: Timing,
    },
    Page(String),
}
#[derive(Clone)]
struct Run {
    label: &'static str,
    kind: Kind,
    seconds: f64,
}

struct Options {
    home: PathBuf,
    recording: PathBuf,
    out: PathBuf,
    seconds: f64,
    only: Option<String>,
    shots: Option<Vec<usize>>,
}

fn options() -> Options {
    let args: Vec<String> = std::env::args().collect();
    let option = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let home = option("--home").map(PathBuf::from).unwrap_or_else(|| ".".into());
    Options {
        recording: option("--recording").map(PathBuf::from).unwrap_or_else(|| home.join("verdun.zst")),
        out: option("--out").map(PathBuf::from).unwrap_or_else(|| home.join("results")),
        seconds: option("--seconds").map_or(20.0, |s| s.parse().expect("--seconds")),
        only: option("--only"),
        shots: option("--shots").map(|s| s.split(',').map(|n| n.parse().expect("--shots")).collect()),
        home,
    }
}

fn main() {
    let options = options();
    std::fs::create_dir_all(&options.out).expect("the results folder");
    println!("Reading the recorded battle");
    let bytes = std::fs::read(&options.recording).unwrap_or_else(|e| panic!("cannot read {:?}: {e}", options.recording));
    let packed = options.recording.extension().is_some_and(|e| e == "zst");
    let recording = Recording::read(if packed { zstd::decode_all(&bytes[..]).expect("the recording") } else { bytes });
    if let Some(shots) = &options.shots {
        return stills(recording, shots, &options.out);
    }
    let work: Value = serde_json::from_slice(&std::fs::read(options.home.join("web/work.json")).expect("web/work.json")).expect("web/work.json");
    let script = work["ms"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let (sent, results) = channel();
    let port = server::start(server::Files::of(&recording, &options.home), sent);
    let mut app = App {
        runs: plan(&options),
        at: 0,
        native: None,
        page: None,
        script,
        results,
        port,
        recording: Some(recording),
        stage: None,
        report: vec![],
        passes: vec![],
        machine: Value::Null,
        options,
    };
    let events = EventLoop::new().expect("a window system");
    events.set_control_flow(ControlFlow::Poll);
    events.run_app(&mut app).expect("the test");
}

/// The runs, there and back again, so a laptop warming up weighs on all alike.
fn plan(o: &Options) -> Vec<Run> {
    let native = |label, paced, script| Run { label, kind: Kind::Native { paced, script, timing: Timing::Frame }, seconds: o.seconds };
    let page = |label, query: &str| Run {
        label,
        kind: Kind::Page(format!("player.html?label={label}&seconds={}&{query}", o.seconds + WARM)),
        seconds: o.seconds,
    };
    let pace = 1000.0 / GOAL;
    let game = Run {
        label: "game",
        kind: Kind::Page(format!(
            "sector-control/?map=verdun&autoplay=&perf=&profile=&view=first&quality=high&record=1&duration=600&seconds={}",
            o.seconds + 10.0
        )),
        seconds: o.seconds + 10.0,
    };
    let there = vec![
        native("native-free", false, 0.0),
        page("browser-free", "script=0"),
        native("native-72-half", true, 0.5),
        page("browser-72-full", &format!("pace={pace}&script=1")),
        native("native-72-full", true, 1.0),
    ];
    let mut runs = there.clone();
    if o.home.join("game/index.html").exists() {
        runs.push(game);
    }
    runs.extend(there.into_iter().rev());
    // GPU time of each render pass. Timing every one costs a little, so it stands apart.
    runs.push(Run {
        label: "native-passes",
        kind: Kind::Native { paced: false, script: 0.0, timing: Timing::Passes },
        seconds: (o.seconds / 2.0).min(8.0),
    });
    if let Some(only) = &o.only {
        runs.retain(|r| only.split(',').any(|w| r.label.starts_with(w)));
    }
    runs
}

struct Native {
    window: Arc<Window>,
    surface: Surface<'static>,
    config: SurfaceConfiguration,
    player: Player,
    /// Next frame of the recording.
    next: usize,
}

/// A native run under way.
struct Stage {
    begun: Instant,
    due: Instant,
    frames: Frames,
    /// Milliseconds spent handing each frame over to the graphics card, and waiting for the screen.
    encode: Vec<f64>,
    wait: Vec<f64>,
    gpu: Vec<GpuTimes>,
    missed: u32,
}

struct Page {
    chrome: std::process::Child,
    profile: PathBuf,
    begun: Instant,
}

struct App {
    options: Options,
    runs: Vec<Run>,
    at: usize,
    native: Option<Native>,
    page: Option<Page>,
    stage: Option<Stage>,
    script: Vec<f64>,
    results: Receiver<(String, Vec<u8>)>,
    port: u16,
    recording: Option<Recording>,
    report: Vec<Value>,
    passes: Vec<Value>,
    machine: Value,
}

impl ApplicationHandler for App {
    fn resumed(&mut self, events: &ActiveEventLoop) {
        if self.native.is_some() {
            return;
        }
        let recording = self.recording.take().unwrap();
        // As large as the page in the browser's window, and drawn at the same pixels.
        let size = LogicalSize::new(recording.width, recording.height);
        let attributes = Window::default_attributes()
            .with_title("Verdun, native Rust")
            .with_inner_size(size)
            .with_position(LogicalPosition::new(0, 0))
            .with_resizable(false);
        let window = Arc::new(events.create_window(attributes).expect("a window"));
        let instance = Instance::new(InstanceDescriptor::new_with_display_handle_from_env(Box::new(events.owned_display_handle())));
        let surface = instance.create_surface(window.clone()).expect("the window's surface");
        let adapter = pollster::block_on(instance.request_adapter(&RequestAdapterOptions {
            power_preference: PowerPreference::HighPerformance,
            compatible_surface: Some(&surface),
            ..Default::default()
        }))
        .expect("a graphics card");
        let (device, queue) = open(&adapter);
        let offered = surface.get_capabilities(&adapter);
        let format: TextureFormat = convert::name(&recording.format.clone().into());
        assert!(offered.formats.contains(&format), "the screen does not take {format:?}: {:?}", offered.formats);
        let mut config = surface.get_default_config(&adapter, recording.width, recording.height).expect("the window's surface");
        config.format = format;
        config.usage = TextureUsages::RENDER_ATTACHMENT;
        config.desired_maximum_frame_latency = 2;
        let refresh = window.current_monitor().and_then(|m| m.refresh_rate_millihertz()).map(|r| r as f64 / 1000.0);
        let average = |v: &[f64]| (v.iter().sum::<f64>() / v.len() as f64).round() as u64;
        self.machine = json!({
            "card": adapter.get_info().name,
            "driver": adapter.get_info().driver_info,
            "backend": format!("{:?}", adapter.get_info().backend),
            "halfFloats": adapter.features().contains(Features::SHADER_F16),
            "displayHz": refresh,
            "displayScale": window.scale_factor(),
            "pixels": [recording.width, recording.height],
            "recordedFrames": recording.frames.len(),
            "drawsPerFrame": average(&recording.draws),
            "trianglesPerFrame": average(&recording.triangles),
        });
        println!("{}", self.machine);
        let t = Instant::now();
        let player = Player::new(device, queue, recording, |s| println!("{s}"));
        println!("The battlefield took {:.1} s to make", t.elapsed().as_secs_f64());
        self.native = Some(Native { window, surface, config, player, next: 0 });
    }

    fn window_event(&mut self, events: &ActiveEventLoop, _: WindowId, event: WindowEvent) {
        if matches!(event, WindowEvent::CloseRequested) {
            self.stop_page();
            println!("Stopped before the end");
            events.exit();
        }
    }

    fn about_to_wait(&mut self, events: &ActiveEventLoop) {
        if self.native.is_none() {
            return;
        }
        let Some(run) = self.runs.get(self.at).cloned() else {
            self.finish();
            events.exit();
            return;
        };
        match &run.kind {
            Kind::Native { paced, script, timing } => self.native_step(&run, *paced, *script, *timing),
            Kind::Page(path) => {
                self.page_step(&run, path);
                std::thread::sleep(Duration::from_millis(30));
            }
        }
    }
}

impl App {
    fn native_step(&mut self, run: &Run, paced: bool, script: f64, timing: Timing) {
        let n = self.native.as_mut().unwrap();
        let period = Duration::from_secs_f64(1.0 / GOAL);
        if self.stage.is_none() {
            println!("[{}/{}] {} for {} s", self.at + 1, self.runs.len(), run.label, run.seconds);
            // Free runs may tear past the display's rate; paced ones keep step with it.
            n.config.present_mode = if paced { PresentMode::AutoVsync } else { PresentMode::AutoNoVsync };
            n.surface.configure(&n.player.device, &n.config);
            n.window.set_minimized(false);
            n.window.focus_window();
            let now = Instant::now();
            self.stage = Some(Stage {
                begun: now,
                due: now,
                frames: Frames { starts: vec![], restarts: vec![] },
                encode: vec![],
                wait: vec![],
                gpu: vec![],
                missed: 0,
            });
        }
        let s = self.stage.as_mut().unwrap();
        if s.begun.elapsed().as_secs_f64() > run.seconds + WARM {
            return self.native_done(run, timing);
        }
        if n.next == n.player.recording.frames.len() {
            n.player.fill(true);
            n.next = 0;
            s.frames.restarts.push(s.frames.starts.len());
            s.due = Instant::now();
        }
        if paced {
            wait_until(s.due);
            // A frame that came late starts the count again from there.
            s.due = (s.due + period).max(Instant::now());
        }
        let start = Instant::now();
        let i = s.frames.starts.len();
        if script > 0.0 {
            let until = start + Duration::from_secs_f64(self.script[i % self.script.len()] * script / 1000.0);
            while Instant::now() < until {
                std::hint::spin_loop();
            }
        }
        let asked = Instant::now();
        let screen = match n.surface.get_current_texture() {
            CurrentSurfaceTexture::Success(t) | CurrentSurfaceTexture::Suboptimal(t) => t,
            other => {
                s.missed += 1;
                if !matches!(other, CurrentSurfaceTexture::Occluded | CurrentSurfaceTexture::Timeout) {
                    n.surface.configure(&n.player.device, &n.config);
                }
                std::thread::sleep(Duration::from_millis(5));
                s.frames.restarts.push(i);
                return;
            }
        };
        s.wait.push(asked.elapsed().as_secs_f64() * 1000.0);
        let t = Instant::now();
        n.player.draw(n.next, &screen.texture, timing, i);
        n.player.queue.present(screen);
        s.encode.push(t.elapsed().as_secs_f64() * 1000.0);
        s.frames.starts.push((start - s.begun).as_secs_f64() * 1000.0);
        let _ = n.player.device.poll(PollType::Poll);
        s.gpu.extend(n.player.times());
        n.next += 1;
    }

    fn native_done(&mut self, run: &Run, timing: Timing) {
        let n = self.native.as_mut().unwrap();
        let mut s = self.stage.take().unwrap();
        let _ = n.player.device.poll(PollType::wait_indefinitely());
        s.gpu.extend(n.player.times());
        // Leave out the first seconds.
        let first = s.frames.starts.iter().position(|t| *t >= WARM * 1000.0).unwrap_or(0);
        let frames = Frames {
            starts: s.frames.starts[first..].to_vec(),
            restarts: s.frames.restarts.iter().filter(|r| **r >= first).map(|r| r - first).collect(),
        };
        let gpu: Vec<&GpuTimes> = s.gpu.iter().filter(|g| g.frame >= first).collect();
        let whole: Vec<f64> = gpu.iter().filter_map(|g| Some((g.spans.last()?.2.saturating_sub(g.spans.first()?.1)) as f64 / 1e6)).collect();
        let mut summary = frames.summary(1000.0 / GOAL);
        summary["label"] = run.label.into();
        if !whole.is_empty() {
            summary["gpuMs"] = spread(&whole);
        }
        summary["handOverMs"] = spread(&s.encode[first.min(s.encode.len())..]);
        summary["waitForScreenMs"] = spread(&s.wait[first.min(s.wait.len())..]);
        summary["screensMissed"] = s.missed.into();
        println!("    {}", line(&summary));
        self.report.push(summary);
        if timing == Timing::Passes {
            // Passes come in the same order every frame; group them by place and target.
            let mut table: BTreeMap<(usize, String), Vec<f64>> = BTreeMap::new();
            for g in &gpu {
                for (place, (pass, from, to)) in g.spans.iter().enumerate() {
                    table.entry((place, n.player.pass_name(*pass))).or_default().push(to.saturating_sub(*from) as f64 / 1e6);
                }
            }
            self.passes = table.iter().map(|((place, name), v)| json!({ "place": place, "target": name, "ms": spread(v) })).collect();
        }
        self.at += 1;
    }

    fn page_step(&mut self, run: &Run, path: &str) {
        if self.page.is_none() {
            println!("[{}/{}] {} for {} s", self.at + 1, self.runs.len(), run.label, run.seconds);
            let profile = std::env::temp_dir().join(format!("verdun-native-{}-{}", std::process::id(), self.at));
            match open_chrome(&profile, &format!("http://127.0.0.1:{}/{path}", self.port)) {
                Ok(chrome) => self.page = Some(Page { chrome, profile, begun: Instant::now() }),
                Err(e) => {
                    println!("    Chrome did not start: {e}");
                    self.report.push(json!({ "label": run.label, "errors": [format!("Chrome did not start: {e}")] }));
                    self.at += 1;
                }
            }
            return;
        }
        let result = match self.results.try_recv() {
            Ok((_, body)) => serde_json::from_slice::<Value>(&body).unwrap_or(Value::Null),
            Err(_) if self.page.as_ref().unwrap().begun.elapsed().as_secs_f64() > run.seconds + 240.0 => {
                json!({ "errors": ["No answer from Chrome"] })
            }
            Err(_) => return,
        };
        self.stop_page();
        let numbers = |v: &Value| -> Vec<f64> { v.as_array().into_iter().flatten().filter_map(Value::as_f64).collect() };
        let starts = numbers(&result["starts"]);
        let first = starts.iter().position(|t| *t >= WARM * 1000.0).unwrap_or(0);
        let restarts = numbers(&result["restarts"]);
        let restarts = restarts.iter().map(|r| *r as usize).filter(|r| *r >= first).map(|r| r - first).collect();
        let mut summary = Frames { starts: starts[first..].to_vec(), restarts }.summary(1000.0 / GOAL);
        summary["label"] = run.label.into();
        let work = numbers(&result["work"]);
        if !work.is_empty() {
            summary["handOverMs"] = spread(&work[first..]);
        }
        for key in ["errors", "half", "canvas", "window", "draws", "triangles", "scale"] {
            if !result[key].is_null() {
                summary[key] = result[key].clone();
            }
        }
        println!("    {}", line(&summary));
        self.report.push(summary);
        self.at += 1;
    }

    fn stop_page(&mut self) {
        if let Some(mut page) = self.page.take() {
            let _ = page.chrome.kill();
            let _ = page.chrome.wait();
            let _ = std::fs::remove_dir_all(&page.profile);
        }
    }

    fn finish(&mut self) {
        let out = &self.options.out;
        let all = json!({ "machine": self.machine, "goalFps": GOAL, "runs": self.report, "passes": self.passes });
        std::fs::write(out.join("results.json"), serde_json::to_string_pretty(&all).unwrap()).expect("results.json");
        let text = report(&all);
        std::fs::write(out.join("results.txt"), &text).expect("results.txt");
        println!("\n{text}");
    }
}

fn line(r: &Value) -> String {
    if let Some(e) = r["errors"].as_array().filter(|e| !e.is_empty()) {
        return format!("problem: {e:?}");
    }
    let ms = &r["frameMs"];
    let mut text = format!(
        "{} FPS, frame ms {} / {} / {}, late {}%, uneven {}%",
        r["fps"], ms["p50"], ms["p95"], ms["p99"], r["latePercent"], r["unevenPercent"]
    );
    for (key, name) in [("gpuMs", "graphics card ms"), ("handOverMs", "handing over ms")] {
        if r[key].is_object() {
            text += &format!(", {name} {} / {}", r[key]["p50"], r[key]["p95"]);
        }
    }
    text
}

fn report(all: &Value) -> String {
    let m = &all["machine"];
    let mut text = format!(
        "Verdun: native Rust against the browser\n{} ({}), display {} Hz, {}x{} pixels, {} draws and {} triangles a frame\n\nFrame ms are middle / 95% / 99%. \"Late\" missed 72 FPS.\n",
        m["card"].as_str().unwrap_or("?"),
        m["driver"].as_str().unwrap_or(""),
        m["displayHz"],
        m["pixels"][0],
        m["pixels"][1],
        m["drawsPerFrame"],
        m["trianglesPerFrame"],
    );
    for r in all["runs"].as_array().unwrap() {
        text += &format!("{:<16} {}\n", r["label"].as_str().unwrap_or("?"), line(r));
    }
    text += "\nGraphics card time by pass, ms (middle / 95%)\n";
    for p in all["passes"].as_array().unwrap() {
        let n = p["ms"]["p50"].as_f64().unwrap_or(0.0);
        if n >= 0.05 {
            text += &format!("{:>3} {:<34} {} / {}\n", p["place"], p["target"].as_str().unwrap_or("?"), round(n), p["ms"]["p95"]);
        }
    }
    text
}

/// Sleeps most of the way, then spins: a sleep can overrun by a millisecond.
fn wait_until(t: Instant) {
    loop {
        let left = t.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return;
        }
        if left > Duration::from_millis(3) {
            std::thread::sleep(left - Duration::from_millis(2));
        } else {
            std::hint::spin_loop();
        }
    }
}

/// The browser as `npm run profile` opens it: a fresh profile, a real window, nothing throttled.
fn open_chrome(profile: &Path, url: &str) -> std::io::Result<std::process::Child> {
    let chrome = std::env::var("CHROME_PATH").unwrap_or_else(|_| "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome".into());
    let extra = std::env::var("CHROME_FLAGS").unwrap_or_default();
    std::process::Command::new(chrome)
        .arg(format!("--user-data-dir={}", profile.display()))
        .args([
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-extensions",
            "--disable-default-apps",
            "--disable-sync",
            "--disable-component-update",
            "--disable-features=Translate,MediaRouter,OptimizationHints",
            "--mute-audio",
            "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding",
            "--disable-backgrounding-occluded-windows",
            "--ignore-gpu-blocklist",
            "--enable-gpu-rasterization",
            "--window-size=1600,900",
            "--window-position=0,0",
        ])
        .args(extra.split_whitespace())
        .arg(url)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
}

fn open(adapter: &Adapter) -> (Device, Queue) {
    let wanted = Features::TIMESTAMP_QUERY
        | Features::SHADER_F16
        | Features::FLOAT32_FILTERABLE
        | Features::RG11B10UFLOAT_RENDERABLE
        | Features::DEPTH_CLIP_CONTROL
        | Features::INDIRECT_FIRST_INSTANCE;
    pollster::block_on(adapter.request_device(&DeviceDescriptor {
        required_features: adapter.features() & wanted,
        required_limits: adapter.limits(),
        ..Default::default()
    }))
    .expect("the graphics card")
}

/// `--shots 0,5`: draws up to those frames without a window and saves them, to hold against the game's.
fn stills(recording: Recording, shots: &[usize], out: &Path) {
    let instance = Instance::default();
    let adapter = pollster::block_on(instance.request_adapter(&Default::default())).expect("a graphics card");
    println!("{:?}", adapter.get_info());
    let (device, queue) = open(&adapter);
    let screen = device.create_texture(&TextureDescriptor {
        label: None,
        size: Extent3d { width: recording.width, height: recording.height, depth_or_array_layers: 1 },
        mip_level_count: 1,
        sample_count: 1,
        dimension: TextureDimension::D2,
        format: convert::name(&recording.format.clone().into()),
        usage: TextureUsages::RENDER_ATTACHMENT | TextureUsages::COPY_SRC,
        view_formats: &[],
        texture_binding_view_dimension: None,
    });
    let mut player = Player::new(device, queue, recording, |s| println!("{s}"));
    for i in 0..=*shots.iter().max().unwrap() {
        player.draw(i, &screen, Timing::Passes, i);
        let _ = player.device.poll(PollType::wait_indefinitely());
        if shots.contains(&i) {
            save(&player, &screen, &out.join(format!("native-{i}.png")));
        }
    }
}

fn save(p: &Player, t: &Texture, file: &Path) {
    let (w, h) = (t.width(), t.height());
    let row = (w * 4).next_multiple_of(256);
    let buffer = p.device.create_buffer(&BufferDescriptor {
        label: None,
        size: (row * h) as u64,
        usage: BufferUsages::COPY_DST | BufferUsages::MAP_READ,
        mapped_at_creation: false,
    });
    let mut encoder = p.device.create_command_encoder(&Default::default());
    let layout = TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: None };
    encoder.copy_texture_to_buffer(t.as_image_copy(), TexelCopyBufferInfo { buffer: &buffer, layout }, t.size());
    p.queue.submit([encoder.finish()]);
    buffer.map_async(MapMode::Read, .., |r| r.expect("the picture"));
    let _ = p.device.poll(PollType::wait_indefinitely());
    let data = buffer.slice(..).get_mapped_range().expect("the picture");
    let blue_first = t.format().remove_srgb_suffix() == TextureFormat::Bgra8Unorm;
    let mut rgb = Vec::with_capacity((w * h * 3) as usize);
    for y in 0..h {
        for x in 0..w {
            let at = (y * row + x * 4) as usize;
            let c = &data[at..at + 3];
            rgb.extend(if blue_first { [c[2], c[1], c[0]] } else { [c[0], c[1], c[2]] });
        }
    }
    let mut png = png::Encoder::new(std::fs::File::create(file).expect("a picture file"), w, h);
    png.set_color(png::ColorType::Rgb);
    png.write_header().and_then(|mut w| w.write_image_data(&rgb)).expect("the picture");
}
