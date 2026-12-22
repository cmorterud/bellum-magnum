//! A small web server on this machine only. It gives Chrome the browser player,
//! the recording and the game itself, and takes back what they measured.

use crate::recording::Recording;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc::Sender;
use std::sync::Arc;

pub struct Files {
    pub bytes: Arc<Vec<u8>>,
    pub blob: (usize, usize),
    pub frames: Vec<(usize, usize)>,
    pub web: PathBuf,
    pub game: PathBuf,
}

impl Files {
    pub fn of(recording: &Recording, home: &Path) -> Self {
        Files {
            bytes: recording.bytes.clone(),
            blob: recording.blob_range(),
            frames: recording.frame_ranges.clone(),
            web: home.join("web"),
            game: home.join("game"),
        }
    }
}

pub fn start(files: Files, results: Sender<(String, Vec<u8>)>) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a local port");
    let port = listener.local_addr().unwrap().port();
    let files = Arc::new(files);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let (files, results) = (files.clone(), results.clone());
            std::thread::spawn(move || {
                let _ = serve(stream, &files, &results);
            });
        }
    });
    port
}

fn serve(stream: TcpStream, files: &Files, results: &Sender<(String, Vec<u8>)>) -> std::io::Result<()> {
    stream.set_nodelay(true)?;
    let mut input = BufReader::new(stream.try_clone()?);
    let mut stream = stream;
    loop {
        let mut line = String::new();
        if input.read_line(&mut line)? == 0 {
            return Ok(());
        }
        let mut words = line.split_whitespace();
        let (method, path) = (words.next().unwrap_or("").to_owned(), words.next().unwrap_or("/").to_owned());
        let mut length = 0;
        loop {
            let mut header = String::new();
            input.read_line(&mut header)?;
            if header.trim().is_empty() {
                break;
            }
            if let Some((name, value)) = header.split_once(':') {
                if name.eq_ignore_ascii_case("content-length") {
                    length = value.trim().parse().unwrap_or(0);
                }
            }
        }
        let path = path.split('?').next().unwrap_or("/").to_owned();
        if method == "POST" {
            let mut body = vec![0; length];
            input.read_exact(&mut body)?;
            let _ = results.send((path, body));
            answer(&mut stream, "200 OK", "text/plain", b"ok")?;
            continue;
        }
        let all = &files.bytes[..];
        if path == "/recording/head" {
            answer(&mut stream, "200 OK", "application/json", &all[4..files.blob.0])?;
        } else if path == "/recording/blob" {
            answer(&mut stream, "200 OK", "application/octet-stream", &all[files.blob.0..files.blob.1])?;
        } else if let Some(n) = path.strip_prefix("/recording/frame/").and_then(|n| n.parse::<usize>().ok()) {
            match files.frames.get(n) {
                Some((from, to)) => answer(&mut stream, "200 OK", "application/octet-stream", &all[*from..*to])?,
                None => answer(&mut stream, "404 Not Found", "text/plain", b"")?,
            }
        } else {
            let (root, rest) = match path.strip_prefix("/sector-control/") {
                Some(rest) => (&files.game, rest.to_owned()),
                None => (&files.web, path[1..].to_owned()),
            };
            let rest = if rest.is_empty() || rest.ends_with('/') { format!("{rest}index.html") } else { rest };
            let inside = Path::new(&rest).components().all(|c| matches!(c, Component::Normal(_)));
            match std::fs::read(root.join(&rest)) {
                // The game's page gets the script that plays and measures it.
                Ok(body) if path == "/sector-control/" => {
                    let page = String::from_utf8_lossy(&body).replacen("</head>", "<script src=\"/game-run.js\"></script></head>", 1);
                    answer(&mut stream, "200 OK", kind("index.html"), page.as_bytes())?
                }
                Ok(body) if inside => answer(&mut stream, "200 OK", kind(&rest), &body)?,
                _ => answer(&mut stream, "404 Not Found", "text/plain", b"")?,
            }
        }
    }
}

fn kind(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript",
        "css" => "text/css",
        "json" => "application/json",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" => "image/jpeg",
        "glb" => "model/gltf-binary",
        "wav" => "audio/wav",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn answer(stream: &mut TcpStream, status: &str, kind: &str, body: &[u8]) -> std::io::Result<()> {
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\n\r\n", body.len())?;
    stream.write_all(body)
}
