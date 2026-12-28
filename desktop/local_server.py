#!/usr/bin/env python3
"""Localhost-only static file + SSE bridge server for the desktop HUD."""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import queue
import sys
import threading
import urllib.parse
from typing import Any

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent


class EventHub:
    """Thread-safe fan-out queue for local SSE subscribers."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._clients: list[queue.Queue[str]] = []

    def subscribe(self) -> queue.Queue[str]:
        """Register a new SSE subscriber queue."""
        client_q: queue.Queue[str] = queue.Queue(maxsize=128)
        with self._lock:
            self._clients.append(client_q)
        return client_q

    def unsubscribe(self, client_q: queue.Queue[str]) -> None:
        """Remove a disconnected SSE subscriber queue."""
        with self._lock:
            if client_q in self._clients:
                self._clients.remove(client_q)

    def publish(self, payload: dict[str, Any]) -> None:
        """Broadcast a JSON message to every connected local HUD page."""
        encoded = f"data: {json.dumps(payload, separators=(',', ':'))}\n\n"
        with self._lock:
            targets = list(self._clients)
        for client_q in targets:
            try:
                client_q.put_nowait(encoded)
            except queue.Full:
                pass


class HudHttpHandler(http.server.SimpleHTTPRequestHandler):
    """Serve repo static assets plus /api/events SSE and /api/event POST."""

    def __init__(
        self,
        *args: Any,
        hub: EventHub,
        directory: str,
        **kwargs: Any,
    ) -> None:
        self._hub = hub
        super().__init__(*args, directory=directory, **kwargs)

    def do_GET(self) -> None:
        """Handle SSE stream, health, GET /api/push, or static files."""
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/events":
            self._stream_events()
            return
        if parsed.path == "/api/health":
            self._send_bytes(200, "application/json", b'{"ok":true}')
            return
        if parsed.path == "/api/push":
            self._handle_get_push(parsed.query)
            return
        super().do_GET()

    def _send_bytes(
        self, status: int, content_type: str, body: bytes
    ) -> None:
        """Send a compact HTTP response with explicit Content-Length."""
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_get_push(self, query: str) -> None:
        """Publish a URL-encoded JSON event over localhost GET /api/push."""
        params = urllib.parse.parse_qs(query)
        raw_list = params.get("payload")
        if not raw_list or len(raw_list[0]) > 16384:
            self.send_error(400, "Missing or oversized payload")
            return
        try:
            payload = json.loads(raw_list[0])
        except json.JSONDecodeError:
            self.send_error(400, "Invalid JSON")
            return
        if not isinstance(payload, dict):
            self.send_error(400, "JSON object required")
            return
        self._hub.publish(payload)
        self._send_bytes(200, "application/json", b'{"ok":true}')

    def handle_post(self) -> None:
        """Accept local JSON commands (hotkeys / key events) on /api/event."""
        if self.path.split("?", 1)[0] != "/api/event":
            self.send_error(404, "Not Found")
            return

        # Read and validate JSON payload bounded to 16 KiB.
        length = min(int(self.headers.get("Content-Length", "0")), 16384)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_error(400, "Invalid JSON")
            return
        if not isinstance(payload, dict):
            self.send_error(400, "JSON object required")
            return

        self._hub.publish(payload)
        self.send_response(204)
        self.end_headers()

    def _stream_events(self) -> None:
        """Keep an open text/event-stream connection for the local WebView."""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

        client_q = self._hub.subscribe()
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            while True:
                try:
                    msg = client_q.get(timeout=25.0)
                    self.wfile.write(msg.encode("utf-8"))
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            self._hub.unsubscribe(client_q)

    def log_message(self, *args: Any) -> None:
        """Silence per-request stderr spam during background desktop usage."""
        _ = args


setattr(HudHttpHandler, "do_POST", HudHttpHandler.handle_post)


def main() -> int:
    """Bind loopback HTTP+SSE server and write chosen port if requested."""
    parser = argparse.ArgumentParser(
        description="Serve Torabo HUD static files and local SSE event bridge."
    )
    parser.add_argument(
        "--port", type=int, default=0, help="Port on 127.0.0.1 (0 = auto)."
    )
    parser.add_argument(
        "--port-file",
        type=pathlib.Path,
        default=None,
        help="Optional file path to record the bound port number.",
    )
    parser.add_argument(
        "--root",
        type=pathlib.Path,
        default=REPO_ROOT,
        help="Repository root directory to serve.",
    )
    args = parser.parse_args()

    hub = EventHub()
    handler = functools.partial(
        HudHttpHandler, hub=hub, directory=str(args.root.resolve())
    )
    server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    server.daemon_threads = True
    bound_port = server.server_address[1]

    # Record bound port atomically for parent launcher scripts.
    if args.port_file is not None:
        args.port_file.write_text(f"{bound_port}\n", encoding="utf-8")
    print(
        f"http://127.0.0.1:{bound_port}/hud.html?native=1&events=1",
        flush=True,
    )

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
