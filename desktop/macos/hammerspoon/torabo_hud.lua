-- Hammerspoon power-user companion for the Torabo macOS translucent HUD.
--
-- Features:
--   * Auto-launches the zero-install Apple NSPanel overlay (100% native click-through)
--   * System-wide global hotkeys (Ctrl+Shift+K/L/M/P) across every macOS app
--   * Optional live global keypress highlight (auto-paused during macOS Secure Input)
--
-- Usage in ~/.hammerspoon/init.lua:
--   local torabo = dofile(os.getenv("HOME") .. "/torabo-zhuyin-trainer/desktop/macos/hammerspoon/torabo_hud.lua")
--   torabo.start()

local M = {}

-- Map macOS ANSI virtual keycodes to canonical DOM KeyboardEvent.code strings.
local MAC_KEYCODE_TO_DOM = {
  [0] = "KeyA", [1] = "KeyS", [2] = "KeyD", [3] = "KeyF", [4] = "KeyH",
  [5] = "KeyG", [6] = "KeyZ", [7] = "KeyX", [8] = "KeyC", [9] = "KeyV",
  [11] = "KeyB", [12] = "KeyQ", [13] = "KeyW", [14] = "KeyE", [15] = "KeyR",
  [16] = "KeyY", [17] = "KeyT", [18] = "Digit1", [19] = "Digit2", [20] = "Digit3",
  [21] = "Digit4", [22] = "Digit6", [23] = "Digit5", [24] = "Equal", [25] = "Digit9",
  [26] = "Digit7", [27] = "Minus", [28] = "Digit8", [29] = "Digit0",
  [30] = "BracketRight", [31] = "KeyO", [32] = "KeyU", [33] = "BracketLeft",
  [34] = "KeyI", [35] = "KeyP", [36] = "Enter", [37] = "KeyL", [38] = "KeyJ",
  [39] = "Quote", [40] = "KeyK", [41] = "Semicolon", [42] = "Backslash",
  [43] = "Comma", [44] = "Slash", [45] = "KeyN", [46] = "KeyM", [47] = "Period",
  [48] = "Tab", [49] = "Space", [50] = "Backquote", [51] = "Backspace",
  [53] = "Escape", [55] = "MetaLeft", [56] = "ShiftLeft", [57] = "CapsLock",
  [58] = "AltLeft", [59] = "ControlLeft", [60] = "ShiftRight", [61] = "AltRight",
  [62] = "ControlRight",
  [96] = "F5", [97] = "F6", [98] = "F7", [99] = "F3", [100] = "F8",
  [101] = "F9", [103] = "F11", [109] = "F10", [111] = "F12", [115] = "Home",
  [116] = "PageUp", [117] = "Delete", [118] = "F4", [119] = "End",
  [120] = "F2", [121] = "PageDown", [122] = "F1",
  [123] = "ArrowLeft", [124] = "ArrowRight", [125] = "ArrowDown", [126] = "ArrowUp",
}

local state = {
  task = nil,
  hotkeys = {},
  tap = nil,
  portFile = os.getenv("HOME") .. "/.torabo_hud_port",
  cachedPort = nil,
}

-- Resolve repository root from this file's location on disk.
local function resolveRepoRoot()
  local info = debug.getinfo(1, "S")
  local src = info and info.source or ""
  if src:sub(1, 1) == "@" then
    src = src:sub(2)
  end
  return src:match("^(.*)/desktop/macos/hammerspoon/torabo_hud%.lua$")
end

-- Read the active localhost SSE port written by launch-mac.sh.
local function readControlPort()
  local f = io.open(state.portFile, "r")
  if not f then return nil end
  local raw = f:read("*a")
  f:close()
  local port = raw and raw:match("(%d+)")
  state.cachedPort = port
  return port
end

-- Post a lightweight local JSON event to the running HUD loopback server.
local function postEvent(payload)
  local port = state.cachedPort or readControlPort()
  if not port then return end
  local url = string.format("http://127.0.0.1:%s/api/event", port)
  local body = hs.json.encode(payload)
  hs.http.asyncPost(url, body, { ["Content-Type"] = "application/json" }, function(status)
    if status <= 0 then
      state.cachedPort = nil
    end
  end)
end

-- Start the zero-install macOS HUD process and bind global hotkeys + live key feedback.
function M.start(opts)
  opts = opts or {}
  M.stop()

  local repoRoot = opts.repoRoot or resolveRepoRoot()
  local launchScript = repoRoot and (repoRoot .. "/desktop/macos/launch-mac.sh") or nil
  local autoLaunch = opts.autoLaunch ~= false

  if autoLaunch and launchScript and hs.fs.attributes(launchScript) then
    state.task = hs.task.new("/bin/bash", nil, { launchScript })
    state.task:start()
  end

  local mods = opts.mods or { "ctrl", "shift" }

  -- Bind system-wide shortcuts matching Chrome extension defaults.
  table.insert(state.hotkeys, hs.hotkey.bind(mods, "k", function()
    postEvent({ type = "hostAction", action = "toggleVisible" })
  end))
  table.insert(state.hotkeys, hs.hotkey.bind(mods, "l", function()
    postEvent({ type = "cycleLayer" })
  end))
  table.insert(state.hotkeys, hs.hotkey.bind(mods, "m", function()
    postEvent({ type = "cycleMode" })
  end))
  table.insert(state.hotkeys, hs.hotkey.bind(mods, "p", function()
    postEvent({ type = "hostAction", action = "toggleLock" })
  end))

  -- Forward live keydown/keyup events passively (skipping Secure Input password prompts).
  if opts.liveKeys ~= false then
    state.tap = hs.eventtap.new(
      { hs.eventtap.event.types.keyDown, hs.eventtap.event.types.keyUp },
      function(event)
        if hs.eventtap.isSecureInputEnabled() then
          return false
        end
        local domCode = MAC_KEYCODE_TO_DOM[event:getKeyCode()]
        if domCode then
          local isDown = event:getType() == hs.eventtap.event.types.keyDown
          postEvent({ type = "key", code = domCode, down = isDown })
        end
        return false
      end
    )
    state.tap:start()
  end

  return M
end

-- Cleanly stop hotkeys, eventtap, and the spawned HUD process on reload or exit.
function M.stop()
  if state.tap then
    state.tap:stop()
    state.tap = nil
  end
  for _, hk in ipairs(state.hotkeys) do
    hk:delete()
  end
  state.hotkeys = {}
  if state.task and state.task:isRunning() then
    state.task:terminate()
  end
  state.task = nil
  state.cachedPort = nil
end

return M
