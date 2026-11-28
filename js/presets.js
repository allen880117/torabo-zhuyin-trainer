/**
 * Curated keyboard preset catalog covering split ZMK boards and mainstream unibody layouts:
 * 1. torabo-tsuki LP (M · 52-key)  — Allen's default ZMK keymap (HEAD 8989150)
 * 2. torabo-tsuki LP (L · 66-key)  — 5-row version with dedicated number row
 * 3. MacBook / macOS ANSI (64-key) — standard US Apple layout with half-height arrows
 * 4. ANSI 60% (61-key)             — standard 60% mechanical layout
 * 5. HHKB (60-key)                 — Happy Hacking Keyboard (Ctrl on Caps, Bksp above Return, split RShift+Fn)
 * 6. Corne (42-key)                — 3x6+3 columnar-staggered split with dual Layer-1 mo 1
 * 7. Sofle / Lily58 (58-key)       — 4x6+5 columnar-staggered split with top number row
 */

import {
  normalizePhysicalGeometry,
  parseZmkKeymap,
  finalizeParsedLayout,
  parseBindingToken,
} from './zmk-layout.js';

// Exact ZMK keymap from torabo-tsuki LP config/keymap.keymap (HEAD 8989150).
export const DEFAULT_ZMK_KEYMAP = `#include <behaviors.dtsi>
#include <dt-bindings/zmk/bt.h>
#include <dt-bindings/zmk/keys.h>
#include <dt-bindings/zmk/outputs.h>
#include <dt-bindings/zmk/pointing.h>

/ {
    combos { compatible = "zmk,combos"; };

    keymap {
        compatible = "zmk,keymap";

        layer_0 {
            bindings = <
&none             &none     &none     &none  &none  &none                               &none  &none  &none      &none     &none      &none
&kp TAB           &kp Q     &kp W     &kp E  &kp R  &kp T                               &kp Y  &kp U  &kp I      &kp O     &kp P      &kp ESCAPE
&kp LEFT_CONTROL  &kp A     &kp S     &kp D  &kp F  &kp G         &mkp LCLK  &mkp RCLK  &kp H  &kp J  &kp K      &kp L     &kp SEMI   &kp SQT
&kp LSHFT         &kp Z     &kp X     &kp C  &kp V  &kp B         &mo 1      &mo 1      &kp N  &kp M  &kp COMMA  &kp DOT   &kp SLASH  &kp BACKSPACE
&lt 3 LEFT_ALT    &mkp MB2  &mkp MB1  &none  &none  &kp LEFT_GUI  &kp SPACE  &kp ENTER  &mo 2  &none  &none      &mkp MB1  &mkp MB2   &mo 3
            >;
        };

        layer_1 {
            bindings = <
&trans     &trans        &trans        &trans        &trans        &trans                        &trans         &trans            &trans             &trans        &trans        &trans
&kp GRAVE  &kp NUMBER_1  &kp NUMBER_2  &kp NUMBER_3  &kp NUMBER_4  &kp NUMBER_5                  &kp NUMBER_6   &kp NUMBER_7      &kp NUMBER_8       &kp NUMBER_9  &kp NUMBER_0  &trans
&trans     &kp N1        &kp N2        &kp N3        &kp N4        &kp N5        &trans  &trans  &kp NUMBER_6   &kp N7            &kp N8             &kp N9        &kp N0        &trans
&trans     &kp CAPSLOCK  &kp ESCAPE    &trans        &trans        &trans        &trans  &trans  &kp BACKSLASH  &kp LEFT_BRACKET  &kp RIGHT_BRACKET  &kp MINUS     &kp EQUAL     &trans
&trans     &trans        &trans        &trans        &trans        &trans        &trans  &trans  &trans         &trans            &trans             &trans        &trans        &trans
            >;
        };

        layer_2 {
            bindings = <
&trans     &trans  &trans  &trans  &trans  &trans                  &trans         &trans            &trans             &trans           &trans             &trans
&kp GRAVE  &trans  &trans  &trans  &trans  &trans                  &kp PAGE_UP    &mkp LCLK         &kp UP_ARROW       &mkp RCLK        &kp C_VOL_UP       &trans
&trans     &trans  &trans  &trans  &trans  &trans  &trans  &trans  &kp PAGE_DOWN  &kp LEFT_ARROW    &kp DOWN_ARROW     &kp RIGHT_ARROW  &kp C_VOLUME_DOWN  &trans
&trans     &trans  &trans  &trans  &trans  &trans  &trans  &trans  &kp BACKSLASH  &kp LEFT_BRACKET  &kp RIGHT_BRACKET  &kp MINUS        &kp EQUAL          &trans
&trans     &trans  &trans  &trans  &trans  &trans  &trans  &trans  &trans         &trans            &trans             &trans           &trans             &trans
            >;
        };

        layer_mouse {
            bindings = <
&trans          &trans          &trans    &trans    &trans           &trans                  &trans  &trans          &trans    &trans    &trans          &trans
&trans          &trans          &trans    &trans    &trans           &trans                  &trans  &trans          &trans    &trans    &trans          &trans
&trans          &trans          &trans    &trans    &trans           &trans  &trans  &trans  &trans  &trans          &trans    &trans    &trans          &trans
&msc SCRL_LEFT  &msc SCRL_UP    &mkp MB2  &mkp MB1  &msc SCRL_RIGHT  &trans  &trans  &trans  &trans  &msc SCRL_LEFT  &mkp MB1  &mkp MB2  &msc SCRL_UP    &msc SCRL_RIGHT
&trans          &msc SCRL_DOWN  &trans    &trans    &trans           &trans  &trans  &trans  &trans  &trans          &trans    &trans    &msc SCRL_DOWN  &trans
            >;
        };

        layer_config {
            bindings = <
&trans  &trans   &trans   &trans        &trans        &trans                      &trans        &trans        &trans        &trans        &trans        &trans
&trans  &kp F1   &kp F2   &kp F3        &kp F4        &kp F5                      &bt BT_SEL 0  &bt BT_SEL 1  &bt BT_SEL 2  &bt BT_SEL 3  &bt BT_SEL 4  &trans
&trans  &kp F6   &kp F7   &kp F8        &kp F9        &kp F10     &trans  &trans  &bt BT_CLR    &trans        &trans        &trans        &trans        &trans
&trans  &kp F11  &kp F12  &out OUT_USB  &out OUT_BLE  &bt BT_NXT  &trans  &trans  &trans        &trans        &trans        &trans        &trans        &trans
&trans  &trans   &trans   &trans        &trans        &trans      &trans  &trans  &trans        &trans        &trans        &trans        &trans        &trans
            >;
        };
    };

    conditional_layers {
        compatible = "zmk,conditional-layers";

        Tri-layer {
            if-layers = <1 2>;
            then-layer = <4>;
        };
    };
};`;

// Exact physical M-layout (52 keys) from torabo_tsuki_lp_layouts.dtsi.
export const PHYSICAL_LAYOUT_M = [
  // Row 1 (keymap indices 12..23)
  { kmIdx: 12, row: 1, col: 0,  half: 'L', finger: 'L_PINKY',  x: 0,    y: 60 },
  { kmIdx: 13, row: 1, col: 1,  half: 'L', finger: 'L_PINKY',  x: 100,  y: 60 },
  { kmIdx: 14, row: 1, col: 2,  half: 'L', finger: 'L_RING',   x: 200,  y: 25 },
  { kmIdx: 15, row: 1, col: 3,  half: 'L', finger: 'L_MIDDLE', x: 300,  y: 0 },
  { kmIdx: 16, row: 1, col: 4,  half: 'L', finger: 'L_INDEX',  x: 400,  y: 13 },
  { kmIdx: 17, row: 1, col: 5,  half: 'L', finger: 'L_INDEX',  x: 500,  y: 25 },
  { kmIdx: 18, row: 1, col: 8,  half: 'R', finger: 'R_INDEX',  x: 1050, y: 25 },
  { kmIdx: 19, row: 1, col: 9,  half: 'R', finger: 'R_INDEX',  x: 1150, y: 13 },
  { kmIdx: 20, row: 1, col: 10, half: 'R', finger: 'R_MIDDLE', x: 1250, y: 0 },
  { kmIdx: 21, row: 1, col: 11, half: 'R', finger: 'R_RING',   x: 1350, y: 25 },
  { kmIdx: 22, row: 1, col: 12, half: 'R', finger: 'R_PINKY',  x: 1450, y: 60 },
  { kmIdx: 23, row: 1, col: 13, half: 'R', finger: 'R_PINKY',  x: 1550, y: 60 },
  // Row 2 (keymap indices 24..29, 32..37)
  { kmIdx: 24, row: 2, col: 0,  half: 'L', finger: 'L_PINKY',  x: 0,    y: 160 },
  { kmIdx: 25, row: 2, col: 1,  half: 'L', finger: 'L_PINKY',  x: 100,  y: 160 },
  { kmIdx: 26, row: 2, col: 2,  half: 'L', finger: 'L_RING',   x: 200,  y: 125 },
  { kmIdx: 27, row: 2, col: 3,  half: 'L', finger: 'L_MIDDLE', x: 300,  y: 100 },
  { kmIdx: 28, row: 2, col: 4,  half: 'L', finger: 'L_INDEX',  x: 400,  y: 113, isHomeBump: true },
  { kmIdx: 29, row: 2, col: 5,  half: 'L', finger: 'L_INDEX',  x: 500,  y: 125 },
  { kmIdx: 32, row: 2, col: 8,  half: 'R', finger: 'R_INDEX',  x: 1050, y: 125 },
  { kmIdx: 33, row: 2, col: 9,  half: 'R', finger: 'R_INDEX',  x: 1150, y: 113, isHomeBump: true },
  { kmIdx: 34, row: 2, col: 10, half: 'R', finger: 'R_MIDDLE', x: 1250, y: 100 },
  { kmIdx: 35, row: 2, col: 11, half: 'R', finger: 'R_RING',   x: 1350, y: 125 },
  { kmIdx: 36, row: 2, col: 12, half: 'R', finger: 'R_PINKY',  x: 1450, y: 160 },
  { kmIdx: 37, row: 2, col: 13, half: 'R', finger: 'R_PINKY',  x: 1550, y: 160 },
  // Row 3 (keymap indices 38..51)
  { kmIdx: 38, row: 3, col: 0,  half: 'L', finger: 'L_PINKY',  x: 0,    y: 260 },
  { kmIdx: 39, row: 3, col: 1,  half: 'L', finger: 'L_PINKY',  x: 100,  y: 260 },
  { kmIdx: 40, row: 3, col: 2,  half: 'L', finger: 'L_RING',   x: 200,  y: 225 },
  { kmIdx: 41, row: 3, col: 3,  half: 'L', finger: 'L_MIDDLE', x: 300,  y: 200 },
  { kmIdx: 42, row: 3, col: 4,  half: 'L', finger: 'L_INDEX',  x: 400,  y: 213 },
  { kmIdx: 43, row: 3, col: 5,  half: 'L', finger: 'L_INDEX',  x: 500,  y: 225 },
  { kmIdx: 44, row: 3, col: 6,  half: 'L', finger: 'L_THUMB',  x: 600,  y: 240, isInnerMod: true },
  { kmIdx: 45, row: 3, col: 7,  half: 'R', finger: 'R_THUMB',  x: 950,  y: 240, isInnerMod: true },
  { kmIdx: 46, row: 3, col: 8,  half: 'R', finger: 'R_INDEX',  x: 1050, y: 225 },
  { kmIdx: 47, row: 3, col: 9,  half: 'R', finger: 'R_INDEX',  x: 1150, y: 213 },
  { kmIdx: 48, row: 3, col: 10, half: 'R', finger: 'R_MIDDLE', x: 1250, y: 200 },
  { kmIdx: 49, row: 3, col: 11, half: 'R', finger: 'R_RING',   x: 1350, y: 225 },
  { kmIdx: 50, row: 3, col: 12, half: 'R', finger: 'R_PINKY',  x: 1450, y: 260 },
  { kmIdx: 51, row: 3, col: 13, half: 'R', finger: 'R_PINKY',  x: 1550, y: 260 },
  // Row 4 (keymap indices 52..65)
  { kmIdx: 52, row: 4, col: 0,  half: 'L', finger: 'L_PINKY',  x: 0,    y: 360 },
  { kmIdx: 53, row: 4, col: 1,  half: 'L', finger: 'L_PINKY',  x: 100,  y: 360 },
  { kmIdx: 54, row: 4, col: 2,  half: 'L', finger: 'L_RING',   x: 200,  y: 325 },
  { kmIdx: 55, row: 4, col: 3,  half: 'L', finger: 'L_MIDDLE', x: 300,  y: 300 },
  { kmIdx: 56, row: 4, col: 4,  half: 'L', finger: 'L_THUMB',  x: 415,  y: 350 },
  { kmIdx: 57, row: 4, col: 5,  half: 'L', finger: 'L_THUMB',  x: 520,  y: 350, rot: 10,  rx: 520,  ry: 450 },
  { kmIdx: 58, row: 4, col: 6,  half: 'L', finger: 'L_THUMB',  x: 622,  y: 371, rot: 20,  rx: 625,  ry: 470 },
  { kmIdx: 59, row: 4, col: 7,  half: 'R', finger: 'R_THUMB',  x: 928,  y: 371, rot: -20, rx: 1025, ry: 470 },
  { kmIdx: 60, row: 4, col: 8,  half: 'R', finger: 'R_THUMB',  x: 1030, y: 350, rot: -10, rx: 1130, ry: 450 },
  { kmIdx: 61, row: 4, col: 9,  half: 'R', finger: 'R_THUMB',  x: 1135, y: 350 },
  { kmIdx: 62, row: 4, col: 10, half: 'R', finger: 'R_MIDDLE', x: 1250, y: 300 },
  { kmIdx: 63, row: 4, col: 11, half: 'R', finger: 'R_RING',   x: 1350, y: 325 },
  { kmIdx: 64, row: 4, col: 12, half: 'R', finger: 'R_PINKY',  x: 1450, y: 360 },
  { kmIdx: 65, row: 4, col: 13, half: 'R', finger: 'R_PINKY',  x: 1550, y: 360 },
];

// Helper to build a single row of unibody keys from [binding, w, finger, half, extra] specs.
function buildUnibodyRows(rowSpecs) {
  const keys = [];
  const layer0 = [];
  rowSpecs.forEach((rowItems, rowIdx) => {
    let x = 0;
    for (const item of rowItems) {
      if (item.gap) {
        x += item.gap;
        continue;
      }
      const w = item.w || 100;
      const h = item.h || 100;
      const y = (item.y !== undefined ? item.y : rowIdx * 100);
      keys.push({
        kmIdx: keys.length,
        row: rowIdx,
        x: item.x !== undefined ? item.x : x,
        y,
        w,
        h,
        half: item.half,
        finger: item.finger,
        isHomeBump: Boolean(item.home),
        labelOverride: item.label || null,
      });
      layer0.push(parseBindingToken(item.b));
      if (item.x === undefined) x += w;
    }
  });
  return {
    geometry: normalizePhysicalGeometry(keys),
    layer0,
  };
}

// Standard 4-row QWERTY alpha rows shared across HHKB, ANSI 60%, and MacBook.
function buildQwertyMiddleRows({ tabW = 150, bsOrSlash, capsSpec, enterW = 225, lShiftW = 225, rShiftSpecs }) {
  return [
    // Row 1 (QWERTY)
    [
      { b: '&kp TAB', w: tabW, half: 'L', finger: 'L_PINKY' },
      { b: '&kp Q', half: 'L', finger: 'L_PINKY' },
      { b: '&kp W', half: 'L', finger: 'L_RING' },
      { b: '&kp E', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp R', half: 'L', finger: 'L_INDEX' },
      { b: '&kp T', half: 'L', finger: 'L_INDEX' },
      { b: '&kp Y', half: 'R', finger: 'R_INDEX' },
      { b: '&kp U', half: 'R', finger: 'R_INDEX' },
      { b: '&kp I', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp O', half: 'R', finger: 'R_RING' },
      { b: '&kp P', half: 'R', finger: 'R_PINKY' },
      { b: '&kp LBKT', half: 'R', finger: 'R_PINKY' },
      { b: '&kp RBKT', half: 'R', finger: 'R_PINKY' },
      bsOrSlash,
    ],
    // Row 2 (ASDF)
    [
      capsSpec,
      { b: '&kp A', half: 'L', finger: 'L_PINKY' },
      { b: '&kp S', half: 'L', finger: 'L_RING' },
      { b: '&kp D', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp F', half: 'L', finger: 'L_INDEX', home: true },
      { b: '&kp G', half: 'L', finger: 'L_INDEX' },
      { b: '&kp H', half: 'R', finger: 'R_INDEX' },
      { b: '&kp J', half: 'R', finger: 'R_INDEX', home: true },
      { b: '&kp K', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp L', half: 'R', finger: 'R_RING' },
      { b: '&kp SEMI', half: 'R', finger: 'R_PINKY' },
      { b: '&kp SQT', half: 'R', finger: 'R_PINKY' },
      { b: '&kp ENTER', w: enterW, half: 'R', finger: 'R_PINKY', label: '⏎' },
    ],
    // Row 3 (ZXCV)
    [
      { b: '&kp LSHFT', w: lShiftW, half: 'L', finger: 'L_PINKY', label: '⇧' },
      { b: '&kp Z', half: 'L', finger: 'L_PINKY' },
      { b: '&kp X', half: 'L', finger: 'L_RING' },
      { b: '&kp C', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp V', half: 'L', finger: 'L_INDEX' },
      { b: '&kp B', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N', half: 'R', finger: 'R_INDEX' },
      { b: '&kp M', half: 'R', finger: 'R_INDEX' },
      { b: '&kp COMMA', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp DOT', half: 'R', finger: 'R_RING' },
      { b: '&kp SLASH', half: 'R', finger: 'R_PINKY' },
      ...rShiftSpecs,
    ],
  ];
}

// 1. HHKB (60 keys, authentic 15u geometry with Ctrl on Row 2, Delete on Row 1, split RShift+Fn).
function buildHhkbPreset() {
  const rows = [
    [
      { b: '&kp ESC', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N1', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N2', half: 'L', finger: 'L_RING' },
      { b: '&kp N3', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp N4', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N5', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N6', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N7', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N8', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp N9', half: 'R', finger: 'R_RING' },
      { b: '&kp N0', half: 'R', finger: 'R_PINKY' },
      { b: '&kp MINUS', half: 'R', finger: 'R_PINKY' },
      { b: '&kp EQUAL', half: 'R', finger: 'R_PINKY' },
      { b: '&kp BSLH', half: 'R', finger: 'R_PINKY' },
      { b: '&kp GRAVE', half: 'R', finger: 'R_PINKY' },
    ],
    ...buildQwertyMiddleRows({
      tabW: 150,
      bsOrSlash: { b: '&kp BSPC', w: 150, half: 'R', finger: 'R_PINKY', label: 'DEL' },
      capsSpec: { b: '&kp LCTRL', w: 175, half: 'L', finger: 'L_PINKY', label: 'CTRL' },
      enterW: 225,
      lShiftW: 225,
      rShiftSpecs: [
        { b: '&kp RSHFT', w: 175, half: 'R', finger: 'R_PINKY', label: '⇧' },
        { b: '&kp FN', w: 100, half: 'R', finger: 'R_PINKY', label: 'Fn' },
      ],
    }),
    // Row 4: authentic HHKB symmetric bottom blockers (1.5u left, 2.5u right).
    [
      { gap: 150 },
      { b: '&kp LALT', w: 100, half: 'L', finger: 'L_THUMB', label: 'Alt' },
      { b: '&kp LGUI', w: 150, half: 'L', finger: 'L_THUMB', label: '◇' },
      { b: '&kp SPACE', w: 600, half: 'L', finger: 'L_THUMB' },
      { b: '&kp RGUI', w: 150, half: 'R', finger: 'R_THUMB', label: '◇' },
      { b: '&kp RALT', w: 100, half: 'R', finger: 'R_THUMB', label: 'Alt' },
    ],
  ];
  const { geometry, layer0 } = buildUnibodyRows(rows);
  return finalizeParsedLayout({
    id: 'hhkb',
    name: 'HHKB (60 鍵)',
    geometry,
    layerNames: ['layer_0'],
    rawLayers: [layer0],
  });
}

// 2. MacBook / macOS US ANSI (64 keys, 14.5u wide with half-height inverted-T arrows).
function buildMacAnsiPreset() {
  const rows = [
    [
      { b: '&kp GRAVE', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N1', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N2', half: 'L', finger: 'L_RING' },
      { b: '&kp N3', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp N4', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N5', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N6', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N7', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N8', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp N9', half: 'R', finger: 'R_RING' },
      { b: '&kp N0', half: 'R', finger: 'R_PINKY' },
      { b: '&kp MINUS', half: 'R', finger: 'R_PINKY' },
      { b: '&kp EQUAL', half: 'R', finger: 'R_PINKY' },
      { b: '&kp BSPC', w: 150, half: 'R', finger: 'R_PINKY', label: '⌫' },
    ],
    ...buildQwertyMiddleRows({
      tabW: 150,
      bsOrSlash: { b: '&kp BSLH', w: 100, half: 'R', finger: 'R_PINKY' },
      capsSpec: { b: '&kp CAPS', w: 175, half: 'L', finger: 'L_PINKY', label: '⇪' },
      enterW: 175,
      lShiftW: 225,
      rShiftSpecs: [{ b: '&kp RSHFT', w: 225, half: 'R', finger: 'R_PINKY', label: '⇧' }],
    }),
    // Row 4: MacBook bottom row + half-height inverted-T arrows.
    [
      { b: '&kp GLOBE', w: 100, half: 'L', finger: 'L_PINKY', label: 'fn' },
      { b: '&kp LCTRL', w: 100, half: 'L', finger: 'L_PINKY', label: '⌃' },
      { b: '&kp LOPT', w: 100, half: 'L', finger: 'L_THUMB', label: '⌥' },
      { b: '&kp LCMD', w: 125, half: 'L', finger: 'L_THUMB', label: '⌘' },
      { b: '&kp SPACE', w: 500, half: 'L', finger: 'L_THUMB' },
      { b: '&kp RCMD', w: 125, half: 'R', finger: 'R_THUMB', label: '⌘' },
      { b: '&kp ROPT', w: 100, half: 'R', finger: 'R_THUMB', label: '⌥' },
      { b: '&kp LEFT', x: 1150, y: 450, w: 100, h: 50, half: 'R', finger: 'R_PINKY' },
      { b: '&kp UP',   x: 1250, y: 400, w: 100, h: 50, half: 'R', finger: 'R_PINKY' },
      { b: '&kp DOWN', x: 1250, y: 450, w: 100, h: 50, half: 'R', finger: 'R_PINKY' },
      { b: '&kp RIGHT', x: 1350, y: 450, w: 100, h: 50, half: 'R', finger: 'R_PINKY' },
    ],
  ];
  const { geometry, layer0 } = buildUnibodyRows(rows);
  return finalizeParsedLayout({
    id: 'mac-ansi',
    name: 'MacBook / Mac ANSI',
    geometry,
    layerNames: ['layer_0'],
    rawLayers: [layer0],
  });
}

// 3. Standard ANSI 60% (61 keys, classic 15u US mechanical keyboard).
function buildAnsi60Preset() {
  const rows = [
    [
      { b: '&kp GRAVE', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N1', half: 'L', finger: 'L_PINKY' },
      { b: '&kp N2', half: 'L', finger: 'L_RING' },
      { b: '&kp N3', half: 'L', finger: 'L_MIDDLE' },
      { b: '&kp N4', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N5', half: 'L', finger: 'L_INDEX' },
      { b: '&kp N6', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N7', half: 'R', finger: 'R_INDEX' },
      { b: '&kp N8', half: 'R', finger: 'R_MIDDLE' },
      { b: '&kp N9', half: 'R', finger: 'R_RING' },
      { b: '&kp N0', half: 'R', finger: 'R_PINKY' },
      { b: '&kp MINUS', half: 'R', finger: 'R_PINKY' },
      { b: '&kp EQUAL', half: 'R', finger: 'R_PINKY' },
      { b: '&kp BSPC', w: 200, half: 'R', finger: 'R_PINKY', label: 'BKSP' },
    ],
    ...buildQwertyMiddleRows({
      tabW: 150,
      bsOrSlash: { b: '&kp BSLH', w: 150, half: 'R', finger: 'R_PINKY' },
      capsSpec: { b: '&kp CAPS', w: 175, half: 'L', finger: 'L_PINKY', label: 'CAPS' },
      enterW: 225,
      lShiftW: 225,
      rShiftSpecs: [{ b: '&kp RSHFT', w: 275, half: 'R', finger: 'R_PINKY', label: '⇧' }],
    }),
    [
      { b: '&kp LCTRL', w: 125, half: 'L', finger: 'L_PINKY' },
      { b: '&kp LWIN', w: 125, half: 'L', finger: 'L_THUMB' },
      { b: '&kp LALT', w: 125, half: 'L', finger: 'L_THUMB' },
      { b: '&kp SPACE', w: 625, half: 'L', finger: 'L_THUMB' },
      { b: '&kp RALT', w: 125, half: 'R', finger: 'R_THUMB' },
      { b: '&kp FN', w: 125, half: 'R', finger: 'R_THUMB', label: 'Fn' },
      { b: '&kp APP', w: 125, half: 'R', finger: 'R_PINKY' },
      { b: '&kp RCTRL', w: 125, half: 'R', finger: 'R_PINKY' },
    ],
  ];
  const { geometry, layer0 } = buildUnibodyRows(rows);
  return finalizeParsedLayout({
    id: 'ansi-60',
    name: '標準 ANSI 60% (61 鍵)',
    geometry,
    layerNames: ['layer_0'],
    rawLayers: [layer0],
  });
}

// 4. Corne 42-key (3x6+3 columnar-staggered split with dual mo 1 + L1 digits on home/top rows).
function buildCorne42Preset() {
  const leftStagger = [35, 35, 12, 0, 12, 24];
  const rightStagger = [24, 12, 0, 12, 35, 35];
  const leftFingers = ['L_PINKY', 'L_PINKY', 'L_RING', 'L_MIDDLE', 'L_INDEX', 'L_INDEX'];
  const rightFingers = ['R_INDEX', 'R_INDEX', 'R_MIDDLE', 'R_RING', 'R_PINKY', 'R_PINKY'];

  const rawKeys = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      rawKeys.push({
        kmIdx: rawKeys.length,
        row: r + 1,
        x: c * 100,
        y: r * 100 + leftStagger[c],
        half: 'L',
        finger: leftFingers[c],
      });
    }
    for (let c = 0; c < 6; c += 1) {
      rawKeys.push({
        kmIdx: rawKeys.length,
        row: r + 1,
        x: 850 + c * 100,
        y: r * 100 + rightStagger[c],
        half: 'R',
        finger: rightFingers[c],
      });
    }
  }
  // 6 fanned Corne thumb keys (3 left, 3 right).
  rawKeys.push(
    { kmIdx: 36, row: 4, x: 350, y: 332, half: 'L', finger: 'L_THUMB' },
    { kmIdx: 37, row: 4, x: 455, y: 344, rot: 12, rx: 455, ry: 444, half: 'L', finger: 'L_THUMB', isInnerMod: true },
    { kmIdx: 38, row: 4, x: 565, y: 362, h: 125, rot: 24, rx: 565, ry: 462, half: 'L', finger: 'L_THUMB' },
    { kmIdx: 39, row: 4, x: 785, y: 362, h: 125, rot: -24, rx: 885, ry: 462, half: 'R', finger: 'R_THUMB' },
    { kmIdx: 40, row: 4, x: 895, y: 344, rot: -12, rx: 995, ry: 444, half: 'R', finger: 'R_THUMB', isInnerMod: true },
    { kmIdx: 41, row: 4, x: 1000, y: 332, half: 'R', finger: 'R_THUMB' }
  );

  const corneKeymap = `
  keymap {
    layer_0 {
      bindings = <
        &kp TAB   &kp Q &kp W &kp E &kp R &kp T     &kp Y &kp U &kp I     &kp O   &kp P    &kp BSPC
        &kp LCTRL &kp A &kp S &kp D &kp F &kp G     &kp H &kp J &kp K     &kp L   &kp SEMI &kp SQT
        &kp LSHFT &kp Z &kp X &kp C &kp V &kp B     &kp N &kp M &kp COMMA &kp DOT &kp FSLH &kp ESC
                              &kp LGUI &mo 1 &kp SPACE  &kp ENTER &mo 1 &kp RALT
      >;
    };
    layer_1 {
      bindings = <
        &kp GRAVE &kp N1 &kp N2 &kp N3 &kp N4 &kp N5   &kp N6   &kp N7   &kp N8   &kp N9    &kp N0    &trans
        &trans    &kp N1 &kp N2 &kp N3 &kp N4 &kp N5   &kp N6   &kp N7   &kp N8   &kp N9    &kp N0    &trans
        &trans    &trans &trans &trans &trans &trans   &kp BSLH &kp LBKT &kp RBKT &kp MINUS &kp EQUAL &trans
                                &trans &trans &trans   &trans   &trans   &trans
      >;
    };
  };`;

  return parseZmkKeymap(corneKeymap, normalizePhysicalGeometry(rawKeys), {
    id: 'corne-42',
    name: 'Corne (42 鍵分體)',
  });
}

// 5. Sofle / Lily58 (58-key 4x6+5 columnar-staggered split with dedicated top number row).
function buildSofle58Preset() {
  const leftStagger = [35, 35, 12, 0, 12, 24];
  const rightStagger = [24, 12, 0, 12, 35, 35];
  const leftFingers = ['L_PINKY', 'L_PINKY', 'L_RING', 'L_MIDDLE', 'L_INDEX', 'L_INDEX'];
  const rightFingers = ['R_INDEX', 'R_INDEX', 'R_MIDDLE', 'R_RING', 'R_PINKY', 'R_PINKY'];

  const rawKeys = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      rawKeys.push({
        kmIdx: rawKeys.length,
        row: r,
        x: c * 100,
        y: r * 100 + leftStagger[c],
        half: 'L',
        finger: leftFingers[c],
      });
    }
    for (let c = 0; c < 6; c += 1) {
      rawKeys.push({
        kmIdx: rawKeys.length,
        row: r,
        x: 900 + c * 100,
        y: r * 100 + rightStagger[c],
        half: 'R',
        finger: rightFingers[c],
      });
    }
  }
  // 10 bottom/thumb keys (5 left, 5 right).
  rawKeys.push(
    { kmIdx: 48, row: 4, x: 200, y: 422, half: 'L', finger: 'L_RING' },
    { kmIdx: 49, row: 4, x: 300, y: 418, half: 'L', finger: 'L_MIDDLE' },
    { kmIdx: 50, row: 4, x: 400, y: 425, half: 'L', finger: 'L_THUMB' },
    { kmIdx: 51, row: 4, x: 505, y: 438, rot: 12, rx: 505, ry: 538, half: 'L', finger: 'L_THUMB', isInnerMod: true },
    { kmIdx: 52, row: 4, x: 615, y: 455, rot: 22, rx: 615, ry: 555, half: 'L', finger: 'L_THUMB' },
    { kmIdx: 53, row: 4, x: 785, y: 455, rot: -22, rx: 885, ry: 555, half: 'R', finger: 'R_THUMB' },
    { kmIdx: 54, row: 4, x: 895, y: 438, rot: -12, rx: 995, ry: 538, half: 'R', finger: 'R_THUMB', isInnerMod: true },
    { kmIdx: 55, row: 4, x: 1000, y: 425, half: 'R', finger: 'R_THUMB' },
    { kmIdx: 56, row: 4, x: 1100, y: 418, half: 'R', finger: 'R_MIDDLE' },
    { kmIdx: 57, row: 4, x: 1200, y: 422, half: 'R', finger: 'R_RING' }
  );

  const sofleKeymap = `
  keymap {
    layer_0 {
      bindings = <
        &kp ESC   &kp N1 &kp N2 &kp N3 &kp N4 &kp N5   &kp N6 &kp N7 &kp N8    &kp N9  &kp N0   &kp MINUS
        &kp TAB   &kp Q  &kp W  &kp E  &kp R  &kp T    &kp Y  &kp U  &kp I     &kp O   &kp P    &kp BSPC
        &kp LCTRL &kp A  &kp S  &kp D  &kp F  &kp G    &kp H  &kp J  &kp K     &kp L   &kp SEMI &kp SQT
        &kp LSHFT &kp Z  &kp X  &kp C  &kp V  &kp B    &kp N  &kp M  &kp COMMA &kp DOT &kp FSLH &kp RSHFT
                  &kp GRAVE &kp LGUI &kp LALT &mo 1 &kp SPACE  &kp ENTER &mo 1 &kp LBKT &kp RBKT &kp EQUAL
      >;
    };
    layer_1 {
      bindings = <
        &trans &kp F1 &kp F2 &kp F3 &kp F4 &kp F5      &kp F6   &kp F7   &kp F8 &kp F9    &kp F10  &trans
        &trans &trans &trans &trans &trans &trans      &kp PGUP &trans   &kp UP &trans    &trans   &trans
        &trans &trans &trans &trans &trans &trans      &kp PGDN &kp LEFT &kp DOWN &kp RIGHT &trans &trans
        &trans &trans &trans &trans &trans &trans      &kp BSLH &kp LBKT &kp RBKT &kp MINUS &kp EQUAL &trans
               &trans &trans &trans &trans &trans      &trans   &trans   &trans &trans &trans
      >;
    };
  };`;

  return parseZmkKeymap(sofleKeymap, normalizePhysicalGeometry(rawKeys), {
    id: 'sofle-58',
    name: 'Sofle / Lily58 (58 鍵分體)',
  });
}

// 6. torabo-tsuki LP (L · 66-key) with active top number row + inner mouse keys.
function buildToraboLPreset() {
  const row0 = [
    { kmIdx: 0,  row: 0, half: 'L', finger: 'L_PINKY',  x: 0,    y: 60 },
    { kmIdx: 1,  row: 0, half: 'L', finger: 'L_PINKY',  x: 100,  y: 60 },
    { kmIdx: 2,  row: 0, half: 'L', finger: 'L_RING',   x: 200,  y: 25 },
    { kmIdx: 3,  row: 0, half: 'L', finger: 'L_MIDDLE', x: 300,  y: 0 },
    { kmIdx: 4,  row: 0, half: 'L', finger: 'L_INDEX',  x: 400,  y: 13 },
    { kmIdx: 5,  row: 0, half: 'L', finger: 'L_INDEX',  x: 500,  y: 25 },
    { kmIdx: 6,  row: 0, half: 'R', finger: 'R_INDEX',  x: 1050, y: 25 },
    { kmIdx: 7,  row: 0, half: 'R', finger: 'R_INDEX',  x: 1150, y: 13 },
    { kmIdx: 8,  row: 0, half: 'R', finger: 'R_MIDDLE', x: 1250, y: 0 },
    { kmIdx: 9,  row: 0, half: 'R', finger: 'R_RING',   x: 1350, y: 25 },
    { kmIdx: 10, row: 0, half: 'R', finger: 'R_PINKY',  x: 1450, y: 60 },
    { kmIdx: 11, row: 0, half: 'R', finger: 'R_PINKY',  x: 1550, y: 60 },
  ];
  const shiftedM = PHYSICAL_LAYOUT_M.map((k) => ({
    ...k,
    y: k.y + 100,
    ry: k.ry ? k.ry + 100 : 0,
  }));
  const innerRow2 = [
    { kmIdx: 30, row: 2, half: 'L', finger: 'L_INDEX', x: 600, y: 240 },
    { kmIdx: 31, row: 2, half: 'R', finger: 'R_INDEX', x: 950, y: 240 },
  ];
  const allL = [...row0, ...shiftedM, ...innerRow2].sort((a, b) => a.kmIdx - b.kmIdx);
  // Populate Row 0 with standard 1..0 + MINUS so Daqian top row is directly on Layer 0.
  const lKeymap = DEFAULT_ZMK_KEYMAP.replace(
    '&none             &none     &none     &none  &none  &none                               &none  &none  &none      &none     &none      &none',
    '&kp ESC           &kp N1    &kp N2    &kp N3 &kp N4 &kp N5                              &kp N6 &kp N7 &kp N8     &kp N9    &kp N0     &kp MINUS'
  );
  return parseZmkKeymap(lKeymap, normalizePhysicalGeometry(allL), {
    id: 'torabo-l',
    name: 'torabo-tsuki LP (L · 66 鍵)',
  });
}

// 7. torabo-tsuki LP (M · 52-key) default preset.
export function buildToraboMPreset(customKeymapSource = DEFAULT_ZMK_KEYMAP) {
  return parseZmkKeymap(customKeymapSource, normalizePhysicalGeometry(PHYSICAL_LAYOUT_M), {
    id: 'torabo-m',
    name: 'torabo-tsuki LP (M · 52 鍵)',
  });
}

// Registry of all curated presets shown in the topbar selector and ?layout= URL param.
export const KEYBOARD_PRESETS = [
  { id: 'torabo-m', label: 'torabo-tsuki LP (M · 52)', build: () => buildToraboMPreset() },
  { id: 'torabo-l', label: 'torabo-tsuki LP (L · 66)', build: buildToraboLPreset },
  { id: 'mac-ansi', label: 'MacBook / Mac ANSI',       build: buildMacAnsiPreset },
  { id: 'hhkb',     label: 'HHKB (60 鍵)',              build: buildHhkbPreset },
  { id: 'ansi-60',  label: '標準 ANSI 60% (61 鍵)',     build: buildAnsi60Preset },
  { id: 'corne-42', label: 'Corne (42 鍵分體)',          build: buildCorne42Preset },
  { id: 'sofle-58', label: 'Sofle / Lily58 (58 鍵)',    build: buildSofle58Preset },
];

export function loadPresetLayout(presetId) {
  const entry = KEYBOARD_PRESETS.find((p) => p.id === presetId) || KEYBOARD_PRESETS[0];
  return entry.build();
}
