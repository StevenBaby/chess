#[tauri::command(async)]
pub fn list_system_fonts() -> Vec<String> {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut names: Vec<String> = db
        .faces()
        .filter_map(|face| face.families.first().map(|(name, _)| name.clone()))
        .collect();
    names.sort_by_key(|n| n.to_lowercase());
    names.dedup();
    names
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn system_fonts_available() {
        let fonts = super::list_system_fonts();
        eprintln!("font count: {}", fonts.len());
        eprintln!("sample: {:?}", fonts.iter().take(8).collect::<Vec<_>>());
        assert!(
            fonts.len() > 10,
            "expected many system fonts, got {}",
            fonts.len()
        );
    }
}
