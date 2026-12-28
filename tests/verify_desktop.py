#!/usr/bin/env python3
"""Static verification for shared hud.html and macOS/Windows desktop shells."""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "hud.html",
    "desktop/hud-app.js",
    "desktop/local_server.py",
    "desktop/macos/launch-mac.sh",
    "desktop/macos/torabo-hud.js",
    "desktop/macos/hammerspoon/torabo_hud.lua",
    "desktop/windows/ToraboHud/ToraboHud.csproj",
    "desktop/windows/ToraboHud/NativeInterop.cs",
    "desktop/windows/ToraboHud/LocalAssetServer.cs",
    "desktop/windows/ToraboHud/HudForm.cs",
    "desktop/windows/ToraboHud/Program.cs",
    ".github/workflows/build-desktop.yml",
]

BRIDGE_METHODS = [
    "getState",
    "setState",
    "setLayer",
    "cycleLayer",
    "cycleMode",
    "setKeyPressed",
    "clearPressed",
]


def verify_required_files() -> None:
    """Confirm every cross-platform desktop HUD source file exists."""
    for rel in REQUIRED_FILES:
        path = ROOT / rel
        assert path.is_file(), f"Missing desktop HUD file: {rel}"
    print(f"[PASS] All {len(REQUIRED_FILES)} desktop HUD files present")


def verify_hud_bridge_contract() -> None:
    """Verify hud.html, hud-app.js, and native launchers agree on bridge API."""
    hud_html = (ROOT / "hud.html").read_text(encoding="utf-8")
    assert "./desktop/hud-app.js" in hud_html, (
        "hud.html must load ./desktop/hud-app.js"
    )
    assert "background: transparent" in hud_html, (
        "hud.html must force transparent background for native WebViews"
    )

    # Confirm desktop/hud-app.js imports shared modules and exposes all methods.
    app_js = (ROOT / "desktop/hud-app.js").read_text(encoding="utf-8")
    assert "../extension/overlay.js" in app_js, (
        "desktop/hud-app.js must reuse extension/overlay.js"
    )
    assert "window.toraboBridge" in app_js, (
        "desktop/hud-app.js must expose window.toraboBridge"
    )
    for method in BRIDGE_METHODS:
        pattern = rf"\b{re.escape(method)}\s*\("
        assert re.search(pattern, app_js), (
            f"Missing bridge method {method}() in desktop/hud-app.js"
        )

    # Confirm macOS JXA and Windows WebView2 wire into the shared HUD cleanly.
    jxa_js = (ROOT / "desktop/macos/torabo-hud.js").read_text(encoding="utf-8")
    assert "/api/push?payload=" in jxa_js, (
        "JXA launcher must push state via loopback /api/push (no ObjC blocks)"
    )
    assert "evaluateJavaScriptCompletionHandler" not in jxa_js, (
        "JXA passing null to ObjC completionHandler blocks crashes WebKit"
    )
    assert "setIgnoresMouseEvents(true)" in jxa_js, (
        "JXA NSPanel must default to click-through"
    )
    assert "protocols:" not in jxa_js, (
        "JXA ObjC.registerSubclass cannot attach formal protocols (-2700)"
    )
    assert "orderFrontRegardless()" not in jxa_js, (
        "JXA 0-arg ObjC methods must be invoked without parentheses"
    )
    assert "app.run()" not in jxa_js, (
        "JXA 0-arg ObjC methods must be invoked without parentheses"
    )

    win_cs = (ROOT / "desktop/windows/ToraboHud/HudForm.cs").read_text(
        encoding="utf-8"
    )
    assert "window.toraboBridge" in win_cs, "Windows HUD missing bridge call"
    assert "WsExTransparent" in win_cs and "WsExNoActivate" in win_cs, (
        "Windows HUD must enable WS_EX_TRANSPARENT and WS_EX_NOACTIVATE"
    )

    # Confirm loopback servers bind strictly to 127.0.0.1.
    py_srv = (ROOT / "desktop/local_server.py").read_text(encoding="utf-8")
    assert '"127.0.0.1"' in py_srv and "0.0.0.0" not in py_srv, (
        "desktop/local_server.py must bind strictly to 127.0.0.1"
    )
    cs_srv = (ROOT / "desktop/windows/ToraboHud/LocalAssetServer.cs").read_text(
        encoding="utf-8"
    )
    assert "127.0.0.1" in cs_srv and "0.0.0.0" not in cs_srv, (
        "LocalAssetServer.cs must bind strictly to 127.0.0.1"
    )
    print("[PASS] Shared hud.html & native bridge contract verified")


def verify_launch_script_hygiene() -> None:
    """Confirm launch-mac.sh cleans up its background server on exit."""
    sh_text = (ROOT / "desktop/macos/launch-mac.sh").read_text(
        encoding="utf-8"
    )
    assert "trap cleanup EXIT" in sh_text, "launch-mac.sh missing EXIT cleanup"
    assert "exec /usr/bin/osascript" not in sh_text, (
        "launch-mac.sh must not exec osascript (would bypass EXIT trap)"
    )
    print("[PASS] macOS launcher cleanup hygiene verified")


def main() -> int:
    """Run all desktop overlay static verification checks."""
    verify_required_files()
    verify_hud_bridge_contract()
    verify_launch_script_hygiene()
    return 0


if __name__ == "__main__":
    sys.exit(main())
