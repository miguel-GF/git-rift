/// Runs `git -C <repo> show <rev_path>` and returns the raw bytes as a lowercase hex string.
/// This sidesteps Tauri's shell plugin converting stdout to a lossy UTF-8 string, which
/// would corrupt binary files like PNG/JPG.
#[tauri::command]
fn git_show_hex(repo: String, rev_path: String) -> Result<String, String> {
    let out = std::process::Command::new("git")
        .args(["-C", &repo, "show", &rev_path])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    let mut hex = String::with_capacity(out.stdout.len() * 2);
    use std::fmt::Write;
    for b in &out.stdout {
        write!(&mut hex, "{:02x}", b).unwrap();
    }
    Ok(hex)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![git_show_hex])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
