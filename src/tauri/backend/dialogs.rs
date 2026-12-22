#[tauri::command(async)]
pub fn save_fen_dialog(content: String) -> Result<Option<String>, String> {
    let path = rfd::FileDialog::new()
        .add_filter("FEN 文件", &["fen", "txt"])
        .set_title("保存中国象棋 FEN")
        .set_file_name("chess.fen")
        .save_file();
    match path {
        Some(p) => {
            std::fs::write(&p, content).map_err(|e| e.to_string())?;
            Ok(Some(p.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

#[tauri::command(async)]
pub fn open_fen_dialog() -> Result<Option<String>, String> {
    let path = rfd::FileDialog::new()
        .add_filter("FEN 文件", &["fen", "txt"])
        .set_title("打开中国象棋 FEN")
        .pick_file();
    match path {
        Some(p) => Ok(Some(
            std::fs::read_to_string(&p).map_err(|e| e.to_string())?,
        )),
        None => Ok(None),
    }
}
