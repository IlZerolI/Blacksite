//! BLACKSITE desktop shell.
//!
//! The shell hosts the React interface in a WebView2 window. Application logic
//! and persistence live in the local FastAPI backend; the interface talks to it
//! over loopback HTTP, so no privileged commands are exposed here.

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let package = app.package_info();
            println!(
                "[blacksite] desktop shell {} v{} starting",
                package.name, package.version
            );

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("BLACKSITE");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start the BLACKSITE desktop shell");
}
