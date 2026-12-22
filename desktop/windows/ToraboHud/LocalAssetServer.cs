using System.Net;
using System.Net.Sockets;

namespace ToraboHud;

/// <summary>
/// Embedded localhost-only HTTP file server for serving hud.html and ES modules
/// when running from a cloned repository checkout.
/// </summary>
internal sealed class LocalAssetServer : IDisposable
{
    private readonly HttpListener _listener;
    private readonly string _rootDir;
    private readonly CancellationTokenSource _cts = new();
    private readonly Task _loopTask;

    public string HudUrl { get; }

    private LocalAssetServer(string rootDir, int port)
    {
        _rootDir = Path.GetFullPath(rootDir);
        _listener = new HttpListener();
        _listener.Prefixes.Add($"http://127.0.0.1:{port}/");
        _listener.Start();
        HudUrl = $"http://127.0.0.1:{port}/hud.html?native=1";
        _loopTask = Task.Run(() => ServeLoopAsync(_cts.Token));
    }

    // Search upward from executable and current working directory for a local hud.html.
    public static LocalAssetServer? TryStart(string? explicitRoot = null)
    {
        string? root = FindRepoRoot(explicitRoot);
        if (root is null) return null;

        int port = PickFreeLoopbackPort();
        return new LocalAssetServer(root, port);
    }

    private static string? FindRepoRoot(string? explicitRoot)
    {
        var seeds = new List<string>();
        if (!string.IsNullOrWhiteSpace(explicitRoot)) seeds.Add(explicitRoot);
        seeds.Add(AppContext.BaseDirectory);
        seeds.Add(Environment.CurrentDirectory);

        foreach (string seed in seeds)
        {
            DirectoryInfo? dir = new DirectoryInfo(seed);
            for (int depth = 0; depth < 6 && dir is not null; depth += 1)
            {
                if (File.Exists(Path.Combine(dir.FullName, "hud.html")))
                {
                    return dir.FullName;
                }
                dir = dir.Parent;
            }
        }
        return null;
    }

    private static int PickFreeLoopbackPort()
    {
        using var tcp = new TcpListener(IPAddress.Loopback, 0);
        tcp.Start();
        return ((IPEndPoint)tcp.LocalEndpoint).Port;
    }

    private async Task ServeLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            HttpListenerContext ctx;
            try
            {
                ctx = await _listener.GetContextAsync();
            }
            catch
            {
                break;
            }
            _ = Task.Run(() => HandleRequest(ctx), ct);
        }
    }

    private void HandleRequest(HttpListenerContext ctx)
    {
        try
        {
            string rawPath = ctx.Request.Url?.AbsolutePath ?? "/hud.html";
            string relPath = Uri.UnescapeDataString(rawPath).TrimStart('/');
            if (string.IsNullOrEmpty(relPath)) relPath = "hud.html";

            string fullPath = Path.GetFullPath(Path.Combine(_rootDir, relPath));
            if (!fullPath.StartsWith(_rootDir, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
            {
                ctx.Response.StatusCode = 404;
                ctx.Response.Close();
                return;
            }

            ctx.Response.ContentType = ResolveContentType(fullPath);
            byte[] data = File.ReadAllBytes(fullPath);
            ctx.Response.ContentLength64 = data.Length;
            ctx.Response.OutputStream.Write(data, 0, data.Length);
            ctx.Response.Close();
        }
        catch
        {
            try { ctx.Response.Abort(); } catch { /* ignore */ }
        }
    }

    private static string ResolveContentType(string filePath) =>
        Path.GetExtension(filePath).ToLowerInvariant() switch
        {
            ".html" => "text/html; charset=utf-8",
            ".js" => "application/javascript; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".json" => "application/json; charset=utf-8",
            ".svg" => "image/svg+xml",
            ".png" => "image/png",
            _ => "application/octet-stream",
        };

    public void Dispose()
    {
        _cts.Cancel();
        try { _listener.Stop(); } catch { /* ignore */ }
        try { _listener.Close(); } catch { /* ignore */ }
        _cts.Dispose();
    }
}
