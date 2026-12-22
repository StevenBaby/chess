use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, State};

pub struct MenuChecks {
    themes: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    boards: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    pieces: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    flip: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    sidebar: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    left_sidebar: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    sound: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    main_menu: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    assist_themes: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    assist_moves: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
    assist_captures: Mutex<Vec<CheckMenuItem<tauri::Wry>>>,
}

#[tauri::command]
pub fn sync_menu_checks(state: State<'_, MenuChecks>, group: String, id: String) {
    let items = match group.as_str() {
        "theme" => state.themes.lock().unwrap(),
        "board" => state.boards.lock().unwrap(),
        "piece" => state.pieces.lock().unwrap(),
        "flip" => state.flip.lock().unwrap(),
        "sidebar" => state.sidebar.lock().unwrap(),
        "left_sidebar" => state.left_sidebar.lock().unwrap(),
        "sound" => state.sound.lock().unwrap(),
        "main_menu" => state.main_menu.lock().unwrap(),
        "assist_theme" => state.assist_themes.lock().unwrap(),
        "assist_moves" => state.assist_moves.lock().unwrap(),
        "assist_captures" => state.assist_captures.lock().unwrap(),
        _ => return,
    };
    for item in items.iter() {
        let _ = item.set_checked(item.id().as_ref() == id);
    }
}

pub fn build_menu(handle: &AppHandle) -> tauri::Result<(Menu<tauri::Wry>, MenuChecks)> {
    let settings = MenuItem::with_id(handle, "settings", "设置…", true, Some("CmdOrCtrl+,"))?;
    let quit = PredefinedMenuItem::quit(handle, Some("退出"))?;
    let load_item = MenuItem::with_id(handle, "load_fen", "载入…", true, Some("CmdOrCtrl+O"))?;
    let save_item = MenuItem::with_id(handle, "save_fen", "保存…", true, Some("CmdOrCtrl+S"))?;
    let file_sep = PredefinedMenuItem::separator(handle)?;
    let file_sep2 = PredefinedMenuItem::separator(handle)?;
    let file_menu = Submenu::with_items(
        handle,
        "文件(&F)",
        true,
        &[
            &load_item, &save_item, &file_sep, &settings, &file_sep2, &quit,
        ],
    )?;

    let flip_board = CheckMenuItem::with_id(
        handle,
        "flip_board",
        "翻转棋盘",
        true,
        false,
        Some("CmdOrCtrl+I"),
    )?;
    let sidebar_toggle = CheckMenuItem::with_id(
        handle,
        "sidebar_toggle",
        "右侧侧边栏",
        true,
        false,
        Some("CmdOrCtrl+M"),
    )?;

    let theme_light = CheckMenuItem::with_id(
        handle,
        "theme_light",
        "宣纸（亮色）",
        true,
        true,
        None::<&str>,
    )?;
    let theme_dark = CheckMenuItem::with_id(
        handle,
        "theme_dark",
        "砚墨（暗色）",
        true,
        false,
        None::<&str>,
    )?;
    let theme_jade =
        CheckMenuItem::with_id(handle, "theme_jade", "竹青", true, false, None::<&str>)?;
    let theme_navy =
        CheckMenuItem::with_id(handle, "theme_navy", "靛蓝", true, false, None::<&str>)?;
    let theme_menu = Submenu::with_items(
        handle,
        "主题",
        true,
        &[&theme_light, &theme_dark, &theme_jade, &theme_navy],
    )?;

    let board_paper =
        CheckMenuItem::with_id(handle, "board_paper", "素纸", true, true, None::<&str>)?;
    let board_jade =
        CheckMenuItem::with_id(handle, "board_jade", "青玉", true, false, None::<&str>)?;
    let board_ink = CheckMenuItem::with_id(handle, "board_ink", "墨玉", true, false, None::<&str>)?;
    let board_menu = Submenu::with_items(
        handle,
        "棋盘",
        true,
        &[&board_paper, &board_jade, &board_ink],
    )?;

    let piece_flat =
        CheckMenuItem::with_id(handle, "piece_flat", "简约", true, true, None::<&str>)?;
    let piece_ivory =
        CheckMenuItem::with_id(handle, "piece_ivory", "象牙", true, false, None::<&str>)?;
    let piece_jade =
        CheckMenuItem::with_id(handle, "piece_jade", "青玉", true, false, None::<&str>)?;
    let piece_wood =
        CheckMenuItem::with_id(handle, "piece_wood", "黄杨", true, false, None::<&str>)?;
    let piece_porcelain =
        CheckMenuItem::with_id(handle, "piece_porcelain", "白瓷", true, false, None::<&str>)?;
    let piece_menu = Submenu::with_items(
        handle,
        "棋子",
        true,
        &[
            &piece_flat,
            &piece_ivory,
            &piece_jade,
            &piece_wood,
            &piece_porcelain,
        ],
    )?;

    let left_sidebar_item = CheckMenuItem::with_id(
        handle,
        "left_sidebar_toggle",
        "左侧侧边栏",
        true,
        true,
        Some("CmdOrCtrl+T"),
    )?;
    let sound_item =
        CheckMenuItem::with_id(handle, "sound_toggle", "音效", true, true, None::<&str>)?;
    let main_menu_item = CheckMenuItem::with_id(
        handle,
        "main_menu_toggle",
        "主菜单",
        true,
        true,
        None::<&str>,
    )?;
    let assist_paper = CheckMenuItem::with_id(
        handle,
        "assist_theme_paper",
        "素纸",
        true,
        true,
        None::<&str>,
    )?;
    let assist_ink = CheckMenuItem::with_id(
        handle,
        "assist_theme_ink",
        "水墨",
        true,
        false,
        None::<&str>,
    )?;
    let assist_jade = CheckMenuItem::with_id(
        handle,
        "assist_theme_jade",
        "青玉",
        true,
        false,
        None::<&str>,
    )?;
    let assist_amber = CheckMenuItem::with_id(
        handle,
        "assist_theme_amber",
        "琥珀",
        true,
        false,
        None::<&str>,
    )?;
    let assist_azure = CheckMenuItem::with_id(
        handle,
        "assist_theme_azure",
        "靛蓝",
        true,
        false,
        None::<&str>,
    )?;
    let assist_vermilion = CheckMenuItem::with_id(
        handle,
        "assist_theme_vermilion",
        "朱砂",
        true,
        false,
        None::<&str>,
    )?;
    let assist_moves = CheckMenuItem::with_id(
        handle,
        "assist_moves",
        "显示可走位置",
        true,
        true,
        None::<&str>,
    )?;
    let assist_captures = CheckMenuItem::with_id(
        handle,
        "assist_captures",
        "显示可吃棋子",
        true,
        true,
        None::<&str>,
    )?;
    let assist_sep = PredefinedMenuItem::separator(handle)?;
    let assist_menu = Submenu::with_items(
        handle,
        "辅助标记",
        true,
        &[
            &assist_paper,
            &assist_ink,
            &assist_jade,
            &assist_amber,
            &assist_azure,
            &assist_vermilion,
            &assist_sep,
            &assist_moves,
            &assist_captures,
        ],
    )?;

    let view_sep = PredefinedMenuItem::separator(handle)?;
    let view_menu = Submenu::with_items(
        handle,
        "界面(&V)",
        true,
        &[
            &main_menu_item,
            &flip_board,
            &sidebar_toggle,
            &left_sidebar_item,
            &sound_item,
            &view_sep,
            &theme_menu,
            &board_menu,
            &piece_menu,
            &assist_menu,
        ],
    )?;

    let new_game = MenuItem::with_id(handle, "new_game", "重置", true, Some("CmdOrCtrl+N"))?;
    let hint_item = MenuItem::with_id(handle, "hint", "提示", true, Some("CmdOrCtrl+H"))?;
    let undo_item = MenuItem::with_id(handle, "undo", "悔棋", true, Some("CmdOrCtrl+Z"))?;
    let redo_item = MenuItem::with_id(handle, "redo", "重走", true, Some("CmdOrCtrl+Shift+Z"))?;
    let paste_item = MenuItem::with_id(handle, "paste", "粘贴", true, Some("CmdOrCtrl+V"))?;
    let game_sep = PredefinedMenuItem::separator(handle)?;
    let game_menu = Submenu::with_items(
        handle,
        "对局(&G)",
        true,
        &[
            &new_game,
            &hint_item,
            &undo_item,
            &redo_item,
            &game_sep,
            &paste_item,
        ],
    )?;

    let about = MenuItem::with_id(handle, "about", "关于(&A)", true, None::<&str>)?;
    let help_menu = Submenu::with_items(handle, "帮助(&H)", true, &[&about])?;

    let menu = Menu::with_items(handle, &[&file_menu, &game_menu, &view_menu, &help_menu])?;
    let checks = MenuChecks {
        themes: Mutex::new(vec![theme_light, theme_dark, theme_jade, theme_navy]),
        boards: Mutex::new(vec![board_paper, board_jade, board_ink]),
        pieces: Mutex::new(vec![
            piece_flat,
            piece_ivory,
            piece_jade,
            piece_wood,
            piece_porcelain,
        ]),
        flip: Mutex::new(vec![flip_board]),
        sidebar: Mutex::new(vec![sidebar_toggle]),
        left_sidebar: Mutex::new(vec![left_sidebar_item]),
        sound: Mutex::new(vec![sound_item]),
        main_menu: Mutex::new(vec![main_menu_item]),
        assist_themes: Mutex::new(vec![
            assist_paper,
            assist_ink,
            assist_jade,
            assist_amber,
            assist_azure,
            assist_vermilion,
        ]),
        assist_moves: Mutex::new(vec![assist_moves]),
        assist_captures: Mutex::new(vec![assist_captures]),
    };

    Ok((menu, checks))
}
