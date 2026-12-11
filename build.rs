fn main() {
    #[cfg(feature = "tauri-gui")]
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&["dispatch"]))).expect("Tauri build configuration failed");
}
