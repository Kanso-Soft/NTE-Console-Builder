//! Window geometry: persisted across restarts, read/written directly via
//! `GetWindowPlacement`/`SetWindowPlacement` instead of any Tauri-level
//! window API or `tauri-plugin-window-state`.
//!
//! Adapted 1:1 from WinZen reference implementation.

use serde::{Deserialize, Serialize};
use std::mem::size_of;
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromRect, MONITORINFO, MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTONULL,
    MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowPlacement, IsWindowVisible, SetWindowPlacement, SW_SHOWMAXIMIZED, SW_SHOWMINIMIZED, SW_SHOWNORMAL,
    WINDOWPLACEMENT, WINDOWPLACEMENT_FLAGS, WPF_RESTORETOMAXIMIZED,
};

// Kept in sync with tauri.conf.json's window minWidth/minHeight/width/height.
pub const MIN_W: i32 = 1280;
pub const MIN_H: i32 = 720;
const DEFAULT_GEOMETRY: WindowGeometry = WindowGeometry { x: 0, y: 0, width: 1280, height: 768, maximized: false };

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
pub struct WindowGeometry {
    /// Outer rect of the *restored* ("normal") window, physical px, screen coordinates.
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub maximized: bool,
}

/// Pure — no Win32, no window handle, unit-testable without a display.
/// `work` is `(x, y, width, height)` of the target monitor's work area.
///
/// This is the single choke point every geometry value passes through
/// before it can reach the OS. Hostile/stale input (a hand-edited or
/// stale-monitor-layout save file) cannot produce a garbage window as long
/// as every caller into this module goes through `apply_and_show`, never
/// straight to `SetWindowPlacement`.
fn sanitize(g: WindowGeometry, work: (i32, i32, i32, i32)) -> WindowGeometry {
    let (wx, wy, ww, wh) = work;
    let (mut w, mut h) = (g.width, g.height);
    if w <= 0 || h <= 0 {
        w = DEFAULT_GEOMETRY.width;
        h = DEFAULT_GEOMETRY.height;
    }
    // Never wider/taller than the work area; never below the configured
    // minimum unless the work area itself is smaller than that minimum.
    w = w.min(ww).max(MIN_W.min(ww));
    h = h.min(wh).max(MIN_H.min(wh));
    let x = g.x.clamp(wx, wx + (ww - w).max(0));
    let y = g.y.clamp(wy, wy + (wh - h).max(0));
    WindowGeometry { x, y, width: w, height: h, maximized: g.maximized }
}

fn hwnd_of(win: &tauri::WebviewWindow) -> Option<HWND> {
    win.hwnd().ok().map(|h| HWND(h.0))
}

fn work_area_for(r: RECT) -> Option<(i32, i32, i32, i32)> {
    unsafe {
        let mut hm = MonitorFromRect(&r, MONITOR_DEFAULTTONEAREST);
        if hm.is_invalid() {
            hm = MonitorFromRect(&RECT::default(), MONITOR_DEFAULTTOPRIMARY);
        }
        if hm.is_invalid() {
            return None;
        }
        let mut mi = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(hm, &mut mi).as_bool() {
            return None;
        }
        let w = mi.rcWork;
        Some((w.left, w.top, w.right - w.left, w.bottom - w.top))
    }
}

/// `WINDOWPLACEMENT.rcNormalPosition` is in "workspace" coordinates, which
/// only differ from screen coordinates when the taskbar is docked to the
/// top or left edge of the primary monitor — offset by the primary
/// monitor's work-area origin to convert between the two.
fn workspace_origin() -> (i32, i32) {
    work_area_for(RECT::default()).map(|(x, y, _, _)| (x, y)).unwrap_or((0, 0))
}

/// Reads the window placement directly from an OS HWND. Correct whether the window
/// is currently maximized, minimized, or restored.
pub fn read_hwnd(hwnd: HWND) -> Option<WindowGeometry> {
    let mut wp = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
    unsafe { GetWindowPlacement(hwnd, &mut wp).ok()? };
    let (ox, oy) = workspace_origin();
    let r = wp.rcNormalPosition;
    Some(WindowGeometry {
        x: r.left + ox,
        y: r.top + oy,
        width: r.right - r.left,
        height: r.bottom - r.top,
        maximized: wp.showCmd == SW_SHOWMAXIMIZED.0 as u32
            || (wp.showCmd == SW_SHOWMINIMIZED.0 as u32 && wp.flags.0 & WPF_RESTORETOMAXIMIZED.0 != 0),
    })
}

/// Reads the window's current placement directly from the OS. Correct
/// whether the window is currently maximized, minimized, or restored —
/// unlike querying `outer_size()`/`is_maximized()`, there's no window state
/// this can be caught mid-transition for.
pub fn read(win: &tauri::WebviewWindow) -> Option<WindowGeometry> {
    let hwnd = hwnd_of(win)?;
    read_hwnd(hwnd)
}

/// Sanitizes `g` against the monitor its rect would land on, then applies it
/// and shows the window in a single atomic `SetWindowPlacement` call — no
/// separate set_size()-then-maximize() sequence, so there's no window
/// mid-transition for stale/hostile geometry to poison.
///
/// CALLER MUST ALSO CALL `window.show()` (the ordinary Tauri method)
/// immediately after this, even though the window is already visible on
/// screen at this point. This raw call bypasses Tauri/tao's own internal
/// "is this window visible" cache; without the follow-up `window.show()`
/// to re-sync it, a LATER `window.hide()` (e.g. in a close-to-tray handler)
/// can return `Ok(())` without the window actually disappearing, because
/// tao's cached state disagrees with the real OS state and short-circuits.
pub fn apply_and_show(win: &tauri::WebviewWindow, g: WindowGeometry) {
    let Some(hwnd) = hwnd_of(win) else { return };
    // `g` comes straight from a user-writable JSON file at this point —
    // `sanitize()` below is the real safety net, but it needs a `want` rect
    // to even find the right monitor, and building that rect with plain `+`
    // on attacker/hand-editor-controlled i32 values can overflow (panics in
    // a debug build, on the main thread inside setup() — the app fails to
    // start; wraps to garbage in release). Pre-clamp to a range no real
    // monitor or saved position could legitimately exceed, wide enough to
    // never affect a normal value, before doing any arithmetic on it.
    const SANE: i32 = 200_000;
    let gx = g.x.clamp(-SANE, SANE);
    let gy = g.y.clamp(-SANE, SANE);
    let gw = g.width.clamp(0, SANE);
    let gh = g.height.clamp(0, SANE);
    let want = RECT { left: gx, top: gy, right: gx.saturating_add(gw.max(1)), bottom: gy.saturating_add(gh.max(1)) };
    let Some(work) = work_area_for(want) else { return };
    let g = sanitize(WindowGeometry { x: gx, y: gy, width: gw, height: gh, maximized: g.maximized }, work);
    let (ox, oy) = workspace_origin();
    let wp = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        flags: WINDOWPLACEMENT_FLAGS(0),
        showCmd: if g.maximized { SW_SHOWMAXIMIZED.0 as u32 } else { SW_SHOWNORMAL.0 as u32 },
        ptMinPosition: Default::default(),
        ptMaxPosition: Default::default(),
        rcNormalPosition: RECT {
            left: g.x.saturating_sub(ox),
            top: g.y.saturating_sub(oy),
            right: g.x.saturating_sub(ox).saturating_add(g.width),
            bottom: g.y.saturating_sub(oy).saturating_add(g.height),
        },
    };
    unsafe {
        let _ = SetWindowPlacement(hwnd, &wp);
    }
}

/// Checks whether the window's current on-screen rect actually lands on any
/// connected monitor, and if not, re-snaps it through `apply_and_show`'s own
/// MONITOR_DEFAULTTONEAREST + `sanitize` logic.
///
/// Returns `true` if it had to move the window. CALLER MUST ALSO CALL
/// `window.show()` afterward when this returns `true` — same contract as
/// `apply_and_show`, since this calls that internally.
pub fn ensure_on_screen(win: &tauri::WebviewWindow) -> bool {
    let Some(g) = read(win) else { return false };
    let rect = RECT {
        left: g.x,
        top: g.y,
        right: g.x.saturating_add(g.width.max(1)),
        bottom: g.y.saturating_add(g.height.max(1)),
    };
    let on_screen = unsafe { !MonitorFromRect(&rect, MONITOR_DEFAULTTONULL).is_invalid() };
    if on_screen {
        return false;
    }
    apply_and_show(win, g);
    true
}

/// Checks whether the window is currently hidden (not visible on screen).
///
/// Uses Win32 `IsWindowVisible`: a window hidden via `window.hide()` has its
/// `WS_VISIBLE` style bit cleared so `IsWindowVisible` returns `false`.
/// `GetWindowPlacement`'s `showCmd` cannot be used here because Windows preserves
/// the pre-hide showCmd (e.g. `SW_SHOWNORMAL` or `SW_SHOWMAXIMIZED`) rather than
/// reporting `SW_HIDE`. A window minimized to the taskbar retains `WS_VISIBLE`
/// (`IsWindowVisible` is `true`), so this correctly distinguishes tray-hidden
/// from taskbar-minimized.
pub fn is_hidden(win: &tauri::WebviewWindow) -> bool {
    let Some(hwnd) = hwnd_of(win) else { return false };
    unsafe { !IsWindowVisible(hwnd).as_bool() }
}

// --- Persistence -----------------------------------------------------

pub fn app_data_dir() -> Option<std::path::PathBuf> {
    let mut dir = dirs::data_local_dir()?;
    dir.push("nteconsolebuilder");
    Some(dir)
}

fn geometry_path() -> Option<std::path::PathBuf> {
    Some(app_data_dir()?.join("window_geometry.json"))
}

pub fn atomic_write(path: &std::path::Path, content: &str) -> std::io::Result<()> {
    use std::io::Write;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("data");
    let tmp_path = path.with_file_name(format!("{file_name}.tmp"));
    {
        let mut file = std::fs::File::create(&tmp_path)?;
        file.write_all(content.as_bytes())?;
        file.sync_all()?;
    }
    std::fs::rename(&tmp_path, path)
}

/// Loads previously-saved geometry, or `None` on first run / corrupt file.
pub fn load() -> Option<WindowGeometry> {
    let path = geometry_path()?;
    if path.exists() {
        if let Ok(content) = std::fs::read_to_string(&path) {
            if let Ok(g) = serde_json::from_str(&content) {
                return Some(g);
            }
        }
    }
    None
}

pub fn save(g: WindowGeometry) {
    let Some(path) = geometry_path() else { return };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(content) = serde_json::to_string(&g) {
        let _ = atomic_write(&path, &content);
    }
}

pub fn default_geometry() -> WindowGeometry {
    DEFAULT_GEOMETRY
}

pub fn save_hwnd(hwnd: HWND) {
    if let Some(g) = read_hwnd(hwnd) {
        save(g);
    }
}

pub fn save_window(win: &tauri::Window) {
    if let Ok(raw) = win.hwnd() {
        save_hwnd(HWND(raw.0));
    }
}

/// Reads current placement and saves it, if the window handle is still
/// valid. Safe to call from `WindowEvent::CloseRequested` (before or after
/// `window.hide()` — GetWindowPlacement reads the same rcNormalPosition
/// either way) and from `RunEvent::Exit`.
pub fn save_current(win: &tauri::WebviewWindow) {
    if let Some(g) = read(win) {
        save(g);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: (i32, i32, i32, i32) = (0, 0, 2560, 1392);

    #[test]
    fn oversized_and_offscreen_clamped_into_work_area() {
        let g = WindowGeometry { x: -8, y: -8, width: 3800, height: 2900, maximized: true };
        let s = sanitize(g, WORK);
        assert_eq!(s, WindowGeometry { x: 0, y: 0, width: 2560, height: 1392, maximized: true });
    }

    #[test]
    fn oversized_not_maximized_clamped_too() {
        let g = WindowGeometry { x: -1728, y: 289, width: 3800, height: 2400, maximized: false };
        let s = sanitize(g, WORK);
        assert!(s.width <= WORK.2 && s.height <= WORK.3);
        assert!(s.x >= WORK.0 && s.x + s.width <= WORK.0 + WORK.2);
        assert!(s.y >= WORK.1 && s.y + s.height <= WORK.1 + WORK.3);
    }

    #[test]
    fn far_off_screen_position_nudged_on_screen() {
        let g = WindowGeometry { x: -32000, y: -32000, width: 160, height: 28, maximized: false };
        let s = sanitize(g, WORK);
        assert_eq!(s.x, 0);
        assert_eq!(s.y, 0);
        assert_eq!(s.width, MIN_W);
        assert_eq!(s.height, MIN_H);
    }

    #[test]
    fn zero_or_negative_size_falls_back_to_default() {
        for g in [
            WindowGeometry { x: 0, y: 0, width: 0, height: 0, maximized: false },
            WindowGeometry { x: 0, y: 0, width: -100, height: 900, maximized: false },
        ] {
            let s = sanitize(g, WORK);
            assert_eq!(s.width, DEFAULT_GEOMETRY.width);
            assert_eq!(s.height, DEFAULT_GEOMETRY.height);
        }
    }

    #[test]
    fn work_area_smaller_than_minimum_still_fits() {
        let small_work = (0, 0, 640, 480);
        let g = WindowGeometry { x: 0, y: 0, width: 1600, height: 900, maximized: false };
        let s = sanitize(g, small_work);
        assert_eq!(s.width, 640);
        assert_eq!(s.height, 480);
    }

    #[test]
    fn well_formed_geometry_passes_through_unchanged() {
        let g = WindowGeometry { x: 100, y: 100, width: 1600, height: 900, maximized: false };
        assert_eq!(sanitize(g, WORK), g);
    }
}
