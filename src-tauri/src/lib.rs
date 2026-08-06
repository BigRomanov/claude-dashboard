mod claude_data;

use claude_data::{build_dashboard, DashboardData};
use notify::{Event, RecursiveMode, Watcher};
use std::sync::mpsc;
use std::thread;
use tauri::{AppHandle, Emitter};

#[tauri::command]
fn get_dashboard() -> Result<DashboardData, String> {
    Ok(build_dashboard())
}

fn start_file_watcher(app: AppHandle) {
    thread::spawn(move || {
        let (tx, rx) = mpsc::channel::<notify::Result<Event>>();
        let mut watcher = match notify::recommended_watcher(tx) {
            Ok(w) => w,
            Err(e) => {
                eprintln!("Failed to create file watcher: {}", e);
                return;
            }
        };

        let claude_dir = dirs::home_dir()
            .expect("no home dir")
            .join(".claude");

        let usage_log = claude_dir.join("usage-log.jsonl");
        if usage_log.exists() {
            let _ = watcher.watch(&usage_log, RecursiveMode::NonRecursive);
        }

        let projects_dir = claude_dir.join("projects");
        if projects_dir.exists() {
            let _ = watcher.watch(&projects_dir, RecursiveMode::Recursive);
        }

        for event in rx {
            if let Ok(_) = event {
                let _ = app.emit("usage-updated", ());
            }
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![get_dashboard])
        .setup(|app| {
            start_file_watcher(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
