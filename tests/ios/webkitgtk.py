"""Rendering test for a local WebKitGTK view. The HTTP server is loopback-only."""
import json
import sys
import threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, WebKit2, GLib

# Use the same component-level assertions as the iOS fixture.
probe = Path("tests/ios/Checks.swift").read_text().split('"""')[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
window = Gtk.Window()
window.set_default_size(390, 844)
view = WebKit2.WebView()
prefs = view.get_settings()
prefs.set_enable_webgl(True)
prefs.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS)
window.add(view)
window.show_all()
pages = iter(["/", "/about/", "/albums/", "/albums/african-analog/", "/albums/christmas-on-the-westside/", "/lowrider/"])
reports = []

def advance():
    path = next(pages, None)
    if path is None:
        Gtk.main_quit()
    else:
        view.load_uri("http://127.0.0.1:%s%s" % (server.server_port, path))
    return False

def received(widget, result, *unused):
    try:
        data = widget.call_async_javascript_function_finish(result)
        row = json.loads(data.to_string())
        print("RENDER", row, flush=True)
        reports.append(row)
    except Exception as exc:
        print("Rendering error", exc, flush=True)
    GLib.idle_add(advance)

def loaded(widget, event):
    if event == WebKit2.LoadEvent.FINISHED:
        widget.call_async_javascript_function(probe, -1, None, None, None, None, received, None)

view.connect("load-changed", loaded)
GLib.timeout_add_seconds(100, Gtk.main_quit)
print("WebKit version", WebKit2.get_major_version(), WebKit2.get_minor_version(), WebKit2.get_micro_version(), flush=True)
advance()
Gtk.main()
server.shutdown()
sys.exit(0 if len(reports)==6 and all(row.get("ok") for row in reports) else 1)
