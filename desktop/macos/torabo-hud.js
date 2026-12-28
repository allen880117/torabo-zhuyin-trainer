#!/usr/bin/osascript -l JavaScript
/**
 * Zero-install macOS translucent click-through keyboard overlay.
 *
 * Uses macOS built-in /usr/bin/osascript (JXA) + AppKit NSPanel + WKWebView
 * so no Xcode install or third-party runtime is needed.
 */

ObjC.import('Cocoa');
ObjC.import('WebKit');

const DEFAULT_URL = 'https://allen880117.github.io/torabo-zhuyin-trainer/hud.html?native=1';

// Explicit AppKit ABI constants avoid BridgeSupport enum gaps across macOS versions.
const NS_ACTIVATION_POLICY_ACCESSORY = 1;
const NS_STYLE_BORDERLESS = 0;
const NS_STYLE_NONACTIVATING_PANEL = 1 << 7;
const NS_BACKING_STORE_BUFFERED = 2;
const NS_STATUS_WINDOW_LEVEL = 25;
const NS_COLLECTION_CAN_JOIN_ALL_SPACES = 1 << 0;
const NS_COLLECTION_STATIONARY = 1 << 4;
const NS_COLLECTION_FULLSCREEN_AUX = 1 << 8;
const NS_VIEW_WIDTH_SIZABLE = 2;
const NS_VIEW_HEIGHT_SIZABLE = 16;
const NS_VIEW_MIN_Y_MARGIN = 8;
const NS_VIEW_MIN_X_MARGIN = 1;
const NS_VARIABLE_STATUS_ITEM_LENGTH = -1.0;
const NS_BOX_CUSTOM = 4;
const NS_NO_TITLE = 0;
const NS_BEZEL_ROUNDED = 1;
const DRAG_BAR_H = 28;

const PRESETS = [
  { id: 'torabo-m', label: 'torabo-tsuki LP (M · 52)' },
  { id: 'torabo-l', label: 'torabo-tsuki LP (L · 66)' },
  { id: 'mac-ansi', label: 'MacBook / Mac ANSI' },
  { id: 'hhkb', label: 'HHKB (60 鍵)' },
  { id: 'ansi-60', label: '標準 ANSI 60%' },
  { id: 'corne-42', label: 'Corne (42 鍵分體)' },
  { id: 'sofle-58', label: 'Sofle / Lily58 (58 鍵)' },
];

const DISPLAY_MODES = [
  { id: 'zhuyin-l1', label: '注音 + L1 副標' },
  { id: 'english-l1', label: '英文 + L1 副標' },
  { id: 'zhuyin-only', label: '純注音' },
  { id: 'english-only', label: '純英文' },
];

const SIZES = [
  { w: 320, h: 124, label: '極小 (320px)' },
  { w: 390, h: 150, label: '精巧 · 預設 (390px)' },
  { w: 480, h: 184, label: '小 (480px)' },
  { w: 600, h: 228, label: '中 (600px)' },
  { w: 720, h: 272, label: '大 (720px)' },
];

function run(argv) {
  const hudUrl = (argv && argv.length > 0 && argv[0]) ? String(argv[0]) : DEFAULT_URL;

  const state = {
    visible: true,
    locked: true,
    activeLayer: 0,
    displayMode: 'zhuyin-l1',
    layerRowPref: 'home',
    opacity: 0.68,
    theme: 'dark',
    presetId: 'torabo-m',
    dock: 'bottom-center',
    width: 390,
    height: 150,
    lastTitleSeq: 0,
  };

  // Run as a lightweight Menu Bar accessory app (no Dock icon clutter).
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(NS_ACTIVATION_POLICY_ACCESSORY);

  // Create a borderless, non-activating floating NSPanel across all Spaces & full-screen apps.
  const styleMask = NS_STYLE_BORDERLESS | NS_STYLE_NONACTIVATING_PANEL;
  const initRect = $.NSMakeRect(200, 80, state.width, state.height);
  const panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    initRect,
    styleMask,
    NS_BACKING_STORE_BUFFERED,
    false
  );
  panel.setLevel(NS_STATUS_WINDOW_LEVEL);
  panel.setCollectionBehavior(
    NS_COLLECTION_CAN_JOIN_ALL_SPACES |
    NS_COLLECTION_FULLSCREEN_AUX |
    NS_COLLECTION_STATIONARY
  );
  panel.setOpaque(false);
  panel.setHasShadow(false);
  panel.setBackgroundColor($.NSColor.clearColor);
  panel.setHidesOnDeactivate(false);
  panel.setIgnoresMouseEvents(true);
  panel.setMovableByWindowBackground(true);

  let statusItem = null;
  let webView = null;
  let dragBar = null;
  const reqUrl = $.NSURL.URLWithString($(hudUrl));

  // Extract local loopback origin (http://127.0.0.1:<port>) when served by local_server.py.
  const localOriginMatch = /^(http:\/\/127\.0\.0\.1:\d+)/.exec(hudUrl);
  const localOrigin = localOriginMatch ? localOriginMatch[1] : null;

  // Build fallback URL with query params when running without a local loopback server.
  function buildFallbackUrl() {
    const base = hudUrl.split('?')[0];
    const q = [
      'native=1',
      `layer=${encodeURIComponent(String(state.activeLayer))}`,
      `mode=${encodeURIComponent(state.displayMode)}`,
      `row=${encodeURIComponent(state.layerRowPref)}`,
      `opacity=${encodeURIComponent(String(state.opacity))}`,
      `theme=${encodeURIComponent(state.theme)}`,
      `preset=${encodeURIComponent(state.presetId)}`,
      `locked=${state.locked ? '1' : '0'}`,
    ].join('&');
    return `${base}?${q}`;
  }

  function refreshStatusTitle() {
    if (!statusItem || !statusItem.button) return;
    if (!state.visible) {
      statusItem.button.setTitle($('⌨ 隱'));
      return;
    }
    const lockMark = state.locked ? '' : ' 🔓';
    statusItem.button.setTitle($(`⌨ L${state.activeLayer}${lockMark}`));
  }

  // Push HUD state via localhost loopback SSE (avoids JXA ObjC completion-handler blocks).
  function pushHudState(patch) {
    Object.assign(state, patch);
    const statePatch = {
      activeLayer: state.activeLayer,
      displayMode: state.displayMode,
      layerRowPref: state.layerRowPref,
      opacity: state.opacity,
      theme: state.theme,
      presetId: state.presetId,
      locked: state.locked,
    };
    if (localOrigin) {
      const encoded = encodeURIComponent(JSON.stringify({ type: 'state', patch: statePatch }));
      const pushUrl = $.NSURL.URLWithString($(`${localOrigin}/api/push?payload=${encoded}`));
      $.NSData.dataWithContentsOfURL(pushUrl);
    } else if (webView) {
      const nextUrl = $.NSURL.URLWithString($(buildFallbackUrl()));
      webView.loadRequest($.NSURLRequest.requestWithURL(nextUrl));
    }
    refreshStatusTitle();
  }

  // Find the screen currently containing the mouse pointer (falls back to mainScreen).
  function findActiveScreen() {
    const mouse = $.NSEvent.mouseLocation;
    const screens = $.NSScreen.screens;
    const count = screens.count;
    for (let i = 0; i < count; i += 1) {
      const scr = screens.objectAtIndex(i);
      const f = scr.frame;
      if (
        mouse.x >= f.origin.x &&
        mouse.x <= f.origin.x + f.size.width &&
        mouse.y >= f.origin.y &&
        mouse.y <= f.origin.y + f.size.height
      ) {
        return scr;
      }
    }
    return $.NSScreen.mainScreen;
  }

  function positionPanel(dockMode = state.dock) {
    state.dock = dockMode;
    const screen = findActiveScreen();
    const vf = screen.visibleFrame;
    const pad = 18;
    const w = state.width;
    const h = state.height + (state.locked ? 0 : DRAG_BAR_H);
    let x = vf.origin.x + (vf.size.width - w) / 2;
    let y = vf.origin.y + pad;

    if (dockMode === 'bottom-left') {
      x = vf.origin.x + pad;
      y = vf.origin.y + pad;
    } else if (dockMode === 'bottom-right') {
      x = vf.origin.x + vf.size.width - w - pad;
      y = vf.origin.y + pad;
    } else if (dockMode === 'top-center') {
      x = vf.origin.x + (vf.size.width - w) / 2;
      y = vf.origin.y + vf.size.height - h - pad;
    }
    panel.setFrameDisplay($.NSMakeRect(Math.round(x), Math.round(y), w, h), true);
  }

  function setVisible(show) {
    state.visible = Boolean(show);
    if (state.visible) {
      panel.orderFrontRegardless;
    } else {
      panel.orderOut(null);
    }
    refreshStatusTitle();
  }

  function setClickThrough(locked) {
    const nextLocked = Boolean(locked);
    if (nextLocked === state.locked) return;
    state.locked = nextLocked;

    // Expand panel upward by DRAG_BAR_H when unlocked so the keyboard stays anchored in place.
    const f = panel.frame;
    const nextH = state.height + (state.locked ? 0 : DRAG_BAR_H);
    panel.setFrameDisplay(
      $.NSMakeRect(Math.round(f.origin.x), Math.round(f.origin.y), state.width, nextH),
      true
    );
    if (webView) {
      webView.setFrame($.NSMakeRect(0, 0, state.width, state.height));
    }
    if (dragBar) {
      dragBar.setFrame($.NSMakeRect(0, state.height, state.width, DRAG_BAR_H));
      dragBar.setHidden(state.locked);
    }

    panel.setIgnoresMouseEvents(state.locked);
    pushHudState({ locked: state.locked });
  }

  // Poll document.title bridge without needing ObjC WKScriptMessageHandler protocols in JXA.
  function pollTitleBridge() {
    if (!webView) return;
    try {
      const rawTitle = ObjC.unwrap(webView.title);
      if (!rawTitle || !rawTitle.startsWith('TORABO:')) return;
      const msg = JSON.parse(rawTitle.slice(7));
      if (!msg || typeof msg.seq !== 'number' || msg.seq <= state.lastTitleSeq) return;
      state.lastTitleSeq = msg.seq;

      if (msg.type === 'state' && typeof msg.activeLayer === 'number') {
        if (state.activeLayer !== msg.activeLayer) {
          state.activeLayer = msg.activeLayer;
          refreshStatusTitle();
        }
      } else if (msg.type === 'hostAction') {
        if (msg.action === 'toggleVisible') setVisible(!state.visible);
        else if (msg.action === 'toggleLock') setClickThrough(!state.locked);
        else if (msg.action === 'followScreen') positionPanel(state.dock);
        else if (msg.action === 'quit') app.terminate(null);
      }
    } catch (_err) {
      // Ignore transient titles while loading.
    }
  }

  // Plain NSObject subclass (no protocols) handling Menu Bar clicks and periodic bridge ticks.
  ObjC.registerSubclass({
    name: 'ToraboHudDelegate',
    superclass: 'NSObject',
    methods: {
      'onAction:': {
        types: ['void', ['id']],
        implementation: function (sender) {
          const cmd = ObjC.unwrap(sender.representedObject);
          if (!cmd) return;
          const [kind, val] = cmd.split(':');

          if (kind === 'toggleVisible') setVisible(!state.visible);
          else if (kind === 'toggleLock') setClickThrough(!state.locked);
          else if (kind === 'layer') {
            setVisible(true);
            pushHudState({ activeLayer: Number(val) });
          } else if (kind === 'mode') {
            setVisible(true);
            pushHudState({ displayMode: val });
          } else if (kind === 'row') {
            pushHudState({ layerRowPref: val });
          } else if (kind === 'opacity') {
            pushHudState({ opacity: Number(val) });
          } else if (kind === 'theme') {
            pushHudState({ theme: val });
          } else if (kind === 'preset') {
            pushHudState({ presetId: val, activeLayer: 0 });
          } else if (kind === 'size') {
            const [wStr, hStr] = val.split('x');
            state.width = Number(wStr);
            state.height = Number(hStr);
            positionPanel(state.dock);
            if (webView) webView.setFrame($.NSMakeRect(0, 0, state.width, state.height));
            if (dragBar) dragBar.setFrame($.NSMakeRect(0, state.height, state.width, DRAG_BAR_H));
          } else if (kind === 'dock') {
            positionPanel(val);
          } else if (kind === 'reload') {
            webView.loadRequest($.NSURLRequest.requestWithURL(reqUrl));
          } else if (kind === 'quit') {
            app.terminate(null);
          }
        },
      },
      'onTick:': {
        types: ['void', ['id']],
        implementation: function () {
          pollTitleBridge();
        },
      },
      'onLockClick:': {
        types: ['void', ['id']],
        implementation: function () {
          setClickThrough(true);
        },
      },
    },
  });

  const delegate = $.ToraboHudDelegate.alloc.init;

  // Build transparent WKWebView inside the borderless NSPanel.
  const config = $.WKWebViewConfiguration.alloc.init;
  webView = $.WKWebView.alloc.initWithFrameConfiguration(
    $.NSMakeRect(0, 0, state.width, state.height),
    config
  );
  webView.setAutoresizingMask(NS_VIEW_WIDTH_SIZABLE | NS_VIEW_HEIGHT_SIZABLE);
  webView.setValueForKey($.NSNumber.numberWithBool(false), $('drawsBackground'));
  panel.contentView.addSubview(webView);
  webView.loadRequest($.NSURLRequest.requestWithURL(reqUrl));

  // Native AppKit drag bar revealed only when unlocked so WKWebView does not steal window drags.
  dragBar = $.NSBox.alloc.initWithFrame($.NSMakeRect(0, state.height, state.width, DRAG_BAR_H));
  dragBar.setBoxType(NS_BOX_CUSTOM);
  dragBar.setTitlePosition(NS_NO_TITLE);
  dragBar.setContentViewMargins($.NSMakeSize(0, 0));
  dragBar.setBorderWidth(0);
  dragBar.setCornerRadius(10);
  dragBar.setFillColor($.NSColor.colorWithRedGreenBlueAlpha(0.05, 0.45, 0.54, 0.94));
  dragBar.setAutoresizingMask(NS_VIEW_WIDTH_SIZABLE | NS_VIEW_MIN_Y_MARGIN);
  dragBar.setHidden(true);

  const dragLabel = $.NSTextField.alloc.initWithFrame(
    $.NSMakeRect(10, 4, state.width - 96, 20)
  );
  dragLabel.setStringValue($('🔓 按住拖曳移動'));
  dragLabel.setEditable(false);
  dragLabel.setBezeled(false);
  dragLabel.setDrawsBackground(false);
  dragLabel.setSelectable(false);
  dragLabel.setTextColor($.NSColor.whiteColor);
  dragLabel.setAutoresizingMask(NS_VIEW_WIDTH_SIZABLE);
  dragBar.contentView.addSubview(dragLabel);

  const lockBtn = $.NSButton.alloc.initWithFrame(
    $.NSMakeRect(state.width - 80, 3, 72, 22)
  );
  lockBtn.setTitle($('🔒 鎖定'));
  lockBtn.setBezelStyle(NS_BEZEL_ROUNDED);
  lockBtn.setTarget(delegate);
  lockBtn.setAction('onLockClick:');
  lockBtn.setAutoresizingMask(NS_VIEW_MIN_X_MARGIN);
  dragBar.contentView.addSubview(lockBtn);
  panel.contentView.addSubview(dragBar);

  // Helper to construct NSMenuItem bound to delegate.
  function makeItem(title, cmd) {
    const item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(
      $(title),
      'onAction:',
      $('')
    );
    item.setTarget(delegate);
    item.setRepresentedObject($(cmd));
    return item;
  }

  function makeSubmenu(title, entries) {
    const parent = $.NSMenuItem.alloc.init;
    parent.setTitle($(title));
    const sub = $.NSMenu.alloc.init;
    for (const [label, cmd] of entries) {
      sub.addItem(makeItem(label, cmd));
    }
    parent.setSubmenu(sub);
    return parent;
  }

  // Construct macOS Menu Bar controls.
  statusItem = $.NSStatusBar.systemStatusBar.statusItemWithLength(NS_VARIABLE_STATUS_ITEM_LENGTH);
  const menu = $.NSMenu.alloc.init;
  menu.addItem(makeItem('顯示 / 隱藏浮窗', 'toggleVisible:1'));
  menu.addItem(makeItem('鎖定 / 解鎖滑鼠穿透（解鎖可點選與拖曳）', 'toggleLock:1'));
  menu.addItem($.NSMenuItem.separatorItem);

  menu.addItem(makeSubmenu('切換層數 (Layer)', [
    ['L0 基本（主鍵＋L1 副標）', 'layer:0'],
    ['L1 數字 / 符號', 'layer:1'],
    ['L2 方向鍵 / 媒體', 'layer:2'],
    ['L3 滑鼠滾輪', 'layer:3'],
    ['L4 F1–F12 / 藍牙 (Tri-layer)', 'layer:4'],
  ]));

  menu.addItem(makeSubmenu('標示模式', DISPLAY_MODES.map((m) => [m.label, `mode:${m.id}`])));

  menu.addItem(makeSubmenu('L1 數字偏好列', [
    ['中排 A–;', 'row:home'],
    ['上排 Q–P', 'row:top'],
    ['雙排同顯', 'row:both'],
  ]));

  menu.addItem(makeSubmenu('透明度', [
    ['30%（極淡）', 'opacity:0.30'],
    ['45%（柔和）', 'opacity:0.45'],
    ['65%（預設）', 'opacity:0.65'],
    ['80%（清晰）', 'opacity:0.80'],
    ['92%（高對比）', 'opacity:0.92'],
  ]));

  menu.addItem(makeSubmenu('視窗大小', SIZES.map((s) => [s.label, `size:${s.w}x${s.h}`])));

  menu.addItem(makeSubmenu('停靠位置', [
    ['中下（目前滑鼠螢幕）', 'dock:bottom-center'],
    ['右下（目前滑鼠螢幕）', 'dock:bottom-right'],
    ['左下（目前滑鼠螢幕）', 'dock:bottom-left'],
    ['中上（目前滑鼠螢幕）', 'dock:top-center'],
  ]));

  menu.addItem(makeSubmenu('毛玻璃主題', [
    ['深色毛玻璃', 'theme:dark'],
    ['淺色毛玻璃', 'theme:light'],
    ['跟隨系統', 'theme:auto'],
  ]));

  menu.addItem(makeSubmenu('鍵盤配置', PRESETS.map((p) => [p.label, `preset:${p.id}`])));

  menu.addItem($.NSMenuItem.separatorItem);
  menu.addItem(makeItem('重新載入鍵盤畫面', 'reload:1'));
  menu.addItem(makeItem('結束 Torabo HUD', 'quit:1'));
  statusItem.setMenu(menu);

  // Schedule lightweight 150ms bridge poll on common run-loop modes (works while menus open).
  const timer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
    0.15,
    delegate,
    'onTick:',
    null,
    true
  );
  const commonModes = $.NSRunLoopCommonModes || $('kCFRunLoopCommonModes');
  $.NSRunLoop.mainRunLoop.addTimerForMode(timer, commonModes);

  positionPanel('bottom-center');
  refreshStatusTitle();
  panel.orderFrontRegardless;

  app.run;
}
