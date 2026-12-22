use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{App, AppHandle, Manager, PhysicalPosition, PhysicalSize, Window, WindowEvent};

#[derive(Serialize, Deserialize)]
struct WindowState {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    maximized: bool,
}

fn state_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("window-state.json"))
}

fn save_window_state(window: &Window) {
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let Ok(pos) = window.outer_position() else {
        return;
    };
    let Ok(size) = window.inner_size() else {
        return;
    };
    if size.width < 200 || size.height < 200 {
        return;
    }
    let state = WindowState {
        x: pos.x,
        y: pos.y,
        width: size.width,
        height: size.height,
        maximized,
    };
    let app = window.app_handle();
    let Some(path) = state_path(app) else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string(&state) {
        let _ = fs::write(path, json);
    }
}

fn is_visible_on_monitor(app: &App, state: &WindowState) -> bool {
    let Ok(monitors) = app.available_monitors() else {
        return false;
    };
    if monitors.is_empty() {
        return false;
    }
    let wx1 = state.x;
    let wy1 = state.y;
    let wx2 = state.x + state.width as i32;
    let wy2 = state.y + state.height as i32;
    for m in monitors {
        let wa = m.work_area();
        let mx1 = wa.position.x;
        let my1 = wa.position.y;
        let mx2 = mx1 + wa.size.width as i32;
        let my2 = my1 + wa.size.height as i32;
        let ix = (wx2.min(mx2) - wx1.max(mx1)).max(0);
        let iy = (wy2.min(my2) - wy1.max(my1)).max(0);
        // 至少露出足够区域，并且窗口左上标题栏区域在可见工作区内
        let title_x = state.x + 80;
        let title_y = state.y + 30;
        let title_visible =
            title_x >= mx1 && title_x <= mx2 && title_y >= my1 && title_y <= my2;
        if ix >= 160 && iy >= 80 && title_visible {
            return true;
        }
    }
    false
}

pub fn restore_window_state(app: &App) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let Some(path) = state_path(app.handle()) else {
        return;
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return;
    };
    let Ok(state) = serde_json::from_str::<WindowState>(&raw) else {
        return;
    };
    if state.width < 200 || state.height < 200 {
        return;
    }
    if state.maximized {
        let _ = win.maximize();
        return;
    }
    if !is_visible_on_monitor(app, &state) {
        // 上次的位置已经无法显示（比如显示器被拔掉/分辨率变了），使用默认窗口状态
        return;
    }
    let _ = win.set_position(PhysicalPosition::new(state.x, state.y));
    let _ = win.set_size(PhysicalSize::new(state.width, state.height));
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { .. } = event {
        if window.label() == "main" {
            save_window_state(window);
        }
    }
}
