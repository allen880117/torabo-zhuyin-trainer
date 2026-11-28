#!/usr/bin/env python3
"""Static and logic verification for torabo-zhuyin-trainer data and keymap."""

import argparse
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Valid Standard Daqian Zhuyin characters.
INITIALS = set("ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ")
MEDIALS = set("ㄧㄨㄩ")
FINALS = set("ㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ")
TONES = set("ˊˇˋ˙")
ALL_VALID = INITIALS | MEDIALS | FINALS | TONES


def verify_keymap_parity(keymap_path: pathlib.Path | None) -> None:
    """Verify DEFAULT_ZMK_KEYMAP exists and optionally matches a keymap file."""
    js_text = (ROOT / "js" / "presets.js").read_text(encoding="utf-8")
    match = re.search(
        r"export const DEFAULT_ZMK_KEYMAP = `([\s\S]*?)`;", js_text
    )
    assert match, "DEFAULT_ZMK_KEYMAP not found in js/presets.js"
    embedded = match.group(1).strip()
    assert "layer_0" in embedded and "layer_1" in embedded, (
        "Embedded DEFAULT_ZMK_KEYMAP missing expected layer blocks"
    )
    if keymap_path is not None:
        repo_text = keymap_path.read_text(encoding="utf-8").strip()
        assert embedded == repo_text, (
            f"DEFAULT_ZMK_KEYMAP differs from {keymap_path}!"
        )
        print(f"[PASS] DEFAULT_ZMK_KEYMAP matches {keymap_path}")
    else:
        print("[PASS] DEFAULT_ZMK_KEYMAP present and structurally valid")


def verify_syllable(reading: str, context: str) -> None:
    """Verify a Zhuyin reading has valid symbols in Mandarin phonetic order."""
    chars = list(reading.strip())
    assert chars, f"Empty reading in {context}"
    for ch in chars:
        assert ch in ALL_VALID, (
            f"Invalid Zhuyin char {ch!r} in {reading!r} ({context})"
        )

    # Check at most one tone and strip it to validate onset/medial/final order.
    tones = [c for c in chars if c in TONES]
    assert len(tones) <= 1, f"Multiple tones in {reading!r} ({context})"
    body = [c for c in chars if c not in TONES]
    assert 1 <= len(body) <= 3, (
        f"Invalid syllable length in {reading!r} ({context})"
    )

    # Check strict order: Initial (0..1) -> Medial (0..1) -> Final (0..1).
    stage = 0
    for ch in body:
        if ch in INITIALS:
            assert stage == 0, f"Initial out of order: {reading!r} ({context})"
            stage = 1
        elif ch in MEDIALS:
            assert stage <= 1, f"Medial out of order: {reading!r} ({context})"
            stage = 2
        elif ch in FINALS:
            assert stage <= 2, f"Final out of order: {reading!r} ({context})"
            stage = 3


def verify_curriculum() -> None:
    """Verify phrase entries in curriculum.js & pinyin.js plus extra dict."""
    total_phrases = 0
    total_chars = 0
    for rel_path in ("js/curriculum.js", "js/pinyin.js"):
        text = (ROOT / rel_path).read_text(encoding="utf-8")
        phrase_matches = re.findall(r"'([\u4E00-\u9FFF]+\([^')]+\))'", text)
        assert phrase_matches, f"No phrases found in {rel_path}"
        for entry in phrase_matches:
            match = re.match(r"^(.+?)\(([^)]+)\)$", entry)
            assert match, f"Malformed phrase in {rel_path}: {entry}"
            word, readings_str = match.group(1), match.group(2)
            readings = readings_str.split("|")
            assert len(word) == len(readings), (
                f"Count mismatch for {entry}: {len(word)} vs {len(readings)}"
            )
            for ch, r_group in zip(word, readings):
                for variant in r_group.split("/"):
                    verify_syllable(variant, f"{rel_path}:{word}->{ch}")
                total_chars += 1
        total_phrases += len(phrase_matches)

    text = (ROOT / "js" / "curriculum.js").read_text(encoding="utf-8")

    # Check EXTRA_COMMON_CHARS dictionary has no duplicate keys.
    dict_block = re.search(
        r"const EXTRA_COMMON_CHARS = \{([\s\S]*?)\};", text
    )
    assert dict_block, "EXTRA_COMMON_CHARS not found"
    pairs = re.findall(r"'(.)':\s*'([^']+)'", dict_block.group(1))
    seen: set[str] = set()
    dups: list[str] = []
    for ch, reading in pairs:
        if ch in seen:
            dups.append(ch)
        seen.add(ch)
        verify_syllable(reading, f"EXTRA_COMMON_CHARS[{ch}]")
    assert not dups, f"Duplicate keys in EXTRA_COMMON_CHARS: {dups}"

    print(
        f"[PASS] Curricula verified: {total_phrases} phrases "
        f"({total_chars} char readings) + {len(seen)} extra dict chars"
    )


def verify_physical_layout() -> None:
    """Verify PHYSICAL_LAYOUT_M has 52 keys matching torabo_tsuki_lp M."""
    js_text = (ROOT / "js" / "presets.js").read_text(encoding="utf-8")
    m_block = re.search(
        r"export const PHYSICAL_LAYOUT_M = \[([\s\S]*?)\];", js_text
    )
    assert m_block, "PHYSICAL_LAYOUT_M not found in js/presets.js"
    km_indices = [
        int(x) for x in re.findall(r"kmIdx:\s*(\d+)", m_block.group(1))
    ]
    assert len(km_indices) == 52, (
        f"Expected 52 M-layout keys, found {len(km_indices)}"
    )
    assert len(set(km_indices)) == 52, "Duplicate kmIdx in PHYSICAL_LAYOUT_M"
    # Row 0 (0..11) and L-only Row 2 inner (30, 31) must be excluded.
    excluded = set(range(0, 12)) | {30, 31}
    assert set(km_indices) == set(range(66)) - excluded, (
        "kmIdx mismatch vs M layout!"
    )
    presets = re.findall(r"\{\s*id:\s*'([^']+)',\s*label:", js_text)
    assert len(presets) == 7, (
        f"Expected 7 keyboard presets, found {len(presets)}"
    )
    print(
        f"[PASS] PHYSICAL_LAYOUT_M (52 keys) + {len(presets)} presets verified"
    )


def verify_single_zhuyin_bank() -> None:
    """Verify SINGLE_ZHUYIN_BANK covers all 37 unique Zhuyin symbols."""
    text = (ROOT / "js" / "pinyin.js").read_text(encoding="utf-8")
    block = re.search(
        r"export const SINGLE_ZHUYIN_BANK = \[([\s\S]*?)\];", text
    )
    assert block, "SINGLE_ZHUYIN_BANK not found in js/pinyin.js"
    syms = re.findall(r"sym:\s*'(.)'", block.group(1))
    pys = re.findall(r"py:\s*'([a-z]+)'", block.group(1))
    expected_37 = INITIALS | MEDIALS | FINALS
    assert len(syms) == 37, f"Expected 37 atomic symbols, found {len(syms)}"
    assert len(pys) == 37, f"Expected 37 Pinyin entries, found {len(pys)}"
    assert set(syms) == expected_37, (
        f"Mismatch vs 37 Zhuyin symbols: {set(syms) ^ expected_37}"
    )
    print("[PASS] SINGLE_ZHUYIN_BANK covers all 37 unique Zhuyin symbols")


def main() -> int:
    """Run all static verification checks."""
    parser = argparse.ArgumentParser(
        description="Validate torabo-zhuyin-trainer keymap and curricula."
    )
    parser.add_argument(
        "--keymap",
        type=pathlib.Path,
        default=None,
        help="Optional path to a ZMK keymap.keymap file for parity check.",
    )
    args = parser.parse_args()

    verify_keymap_parity(args.keymap)
    verify_physical_layout()
    verify_curriculum()
    verify_single_zhuyin_bank()
    return 0


if __name__ == "__main__":
    sys.exit(main())
