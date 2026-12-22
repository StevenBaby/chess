#[tauri::command]
pub fn open_devtools(window: tauri::WebviewWindow) {
    window.open_devtools();
}

#[tauri::command]
pub fn set_main_menu_visible(window: tauri::WebviewWindow, visible: bool) -> Result<(), String> {
    if visible {
        window.show_menu().map_err(|e| e.to_string())
    } else {
        window.hide_menu().map_err(|e| e.to_string())
    }
}
