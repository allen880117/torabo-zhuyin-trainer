/**
 * Standalone transparent HUD host for macOS (JXA / Hammerspoon WKWebView)
 * and Windows (WebView2), plus direct browser preview at /hud.html.
 *
 * Exposes `window.toraboBridge` so any native OS shell can control layers,
 * display modes, opacity, presets, and live global key highlights identically.
 */

import { ToraboOverlayHud } from '../extension/overlay.js';
import {
  DISPLAY_MODES,
  DEFAULT_STATE,
  nextDisplayMode,
  normalizeState,
} from '../extension/state.js';

const LOCAL_STORAGE_KEY = 'toraboDesktopHudState_v1';

// Parse initial overrides from URL query parameters (?native=1&theme=dark&opacity=0.68).
function readQueryOverrides() {
  const params = new URLSearchParams(window.location.search);
  const patch = {};
  if (params.has('layer')) patch.activeLayer = Number(params.get('layer'));
  if (params.has('mode')) patch.displayMode = params.get('mode');
  if (params.has('row')) patch.layerRowPref = params.get('row');
  if (params.has('opacity')) patch.opacity = Number(params.get('opacity'));
  if (params.has('scale')) patch.scale = Number(params.get('scale'));
  if (params.has('theme')) patch.theme = params.get('theme');
  if (params.has('preset')) patch.presetId = params.get('preset');
  if (params.has('locked')) patch.locked = params.get('locked') === '1' || params.get('locked') === 'true';
  return {
    nativeHost: params.get('native') === '1',
    hidePill: params.get('pill') === '0',
    useEvents: params.get('events') === '1',
    patch,
  };
}

// Read persisted desktop HUD preferences safely from localStorage.
function loadLocalState() {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

// Persist state changes safely without throwing inside restricted WebViews.
function saveLocalState(state) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox errors inside ephemeral WebViews.
  }
}

let titleBridgeSeq = 0;

// Publish compact JSON via document.title so protocol-free hosts (such as macOS JXA) can read it.
function publishTitleBridge(payload) {
  titleBridgeSeq += 1;
  document.title = `TORABO:${JSON.stringify({ seq: titleBridgeSeq, ...payload })}`;
}

// Forward state updates to native WebView message channels when available.
function notifyNativeHost(state, nativeHost) {
  if (nativeHost) {
    publishTitleBridge({ type: 'state', activeLayer: state.activeLayer });
  }
  try {
    window.chrome?.webview?.postMessage(JSON.stringify({ type: 'state', state }));
  } catch {
    // Not inside Windows WebView2.
  }
  try {
    window.webkit?.messageHandlers?.torabo?.postMessage({ type: 'state', state });
  } catch {
    // Not inside macOS WKWebView with message handler.
  }
}

async function initStandaloneHud() {
  const { nativeHost, hidePill, useEvents, patch } = readQueryOverrides();
  if (!nativeHost) {
    document.body.classList.add('is-browser-preview');
  }

  // Fetch the exact shared Shadow DOM overlay stylesheet used by the Chrome extension.
  const cssText = await fetch('./extension/overlay.css').then((res) => res.text());
  const baseState = normalizeState({
    ...DEFAULT_STATE,
    ...loadLocalState(),
    ...patch,
    visible: true,
    locked: nativeHost ? (patch.locked ?? true) : Boolean(patch.locked),
  });

  // Hide the top pill completely when a native host requests pure keyboard-only HUD.
  const finalCss = hidePill
    ? `${cssText}\n.hud-stage.is-native-host .hud-pill { display: none !important; }\n`
    : cssText;

  let currentState = baseState;
  const hud = new ToraboOverlayHud({
    cssText: finalCss,
    initialState: currentState,
    nativeHost,
    onStatePatch: (delta) => {
      currentState = normalizeState({ ...currentState, ...delta, visible: true });
      saveLocalState(currentState);
      notifyNativeHost(currentState, nativeHost);
    },
  });
  hud.applyState(currentState);

  // Unified JS bridge invoked by macOS JXA, macOS Hammerspoon, and Windows WebView2.
  const bridge = {
    getState() {
      return { ...currentState };
    },
    setState(delta = {}) {
      currentState = normalizeState({ ...currentState, ...delta, visible: true });
      hud.applyState(currentState);
      saveLocalState(currentState);
      notifyNativeHost(currentState, nativeHost);
      return { ...currentState };
    },
    setLayer(layerIdx) {
      return this.setState({ activeLayer: Number(layerIdx) || 0 });
    },
    cycleLayer() {
      const next = (currentState.activeLayer + 1) % currentState.layerCount;
      return this.setState({ activeLayer: next });
    },
    cycleMode() {
      return this.setState({ displayMode: nextDisplayMode(currentState.displayMode) });
    },
    setDisplayMode(modeId) {
      if (!DISPLAY_MODES.some((m) => m.id === modeId)) return { ...currentState };
      return this.setState({ displayMode: modeId });
    },
    setKeyPressed(domCode, isDown = true) {
      hud.setExternalKey(domCode, Boolean(isDown));
    },
    clearPressed() {
      hud.clearExternalKeys();
    },
  };

  window.toraboBridge = bridge;
  notifyNativeHost(currentState, nativeHost);

  // Subscribe to local loopback SSE events when launched via desktop/local_server.py.
  if (useEvents && typeof EventSource !== 'undefined') {
    const stream = new EventSource('./api/events');
    stream.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'key') {
          bridge.setKeyPressed(msg.code, msg.down);
        } else if (msg.type === 'clearKeys') {
          bridge.clearPressed();
        } else if (msg.type === 'cycleLayer') {
          bridge.cycleLayer();
        } else if (msg.type === 'cycleMode') {
          bridge.cycleMode();
        } else if (msg.type === 'state' && msg.patch) {
          bridge.setState(msg.patch);
        } else if (msg.type === 'hostAction') {
          publishTitleBridge({ type: 'hostAction', action: msg.action });
          window.webkit?.messageHandlers?.torabo?.postMessage(msg);
          window.chrome?.webview?.postMessage(JSON.stringify(msg));
        }
      } catch {
        // Ignore malformed event payloads.
      }
    };
  }
}

void initStandaloneHud();
