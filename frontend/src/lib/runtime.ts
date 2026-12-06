/** Detect whether the UI is hosted inside the Tauri desktop shell. */
export function isDesktopShell(): boolean {
  return typeof window !== "undefined" && window.__TAURI_INTERNALS__ !== undefined;
}

export function shellLabel(): "Desktop" | "Browser" {
  return isDesktopShell() ? "Desktop" : "Browser";
}
