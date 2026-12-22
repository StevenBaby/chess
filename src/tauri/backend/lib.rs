mod clipboard;
mod dialogs;
mod engine;
mod fonts;
mod menu;
mod window;
mod window_state;

use tauri::{Emitter, Manager};

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            fonts::list_system_fonts,
            menu::sync_menu_checks,
            window::open_devtools,
            window::set_main_menu_visible,
            engine::engine_connect,
            engine::engine_bestmove,
            engine::list_local_engines,
            engine::engines_hint,
            dialogs::save_fen_dialog,
            dialogs::open_fen_dialog,
            clipboard::read_clipboard,
            engine::engine_eval,
            engine::browse_engine_file
        ])
        .setup(|app| {
            let handle = app.handle();
            let (menu, checks) = menu::build_menu(handle)?;
            app.set_menu(menu)?;
            app.manage(engine::EngineState::new());
            app.manage(checks);
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_title(&format!("中国象棋v{}", app.package_info().version));
            }
            window_state::restore_window_state(app);
            // 窗口先隐藏创建，恢复位置/尺寸后再显示，避免启动时从默认位置跳到上次位置
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            window_state::on_window_event(window, event);
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref().to_string();
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.emit("menu", id);
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(state) = app_handle.try_state::<engine::EngineState>() {
                    state.kill_all();
                }
            }
        });
}
