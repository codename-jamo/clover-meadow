"""Runs the game on this computer and opens it in your web browser.

Started by Play.bat. Close the window to stop it.

Why not plain `python -m http.server`? Three problems it avoids:
  * browsers keeping old copies of game files after they change (we say "don't cache"),
  * Windows sometimes telling the browser .js files are plain text (we say they're JavaScript),
  * the port already being in use (we try the next one).
"""
import http.server
import os
import sys
import threading
import webbrowser

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".html": "text/html",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # keep the window quiet


# Your saved progress belongs to the address, so we always try 8130 first.
httpd = None
for port in range(8130, 8150):
    try:
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
        break
    except OSError:
        continue
if httpd is None:
    print("Couldn't find a free port between 8130 and 8149.")
    sys.exit(1)

url = f"http://127.0.0.1:{port}/"
print(f"Clover Meadow is running at {url}")
if port != 8130:
    print("(Port 8130 was busy, so this is a different address: saved progress from 8130 won't show here.)")
print("Close this window to stop the game.")
threading.Timer(0.6, lambda: webbrowser.open(url)).start()
try:
    httpd.serve_forever()
except KeyboardInterrupt:
    pass
