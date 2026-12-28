using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ToraboHud;

/// <summary>
/// Frameless, always-on-top, click-through Windows 10/11 keyboard cheatsheet HUD.
/// Hosts hud.html inside WebView2 with global hotkeys, System Tray menu, and live key glow.
/// </summary>
internal sealed class HudForm : Form
{
    private const string FallbackHudUrl =
        "https://allen880117.github.io/torabo-zhuyin-trainer/hud.html?native=1";

    private const int HotkeyToggleVisible = 1;
    private const int HotkeyCycleLayer = 2;
    private const int HotkeyCycleMode = 3;
    private const int HotkeyToggleLock = 4;

    private readonly LocalAssetServer? _localServer;
    private readonly string _hudUrl;
    private readonly WebView2 _webView = new();
    private readonly Panel _dragBar = new();
    private readonly NotifyIcon _trayIcon = new();
    private readonly NativeInterop.LowLevelKeyboardProc _hookCallback;

    private IntPtr _keyboardHook = IntPtr.Zero;
    private bool _clickThrough = true;
    private bool _liveKeysEnabled = true;
    private bool _hudVisible = true;
    private string _dock = "bottom-center";
    private int _activeLayer;
    private double _opacityPref = 0.78;
    private bool _webReady;

    public HudForm(string? explicitRoot)
    {
        _localServer = LocalAssetServer.TryStart(explicitRoot);
        _hudUrl = _localServer?.HudUrl ?? FallbackHudUrl;
        _hookCallback = OnLowLevelKey;

        FormBorderStyle = FormBorderStyle.None;
        TopMost = true;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(15, 21, 28);
        Opacity = _opacityPref;
        Size = new Size(400, 155);

        ConfigureWebView();
        ConfigureDragBar();
        ConfigureTrayIcon();

        Load += async (_, _) => await InitializeAsync();
        Resize += (_, _) => ApplyRoundedClip();
        FormClosed += (_, _) => CleanupResources();
    }

    // Never steal focus when shown or unhidden over active apps and games.
    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= NativeInterop.WsExToolWindow
                | NativeInterop.WsExLayered
                | NativeInterop.WsExNoActivate
                | NativeInterop.WsExTransparent;
            return cp;
        }
    }

    private void ConfigureDragBar()
    {
        _dragBar.Height = 24;
        _dragBar.Dock = DockStyle.Top;
        _dragBar.BackColor = Color.FromArgb(12, 116, 137);
        _dragBar.Visible = false;
        _dragBar.Cursor = Cursors.SizeAll;

        var label = new Label
        {
            Text = "🔓 拖曳移動 · Alt+Shift+P 鎖定",
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 8.5f, FontStyle.Bold),
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleCenter,
        };
        label.MouseDown += StartNativeDrag;
        _dragBar.MouseDown += StartNativeDrag;
        _dragBar.Controls.Add(label);
        Controls.Add(_dragBar);
    }

    private void StartNativeDrag(object? sender, MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        NativeInterop.ReleaseCapture();
        NativeInterop.SendMessage(Handle, NativeInterop.WmNcLButtonDown, NativeInterop.HtCaption, 0);
    }

    private void ConfigureWebView()
    {
        _webView.Dock = DockStyle.Fill;
        _webView.DefaultBackgroundColor = Color.Transparent;
        Controls.Add(_webView);
    }

    private async Task InitializeAsync()
    {
        NativeInterop.TryEnableRoundedCorners(Handle);
        ApplyRoundedClip();
        PositionWindow(_dock);
        RegisterGlobalHotkeys();
        SyncKeyboardHook();

        // Store WebView2 profile in LocalAppData so running from Downloads/read-only paths works.
        string userData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "ToraboHUD",
            "WebView2"
        );
        var env = await CoreWebView2Environment.CreateAsync(null, userData);
        await _webView.EnsureCoreWebView2Async(env);
        _webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        _webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
        _webView.CoreWebView2.WebMessageReceived += OnWebMessage;
        _webView.NavigationCompleted += (_, _) =>
        {
            _webReady = true;
            _ = PushStateAsync(new { opacity = 0.94, theme = "dark", locked = true });
        };
        _webView.Source = new Uri(_hudUrl);
    }

    private void OnWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.TryGetWebMessageAsString());
            if (doc.RootElement.TryGetProperty("state", out var st) &&
                st.TryGetProperty("activeLayer", out var layerProp))
            {
                _activeLayer = layerProp.GetInt32();
                _trayIcon.Text = $"Torabo HUD (L{_activeLayer})";
            }
        }
        catch
        {
            // Ignore unexpected web messages.
        }
    }

    private void ApplyRoundedClip()
    {
        IntPtr rgn = NativeInterop.CreateRoundRectRgn(0, 0, Width + 1, Height + 1, 20, 20);
        try
        {
            Region = Region.FromHrgn(rgn);
        }
        finally
        {
            NativeInterop.DeleteObject(rgn);
        }
    }

    private void PositionWindow(string dockMode)
    {
        _dock = dockMode;
        Rectangle area = Screen.FromPoint(Cursor.Position).WorkingArea;
        const int pad = 18;
        int x = area.Left + (area.Width - Width) / 2;
        int y = area.Bottom - Height - pad;

        if (dockMode == "bottom-left")
        {
            x = area.Left + pad;
            y = area.Bottom - Height - pad;
        }
        else if (dockMode == "bottom-right")
        {
            x = area.Right - Width - pad;
            y = area.Bottom - Height - pad;
        }
        else if (dockMode == "top-center")
        {
            x = area.Left + (area.Width - Width) / 2;
            y = area.Top + pad;
        }
        Location = new Point(x, y);
    }

    private void SetClickThrough(bool locked)
    {
        _clickThrough = locked;
        int style = NativeInterop.GetWindowLong(Handle, NativeInterop.GwlExStyle);
        if (locked)
        {
            style |= NativeInterop.WsExTransparent | NativeInterop.WsExNoActivate;
        }
        else
        {
            style &= ~(NativeInterop.WsExTransparent | NativeInterop.WsExNoActivate);
        }
        NativeInterop.SetWindowLong(Handle, NativeInterop.GwlExStyle, style);
        _dragBar.Visible = !locked;
        _ = PushStateAsync(new { locked });
    }

    private void ToggleHudVisible()
    {
        _hudVisible = !_hudVisible;
        Visible = _hudVisible;
        if (_hudVisible)
        {
            TopMost = true;
        }
    }

    private async Task PushStateAsync(object patch)
    {
        if (!_webReady || _webView.CoreWebView2 is null) return;
        string json = JsonSerializer.Serialize(patch);
        await _webView.CoreWebView2.ExecuteScriptAsync(
            $"window.toraboBridge && window.toraboBridge.setState({json});"
        );
    }

    private async Task RunBridgeCallAsync(string callExpr)
    {
        if (!_webReady || _webView.CoreWebView2 is null) return;
        await _webView.CoreWebView2.ExecuteScriptAsync(
            $"window.toraboBridge && window.toraboBridge.{callExpr};"
        );
    }

    private void RegisterGlobalHotkeys()
    {
        uint mods = NativeInterop.ModAlt | NativeInterop.ModShift | NativeInterop.ModNoRepeat;
        NativeInterop.RegisterHotKey(Handle, HotkeyToggleVisible, mods, (uint)Keys.K);
        NativeInterop.RegisterHotKey(Handle, HotkeyCycleLayer, mods, (uint)Keys.L);
        NativeInterop.RegisterHotKey(Handle, HotkeyCycleMode, mods, (uint)Keys.M);
        NativeInterop.RegisterHotKey(Handle, HotkeyToggleLock, mods, (uint)Keys.P);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == NativeInterop.WmHotkey)
        {
            int id = m.WParam.ToInt32();
            if (id == HotkeyToggleVisible) ToggleHudVisible();
            else if (id == HotkeyCycleLayer)
            {
                if (!_hudVisible) ToggleHudVisible();
                _ = RunBridgeCallAsync("cycleLayer()");
            }
            else if (id == HotkeyCycleMode)
            {
                if (!_hudVisible) ToggleHudVisible();
                _ = RunBridgeCallAsync("cycleMode()");
            }
            else if (id == HotkeyToggleLock)
            {
                if (!_hudVisible) ToggleHudVisible();
                SetClickThrough(!_clickThrough);
            }
        }
        base.WndProc(ref m);
    }

    private void SyncKeyboardHook()
    {
        if (_liveKeysEnabled && _keyboardHook == IntPtr.Zero)
        {
            _keyboardHook = NativeInterop.InstallKeyboardHook(_hookCallback);
        }
        else if (!_liveKeysEnabled && _keyboardHook != IntPtr.Zero)
        {
            NativeInterop.UnhookWindowsHookEx(_keyboardHook);
            _keyboardHook = IntPtr.Zero;
            _ = RunBridgeCallAsync("clearPressed()");
        }
    }

    private IntPtr OnLowLevelKey(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && _hudVisible && _webReady)
        {
            int msg = wParam.ToInt32();
            bool isDown = msg == NativeInterop.WmKeyDown || msg == NativeInterop.WmSysKeyDown;
            bool isUp = msg == NativeInterop.WmKeyUp || msg == NativeInterop.WmSysKeyUp;
            if (isDown || isUp)
            {
                var info = Marshal.PtrToStructure<NativeInterop.KbdLlHookStruct>(lParam);
                string? domCode = NativeInterop.VkCodeToDomCode(info.VkCode);
                if (domCode is not null)
                {
                    string escaped = JsonSerializer.Serialize(domCode);
                    string downFlag = isDown ? "true" : "false";
                    BeginInvoke(() =>
                    {
                        _ = RunBridgeCallAsync($"setKeyPressed({escaped}, {downFlag})");
                    });
                }
            }
        }
        return NativeInterop.CallNextHookEx(_keyboardHook, nCode, wParam, lParam);
    }

    private void ConfigureTrayIcon()
    {
        _trayIcon.Icon = CreateTrayIcon();
        _trayIcon.Text = "Torabo HUD (L0)";
        _trayIcon.Visible = true;
        _trayIcon.DoubleClick += (_, _) => ToggleHudVisible();

        var menu = new ContextMenuStrip();
        menu.Items.Add("顯示 / 隱藏浮窗 (Alt+Shift+K)", null, (_, _) => ToggleHudVisible());
        menu.Items.Add("鎖定 / 解鎖拖曳移動 (Alt+Shift+P)", null, (_, _) => SetClickThrough(!_clickThrough));

        var liveToggle = new ToolStripMenuItem("即時按鍵亮起") { Checked = true, CheckOnClick = true };
        liveToggle.CheckedChanged += (_, _) =>
        {
            _liveKeysEnabled = liveToggle.Checked;
            SyncKeyboardHook();
        };
        menu.Items.Add(liveToggle);
        menu.Items.Add(new ToolStripSeparator());

        menu.Items.Add(BuildSubmenu("切換層數 (Layer)", new (string, Action)[]
        {
            ("L0 基本（主鍵＋L1 副標）", () => _ = PushStateAsync(new { activeLayer = 0 })),
            ("L1 數字 / 符號", () => _ = PushStateAsync(new { activeLayer = 1 })),
            ("L2 方向鍵 / 媒體", () => _ = PushStateAsync(new { activeLayer = 2 })),
            ("L3 滑鼠滾輪", () => _ = PushStateAsync(new { activeLayer = 3 })),
            ("L4 F1–F12 / 藍牙", () => _ = PushStateAsync(new { activeLayer = 4 })),
        }));

        menu.Items.Add(BuildSubmenu("標示模式", new (string, Action)[]
        {
            ("注音 + L1 副標", () => _ = PushStateAsync(new { displayMode = "zhuyin-l1" })),
            ("英文 + L1 副標", () => _ = PushStateAsync(new { displayMode = "english-l1" })),
            ("純注音", () => _ = PushStateAsync(new { displayMode = "zhuyin-only" })),
            ("純英文", () => _ = PushStateAsync(new { displayMode = "english-only" })),
        }));

        menu.Items.Add(BuildSubmenu("L1 數字偏好列", new (string, Action)[]
        {
            ("中排 A–;", () => _ = PushStateAsync(new { layerRowPref = "home" })),
            ("上排 Q–P", () => _ = PushStateAsync(new { layerRowPref = "top" })),
            ("雙排同顯", () => _ = PushStateAsync(new { layerRowPref = "both" })),
        }));

        menu.Items.Add(BuildSubmenu("透明度", new (string, Action)[]
        {
            ("35%（極淡）", () => Opacity = 0.35),
            ("55%（柔和）", () => Opacity = 0.55),
            ("75%（預設）", () => Opacity = 0.75),
            ("90%（清晰）", () => Opacity = 0.90),
        }));

        menu.Items.Add(BuildSubmenu("視窗大小", new (string, Action)[]
        {
            ("極小 (340px)", () => ResizeAndReposition(340, 132)),
            ("精巧 · 預設 (400px)", () => ResizeAndReposition(400, 155)),
            ("小 (500px)", () => ResizeAndReposition(500, 192)),
            ("中 (640px)", () => ResizeAndReposition(640, 245)),
        }));

        menu.Items.Add(BuildSubmenu("停靠位置", new (string, Action)[]
        {
            ("中下", () => PositionWindow("bottom-center")),
            ("右下", () => PositionWindow("bottom-right")),
            ("左下", () => PositionWindow("bottom-left")),
            ("中上", () => PositionWindow("top-center")),
        }));

        menu.Items.Add(BuildSubmenu("毛玻璃主題", new (string, Action)[]
        {
            ("深色毛玻璃", () => _ = PushStateAsync(new { theme = "dark" })),
            ("淺色毛玻璃", () => _ = PushStateAsync(new { theme = "light" })),
            ("跟隨系統", () => _ = PushStateAsync(new { theme = "auto" })),
        }));

        menu.Items.Add(BuildSubmenu("鍵盤配置", new (string, Action)[]
        {
            ("torabo-tsuki LP (M · 52)", () => _ = PushStateAsync(new { presetId = "torabo-m", activeLayer = 0 })),
            ("torabo-tsuki LP (L · 66)", () => _ = PushStateAsync(new { presetId = "torabo-l", activeLayer = 0 })),
            ("MacBook / Mac ANSI", () => _ = PushStateAsync(new { presetId = "mac-ansi", activeLayer = 0 })),
            ("HHKB (60 鍵)", () => _ = PushStateAsync(new { presetId = "hhkb", activeLayer = 0 })),
            ("標準 ANSI 60%", () => _ = PushStateAsync(new { presetId = "ansi-60", activeLayer = 0 })),
            ("Corne (42 鍵分體)", () => _ = PushStateAsync(new { presetId = "corne-42", activeLayer = 0 })),
            ("Sofle / Lily58 (58 鍵)", () => _ = PushStateAsync(new { presetId = "sofle-58", activeLayer = 0 })),
        }));

        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("結束 Torabo HUD", null, (_, _) => Close());
        _trayIcon.ContextMenuStrip = menu;
    }

    private void ResizeAndReposition(int w, int h)
    {
        Size = new Size(w, h);
        PositionWindow(_dock);
    }

    private static ToolStripMenuItem BuildSubmenu(string title, IEnumerable<(string Label, Action Handler)> items)
    {
        var parent = new ToolStripMenuItem(title);
        foreach (var (label, handler) in items)
        {
            parent.DropDownItems.Add(label, null, (_, _) => handler());
        }
        return parent;
    }

    // Draw a crisp 32x32 split-keyboard icon programmatically for the System Tray.
    private static Icon CreateTrayIcon()
    {
        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.Clear(Color.FromArgb(12, 116, 137));
            using var plateBrush = new SolidBrush(Color.FromArgb(20, 40, 50));
            using var keyBrush = new SolidBrush(Color.White);
            using var accentBrush = new SolidBrush(Color.FromArgb(217, 93, 57));
            g.FillRectangle(plateBrush, 3, 7, 11, 18);
            g.FillRectangle(plateBrush, 18, 7, 11, 18);
            for (int r = 0; r < 3; r += 1)
            {
                for (int c = 0; c < 2; c += 1)
                {
                    g.FillRectangle(r == 2 && c == 1 ? accentBrush : keyBrush, 5 + c * 4, 9 + r * 5, 3, 3);
                    g.FillRectangle(r == 2 && c == 0 ? accentBrush : keyBrush, 20 + c * 4, 9 + r * 5, 3, 3);
                }
            }
        }
        return Icon.FromHandle(bmp.GetHicon());
    }

    private void CleanupResources()
    {
        if (_keyboardHook != IntPtr.Zero)
        {
            NativeInterop.UnhookWindowsHookEx(_keyboardHook);
            _keyboardHook = IntPtr.Zero;
        }
        for (int id = HotkeyToggleVisible; id <= HotkeyToggleLock; id += 1)
        {
            NativeInterop.UnregisterHotKey(Handle, id);
        }
        _trayIcon.Visible = false;
        _trayIcon.Dispose();
        _localServer?.Dispose();
    }
}
