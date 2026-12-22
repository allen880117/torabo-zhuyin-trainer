#!/usr/bin/env python3
"""Static verification for the Chrome Manifest V3 cheatsheet extension."""

from __future__ import annotations

import json
import pathlib
import re
import struct
import sys
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "manifest.json"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
MAX_SUGGESTED_COMMANDS = 4


def read_png_dimensions(path: pathlib.Path) -> tuple[int, int]:
    """Read width and height from a PNG file header."""
    data = path.read_bytes()
    assert data.startswith(PNG_MAGIC), f"{path} is not a valid PNG file"
    assert len(data) >= 24, f"{path} PNG header is truncated"
    width, height = struct.unpack(">II", data[16:24])
    return width, height


def verify_icons(manifest: dict[str, Any]) -> None:
    """Verify required icons exist and match their declared pixel dimensions."""
    icons = manifest.get("icons", {})
    assert {"16", "48", "128"} <= set(icons.keys()), (
        "Missing required 16/48/128 icon entries"
    )
    for size_str, rel_path in icons.items():
        icon_file = ROOT / rel_path
        assert icon_file.is_file(), f"Missing icon file: {rel_path}"
        expected = int(size_str)
        actual = read_png_dimensions(icon_file)
        assert actual == (expected, expected), (
            f"{rel_path} dimensions {actual} != ({expected}, {expected})"
        )


def verify_entry_scripts(manifest: dict[str, Any]) -> None:
    """Verify popup HTML, module worker, and top-frame content scripts."""
    popup_rel = manifest.get("action", {}).get("default_popup")
    assert popup_rel and (ROOT / popup_rel).is_file(), (
        f"Missing popup HTML: {popup_rel}"
    )

    # Confirm service worker uses ES modules and points to an existing file.
    bg = manifest.get("background", {})
    assert bg.get("type") == "module", "Service worker must use type=module"
    worker_rel = bg.get("service_worker")
    assert worker_rel and (ROOT / worker_rel).is_file(), (
        f"Missing service worker: {worker_rel}"
    )

    # Confirm content script stays top-frame only and exists on disk.
    content_scripts = manifest.get("content_scripts", [])
    assert len(content_scripts) == 1, "Expected 1 content script entry"
    assert content_scripts[0].get("all_frames") is False, (
        "Content script must stay top-frame only (all_frames: false)"
    )
    for js_rel in content_scripts[0].get("js", []):
        assert (ROOT / js_rel).is_file(), f"Missing content script: {js_rel}"


def verify_manifest_structure() -> dict[str, Any]:
    """Validate MV3 manifest fields, icons, workers, scripts, and shortcuts."""
    assert MANIFEST_PATH.is_file(), "manifest.json missing at repo root"
    manifest: dict[str, Any] = json.loads(
        MANIFEST_PATH.read_text(encoding="utf-8")
    )

    # Check required Manifest V3 metadata and least-privilege permissions.
    assert manifest.get("manifest_version") == 3, "manifest_version must be 3"
    perms = set(manifest.get("permissions", []))
    assert perms <= {"storage", "activeTab"}, (
        f"Unexpected elevated permissions: {perms}"
    )

    verify_icons(manifest)
    verify_entry_scripts(manifest)

    # Verify all web_accessible_resources exist and commands obey MV3 limit.
    war_entries = manifest.get("web_accessible_resources", [])
    assert war_entries, "web_accessible_resources must expose ES modules"
    war_files: set[str] = set()
    for entry in war_entries:
        for res_rel in entry.get("resources", []):
            assert (ROOT / res_rel).is_file(), f"Missing WAR file: {res_rel}"
            war_files.add(res_rel)

    commands = manifest.get("commands", {})
    suggested = [c for c in commands.values() if "suggested_key" in c]
    assert len(suggested) <= MAX_SUGGESTED_COMMANDS, (
        f"Chrome MV3 allows at most {MAX_SUGGESTED_COMMANDS} suggested keys"
    )
    print(
        f"[PASS] manifest.json valid (MV3, {len(war_files)} WAR files, "
        f"{len(commands)} commands)"
    )
    return manifest


def verify_es_imports(manifest: dict[str, Any]) -> None:
    """Verify every relative ES import in extension modules resolves cleanly."""
    war_set = {
        res
        for entry in manifest.get("web_accessible_resources", [])
        for res in entry.get("resources", [])
    }
    import_re = re.compile(r"""from\s+['"](\.[^'"]+)['"]""")

    # Walk all extension JS modules and check relative target paths exist.
    js_files = sorted((ROOT / "extension").glob("*.js"))
    assert js_files, "No extension JS files found"
    checked_edges = 0
    for src in js_files:
        text = src.read_text(encoding="utf-8")
        for match in import_re.finditer(text):
            target = (src.parent / match.group(1)).resolve()
            assert target.is_file(), (
                f"Broken import {match.group(1)!r} in {src.relative_to(ROOT)}"
            )
            rel_target = target.relative_to(ROOT).as_posix()
            if src.name == "overlay.js":
                assert rel_target in war_set, (
                    f"{rel_target} imported by overlay.js must be in "
                    "web_accessible_resources"
                )
            checked_edges += 1

    # Verify shared modules imported by overlay.js have their deps in WAR too.
    for rel_mod in sorted(war_set):
        if not rel_mod.endswith(".js"):
            continue
        mod_path = ROOT / rel_mod
        text = mod_path.read_text(encoding="utf-8")
        for match in import_re.finditer(text):
            target = (mod_path.parent / match.group(1)).resolve()
            assert target.is_file(), f"Broken import in {rel_mod}"
            rel_target = target.relative_to(ROOT).as_posix()
            assert rel_target in war_set, (
                f"Transitive dependency {rel_target} of {rel_mod} missing "
                "from web_accessible_resources"
            )
            checked_edges += 1

    print(
        f"[PASS] ES module import graph & WAR closure valid "
        f"({checked_edges} edges checked)"
    )


def main() -> int:
    """Run all Chrome extension static checks."""
    manifest = verify_manifest_structure()
    verify_es_imports(manifest)
    return 0


if __name__ == "__main__":
    sys.exit(main())
