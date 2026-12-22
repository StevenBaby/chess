use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc;
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, State};

/* ---------------- 引擎（UCI / UCCI） ---------------- */

struct EngineProc {
    child: Child,
    stdin: ChildStdin,
    lines: mpsc::Receiver<String>,
    protocol: &'static str,
}

pub struct EngineState(Mutex<std::collections::HashMap<String, EngineProc>>);

fn spawn_engine(path: &str) -> Result<EngineProc, String> {
    let mut cmd = Command::new(path);
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    if let Some(dir) = Path::new(path).parent() {
        cmd.current_dir(dir);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("无法启动引擎：{e}"))?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| "无法写入引擎标准输入".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法读取引擎输出".to_string())?;
    let (tx, rx) = mpsc::channel::<String>();
    thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        let mut buf: Vec<u8> = Vec::new();
        loop {
            buf.clear();
            match reader.read_until(b'\n', &mut buf) {
                Ok(0) => break,
                Ok(_) => {
                    let mut bytes: &[u8] = &buf;
                    if let Some(b) = bytes.strip_suffix(b"\n") {
                        bytes = b;
                    }
                    if let Some(b) = bytes.strip_suffix(b"\r") {
                        bytes = b;
                    }
                    // 国产 UCCI 引擎（兵河/象眼等）输出常为 GBK，UTF-8 解不了就回退 GBK
                    let text = match std::str::from_utf8(bytes) {
                        Ok(s) => s.to_string(),
                        Err(_) => {
                            let (cow, _, _) = encoding_rs::GBK.decode(bytes);
                            cow.into_owned()
                        }
                    };
                    if tx.send(text).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
    });
    Ok(EngineProc {
        child,
        stdin,
        lines: rx,
        protocol: "uci",
    })
}

fn engine_write(proc: &mut EngineProc, cmd: &str) -> Result<(), String> {
    proc.stdin
        .write_all(format!("{cmd}\n").as_bytes())
        .map_err(|e| e.to_string())?;
    proc.stdin.flush().map_err(|e| e.to_string())
}

#[cfg_attr(not(test), allow(dead_code))]
fn engine_wait(
    proc: &EngineProc,
    pred: impl Fn(&str) -> bool,
    timeout: Duration,
) -> Option<String> {
    engine_wait_with(proc, pred, timeout, |_| {})
}

fn engine_wait_with(
    proc: &EngineProc,
    pred: impl Fn(&str) -> bool,
    timeout: Duration,
    mut on_line: impl FnMut(&str),
) -> Option<String> {
    let deadline = Instant::now() + timeout;
    loop {
        let now = Instant::now();
        if now >= deadline {
            return None;
        }
        match proc.lines.recv_timeout(deadline - now) {
            Ok(line) => {
                on_line(line.trim());
                if pred(line.trim()) {
                    return Some(line);
                }
            }
            Err(_) => return None,
        }
    }
}

fn engine_handshake(
    proc: &mut EngineProc,
    on_line: &mut dyn FnMut(&str),
) -> Result<String, String> {
    let mut name = String::new();
    let mut protocol = "";

    let mut emit = |l: &str| {
        let t = l.trim();
        if t.is_empty()
            || t.starts_with("option ")
            || t.starts_with("id author")
            || t.to_lowercase().contains("unknown command")
        {
            return;
        }
        on_line(t);
    };

    // 先试 UCCI：国产 UCCI 引擎（兵河/旋风/象眼）对 uci 命令可能不响应甚至退出
    engine_write(proc, "ucci")?;
    let deadline = Instant::now() + Duration::from_secs(3);
    while Instant::now() < deadline {
        match proc.lines.recv_timeout(Duration::from_millis(200)) {
            Ok(line) => {
                let l = line.trim();
                emit(l);
                if let Some(rest) = l.strip_prefix("id name ") {
                    name = rest.trim().to_string();
                } else if let Some(rest) = l.strip_prefix("name ") {
                    if name.is_empty() {
                        name = rest.trim().to_string();
                    }
                }
                if l == "ucciok" {
                    protocol = "ucci";
                    break;
                }
                if l.to_lowercase().contains("unknown") {
                    break;
                }
            }
            Err(_) => continue,
        }
    }

    // 非 UCCI（如皮卡鱼）：按 UCI 握手
    if protocol.is_empty() {
        engine_write(proc, "uci")?;
        let deadline = Instant::now() + Duration::from_secs(8);
        while Instant::now() < deadline {
            match proc.lines.recv_timeout(Duration::from_millis(200)) {
                Ok(line) => {
                    let l = line.trim();
                    emit(l);
                    if let Some(rest) = l.strip_prefix("id name ") {
                        name = rest.trim().to_string();
                    } else if let Some(rest) = l.strip_prefix("name ") {
                        if name.is_empty() {
                            name = rest.trim().to_string();
                        }
                    }
                    if l == "uciok" {
                        protocol = "uci";
                        break;
                    }
                    if l == "ucciok" {
                        protocol = "ucci";
                        break;
                    }
                }
                Err(_) => continue,
            }
        }
    }

    if protocol.is_empty() {
        return Err("引擎未响应 uci/ucci 握手（仅支持 UCI/UCCI 引擎）".into());
    }
    proc.protocol = protocol;

    if protocol == "ucci" {
        let _ = engine_write(proc, "setoption usemillisec true");
    }
    if engine_write(proc, "isready").is_ok() {
        let _ = engine_wait_with(proc, |l| l == "readyok", Duration::from_secs(20), &mut emit);
    }
    Ok(name)
}

fn engine_slot(slot: &str) -> String {
    match slot {
        "red" => "red".to_string(),
        "hint" => "hint".to_string(),
        "analysis" => "analysis".to_string(),
        _ => "black".to_string(),
    }
}

#[tauri::command(async)]
pub fn engine_connect(
    state: State<'_, EngineState>,
    app: tauri::AppHandle,
    slot: String,
    path: String,
) -> Result<String, String> {
    let slot = engine_slot(&slot);
    let mut guard = state.0.lock().unwrap();
    if let Some(mut old) = guard.remove(&slot) {
        let _ = engine_write(&mut old, "quit");
        let _ = old.child.kill();
        let _ = old.child.wait();
    }

    let mut proc = spawn_engine(path.trim())?;

    let emit_slot = slot.clone();
    let mut emit = |line: &str| {
        let _ = app.emit(
            "engine_output",
            serde_json::json!({ "slot": emit_slot, "line": line }),
        );
    };
    let name = match engine_handshake(&mut proc, &mut emit) {
        Ok(name) => name,
        Err(err) => {
            let _ = proc.child.kill();
            let _ = proc.child.wait();
            return Err(err);
        }
    };

    let label = if name.is_empty() {
        "引擎就绪".to_string()
    } else {
        format!("引擎就绪：{name}")
    };
    guard.insert(slot, proc);
    Ok(label)
}

#[tauri::command(async)]
pub fn engine_bestmove(
    state: State<'_, EngineState>,
    app: tauri::AppHandle,
    slot: String,
    fen: String,
    movetime: u64,
    mode: Option<String>,
    depth: Option<u32>,
) -> Result<String, String> {
    let slot = engine_slot(&slot);
    let mut guard = state.0.lock().unwrap();
    let proc = guard
        .get_mut(&slot)
        .ok_or_else(|| "引擎尚未连接".to_string())?;

    while proc.lines.try_recv().is_ok() {}

    let ms = movetime.clamp(100, 60_000);
    let depth_mode = mode.as_deref() == Some("depth") && depth.unwrap_or(0) > 0;
    let depth_value = depth.unwrap_or(0).clamp(1, 60);
    if proc.protocol == "ucci" {
        engine_write(proc, &format!("position fen {fen}"))?;
        if depth_mode {
            engine_write(proc, &format!("go depth {depth_value}"))?;
        } else {
            engine_write(proc, &format!("go time {ms}"))?;
        }
    } else {
        engine_write(proc, "ucinewgame")?;
        engine_write(proc, &format!("position fen {fen}"))?;
        if depth_mode {
            engine_write(proc, &format!("go depth {depth_value}"))?;
        } else {
            engine_write(proc, &format!("go movetime {ms}"))?;
        }
    }

    let emit_slot = slot.clone();
    let mut emit = |line: &str| {
        if !line.is_empty() {
            let _ = app.emit(
                "engine_output",
                serde_json::json!({ "slot": emit_slot, "line": line }),
            );
        }
    };
    let line = engine_wait_with(
        proc,
        |l| l.starts_with("bestmove") || l == "nobestmove",
        Duration::from_millis(if depth_mode { 180_000 } else { ms + 30_000 }),
        &mut emit,
    )
    .ok_or_else(|| "引擎思考超时".to_string())?;
    let trimmed = line.trim();
    if trimmed == "nobestmove" {
        return Err("引擎没有给出着法".to_string());
    }
    let tokens: Vec<&str> = trimmed.split_whitespace().collect();
    let mv = tokens.get(1).copied().unwrap_or("");
    if mv.is_empty() || mv == "(none)" || mv == "resign" {
        return Err("引擎没有给出着法".to_string());
    }
    Ok(mv.to_string())
}

#[derive(serde::Serialize)]
pub struct EvalResult {
    cp: Option<i32>,
    mate: Option<i32>,
    depth: u32,
    bestmove: String,
}

#[tauri::command(async)]
pub fn engine_eval(
    state: State<'_, EngineState>,
    slot: String,
    fen: String,
    movetime: u64,
    mode: Option<String>,
    depth: Option<u32>,
) -> Result<EvalResult, String> {
    let slot = engine_slot(&slot);
    let mut guard = state.0.lock().unwrap();
    let proc = guard
        .get_mut(&slot)
        .ok_or_else(|| "引擎尚未连接".to_string())?;

    while proc.lines.try_recv().is_ok() {}

    let ms = movetime.clamp(50, 60_000);
    let depth_mode = mode.as_deref() == Some("depth") && depth.unwrap_or(0) > 0;
    let depth_value = depth.unwrap_or(0).clamp(1, 60);
    if proc.protocol == "ucci" {
        engine_write(proc, &format!("position fen {fen}"))?;
        if depth_mode {
            engine_write(proc, &format!("go depth {depth_value}"))?;
        } else {
            engine_write(proc, &format!("go time {ms}"))?;
        }
    } else {
        engine_write(proc, "ucinewgame")?;
        engine_write(proc, &format!("position fen {fen}"))?;
        if depth_mode {
            engine_write(proc, &format!("go depth {depth_value}"))?;
        } else {
            engine_write(proc, &format!("go movetime {ms}"))?;
        }
    }

    let mut cp: Option<i32> = None;
    let mut mate: Option<i32> = None;
    let mut reached_depth: u32 = 0;
    let mut bestmove = String::new();
    let deadline = Instant::now()
        + Duration::from_millis(if depth_mode { 180_000 } else { ms + 30_000 });
    loop {
        let now = Instant::now();
        if now >= deadline {
            return Err("引擎思考超时".to_string());
        }
        match proc.lines.recv_timeout(deadline - now) {
            Ok(line) => {
                let l = line.trim();
                if l.starts_with("info") {
                    let toks: Vec<&str> = l.split_whitespace().collect();
                    let mut i = 0;
                    while i < toks.len() {
                        if toks[i] == "depth" && i + 1 < toks.len() {
                            if let Ok(d) = toks[i + 1].parse::<u32>() {
                                reached_depth = d;
                            }
                        }
                        if toks[i] == "score" && i + 1 < toks.len() {
                            if toks[i + 1] == "cp" && i + 2 < toks.len() {
                                if let Ok(v) = toks[i + 2].parse::<i32>() {
                                    cp = Some(v);
                                    mate = None;
                                }
                            } else if toks[i + 1] == "mate" && i + 2 < toks.len() {
                                if let Ok(v) = toks[i + 2].parse::<i32>() {
                                    mate = Some(v);
                                    cp = None;
                                }
                            } else if let Ok(v) = toks[i + 1].parse::<i32>() {
                                // UCCI 里可能直接是 score N
                                cp = Some(v);
                                mate = None;
                            }
                        }
                        i += 1;
                    }
                } else if l == "nobestmove" {
                    bestmove = "(none)".to_string();
                    break;
                } else if l.starts_with("bestmove") {
                    let toks: Vec<&str> = l.split_whitespace().collect();
                    bestmove = toks.get(1).copied().unwrap_or("").to_string();
                    break;
                }
            }
            Err(_) => return Err("引擎思考超时".to_string()),
        }
    }
    if bestmove.is_empty() {
        return Err("引擎没有给出着法".to_string());
    }
    Ok(EvalResult {
        cp,
        mate,
        depth: reached_depth,
        bestmove,
    })
}

#[derive(serde::Serialize)]
pub struct LocalEngine {
    name: String,
    rel: String,
    path: String,
    title: String,
}

fn bundled_engine_files() -> Vec<(&'static str, &'static [u8])> {
    vec![
        (
            "binghe/binghe.exe",
            include_bytes!("../../../engines/binghe/binghe.exe"),
        ),
        (
            "binghe/BOOK.DAT",
            include_bytes!("../../../engines/binghe/BOOK.DAT"),
        ),
        (
            "cyclone/cyclone.exe",
            include_bytes!("../../../engines/cyclone/cyclone.exe"),
        ),
        (
            "cyclone/cyclone.bin",
            include_bytes!("../../../engines/cyclone/cyclone.bin"),
        ),
        (
            "eleeye/eleeye.exe",
            include_bytes!("../../../engines/eleeye/eleeye.exe"),
        ),
        (
            "eleeye/ecco.dll",
            include_bytes!("../../../engines/eleeye/ecco.dll"),
        ),
        (
            "eleeye/evaluate.dll",
            include_bytes!("../../../engines/eleeye/evaluate.dll"),
        ),
        (
            "eleeye/book.dat",
            include_bytes!("../../../engines/eleeye/book.dat"),
        ),
    ]
}

const BUNDLED_ENGINES_MARKER: &str = ".bundled-v2";
static EXTRACT_LOCK: Mutex<()> = Mutex::new(());

fn ensure_bundled_engines_in(dir: &Path) -> Result<(), String> {
    let _guard = EXTRACT_LOCK.lock().unwrap();
    if dir.join(BUNDLED_ENGINES_MARKER).is_file() {
        return Ok(());
    }
    // 清理旧版本解压出来的内置引擎（例如之前内置过的皮卡鱼）
    if dir.exists() {
        let _ = std::fs::remove_dir_all(dir);
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for (rel, bytes) in bundled_engine_files() {
        let p = dir.join(rel);
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(&p, bytes).map_err(|e| e.to_string())?;
    }
    std::fs::write(dir.join(BUNDLED_ENGINES_MARKER), "1").map_err(|e| e.to_string())?;
    Ok(())
}

fn bundled_engines_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    let base = app.path().app_local_data_dir().ok()?.join("engines");
    match ensure_bundled_engines_in(&base) {
        Ok(()) => Some(base),
        Err(err) => {
            eprintln!("bundled engines extract failed: {err}");
            None
        }
    }
}

fn collect_exes(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 3 {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_exes(&p, depth + 1, out);
        } else if let Some(ext) = p.extension() {
            if ext.eq_ignore_ascii_case("exe") {
                out.push(p);
            }
        }
    }
}

fn engine_display_title(stem: &str) -> String {
    match stem.to_ascii_lowercase().as_str() {
        "pikafish-windows-x86-64-universal" | "pikafish" => "皮卡鱼 2026-09-06".to_string(),
        "binghe" => "兵河五四 1.20".to_string(),
        "cyclone" => "象棋旋风 0.55".to_string(),
        "eleeye" => "象棋巫师 3.21".to_string(),
        _ => stem.to_string(),
    }
}

fn scan_engine_dirs(dirs: &[PathBuf]) -> Vec<LocalEngine> {
    let mut out: Vec<LocalEngine> = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    for dir in dirs {
        if !dir.is_dir() {
            continue;
        }
        let mut exes = Vec::new();
        collect_exes(dir, 0, &mut exes);
        exes.sort();
        for p in exes {
            let rel = p
                .strip_prefix(dir)
                .unwrap_or(&p)
                .to_string_lossy()
                .replace('\\', "/");
            let stem = p
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            if !seen.insert(stem.to_lowercase()) {
                continue;
            }
            let title = engine_display_title(&stem);
            out.push(LocalEngine {
                name: stem,
                rel,
                path: p.to_string_lossy().replace('\\', "/"),
                title,
            });
        }
    }
    fn priority(name: &str) -> u8 {
        let n = name.to_lowercase();
        if n.contains("pikafish") {
            0
        } else if n == "binghe" {
            1
        } else if n == "cyclone" {
            2
        } else if n == "eleeye" {
            3
        } else {
            10
        }
    }
    out.sort_by(|a, b| {
        priority(&a.name)
            .cmp(&priority(&b.name))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    out
}

#[tauri::command(async)]
pub fn list_local_engines(app: tauri::AppHandle) -> Vec<LocalEngine> {
    // 只列出内置打包的引擎；用户自己的引擎通过“浏览引擎…”加载
    let mut dirs = Vec::new();
    if let Some(b) = bundled_engines_dir(&app) {
        dirs.push(b);
    }
    scan_engine_dirs(&dirs)
}

#[tauri::command]
pub fn engines_hint() -> String {
    "已内置 4 个引擎；也可以把其他引擎放到 exe 同目录的 engines 文件夹".to_string()
}

#[tauri::command(async)]
pub fn browse_engine_file() -> Result<Option<String>, String> {
    let path = rfd::FileDialog::new()
        .add_filter("可执行文件", &["exe"])
        .set_title("选择引擎")
        .pick_file();
    Ok(path.map(|p| p.to_string_lossy().replace('\\', "/")))
}

impl EngineState {
    pub fn new() -> Self {
        EngineState(Mutex::new(std::collections::HashMap::new()))
    }

    /// 退出程序时强制结束所有引擎子进程
    pub fn kill_all(&self) {
        let mut guard = match self.0.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        for (_, mut proc) in guard.drain() {
            let _ = engine_write(&mut proc, "quit");
            let _ = proc.child.kill();
            let _ = proc.child.wait();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn binghe_engine_works() {
        let dir = std::env::temp_dir().join("chess-bundled-engines-test");
        super::ensure_bundled_engines_in(&dir).expect("extract bundled engines");
        let engines = super::scan_engine_dirs(&[dir]);
        let engine = engines
            .iter()
            .find(|e| e.name.eq_ignore_ascii_case("binghe"))
            .expect("binghe bundled");
        assert_eq!(engine.title, "兵河五四 1.20");
        let mut proc = super::spawn_engine(&engine.path).expect("spawn binghe");
        let name = super::engine_handshake(&mut proc, &mut |_| {}).expect("binghe handshake");
        eprintln!("binghe protocol={} name={}", proc.protocol, name);
        assert_eq!(proc.protocol, "ucci");
        assert!(name.to_lowercase().contains("binghe"), "name={name}");
        let fen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
        super::engine_write(&mut proc, &format!("position fen {fen}")).unwrap();
        super::engine_write(&mut proc, "go time 400").unwrap();
        let bm = super::engine_wait(
            &proc,
            |l| l.starts_with("bestmove"),
            Duration::from_secs(15),
        );
        eprintln!("binghe time bestmove: {:?}", bm);
        assert!(bm.is_some(), "binghe no bestmove (time)");
        super::engine_write(&mut proc, &format!("position fen {fen}")).unwrap();
        super::engine_write(&mut proc, "go depth 5").unwrap();
        let bm2 = super::engine_wait(
            &proc,
            |l| l.starts_with("bestmove"),
            Duration::from_secs(30),
        );
        eprintln!("binghe depth bestmove: {:?}", bm2);
        assert!(bm2.is_some(), "binghe no bestmove (depth)");
        let _ = super::engine_write(&mut proc, "quit");
        let _ = proc.child.kill();
        let _ = proc.child.wait();
    }
}
