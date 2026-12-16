# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Decode the actual portfolio films without requiring network, payment or storage credentials."""
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import quote

from playwright.sync_api import sync_playwright

from test_portfolio import ROOT, BASE, render

assets = ROOT / "dist"


class LocalMedia(BaseHTTPRequestHandler):
    """Support the same byte-range seeks as Streamlit's local media endpoint."""
    def do_GET(self):
        if self.path not in files:
            self.send_error(404)
            return
        path = files[self.path]
        size = path.stat().st_size
        requested = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        start, end = (int(requested[1]), int(requested[2] or size-1)) if requested else (0, size-1)
        self.send_response(206 if requested else 200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if requested:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        with path.open("rb") as source:
            source.seek(start)
            try:
                self.wfile.write(source.read(end - start + 1))
            except (BrokenPipeError, ConnectionResetError):
                pass  # The next film can replace a partially buffered clip.


def media_url(filename):
    return f"{origin}/{quote(filename)}"


files = {"/" + quote(p.relative_to(assets).as_posix()): p for p in assets.rglob("*.mp4")}
with sync_playwright() as engine, ThreadingHTTPServer(("127.0.0.1", 0), LocalMedia) as server:
    origin = f"http://127.0.0.1:{server.server_port}"
    Thread(target=server.serve_forever, daemon=True).start()
    executable = os.environ.get("CHROMIUM_PATH")
    browser = engine.chromium.launch(executable_path=executable) if executable else engine.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.route("https://**/*", lambda route: route.abort())
    fixture = '<video muted playsinline loop></video>'
    page.route(origin + "/", lambda route: route.fulfill(content_type="text/html", body=fixture))
    page.goto(origin + "/")
    videos = set()
    for params in ({"work": "home"}, {"work": "brand"}, {"experience": "after-hours"},
                   {"experience": "meridian"}, {"experience": "qame"}):
        _, html = render(params, {"SUPABASE_MEDIA_BASE": BASE})
        videos.update(re.findall(re.escape(BASE + "/") + r'([^"]+\.mp4)"', html))
    assert videos
    local_files = {path.name: path.relative_to(assets).as_posix() for path in assets.rglob("*.mp4")}
    assert videos <= local_files.keys()
    videos = set(local_files.values())
    for filename in sorted(videos):
        print("Decoding", filename, flush=True)
        page.eval_on_selector("video", "(v, src) => {v.src = src; v.play()}", media_url(filename))
        page.wait_for_function("document.querySelector('video').currentTime > 0.1", timeout=15000)
    # Simulate storage disappearing between successful server HEAD and browser GET.
    failures = []
    def missing(route):
        failures.append(route.request.url)
        route.fulfill(status=404, body="Missing")
    page.route(BASE + "/**", missing)
    script = (ROOT / "release" / "optics.js").read_text(encoding="utf-8")
    local = media_url("office-intro.mp4")
    fixture = f"""<script>{script}</script>
      <video muted playsinline loop data-source="{BASE}/office-intro.mp4"
             data-local-video="{local}"></video>"""
    page.reload()
    page.eval_on_selector("video", "v => { v.src = v.dataset.source; }")
    page.wait_for_function("document.querySelector('video').currentTime > .1", timeout=15000)
    assert page.eval_on_selector("video", "v => v.src === v.dataset.source && !v.dataset.localVideo")
    assert failures == [BASE + "/office-intro.mp4"], failures
    print("Lazy video recovered from 404", flush=True)

    # An interrupted download can hang without an error event. Exercise the
    # shipping watchdog and verify that inactive media stays paused.
    pending = []
    page.route(BASE + "/silent.mp4", lambda route: pending.append(route))
    fixture = f"""<script>{script}</script>
      <video muted playsinline loop data-source="{BASE}/silent.mp4" data-local-video="{local}"></video>
      <video muted playsinline preload="none" data-local-video="{local}"></video>"""
    page.reload(wait_until="domcontentloaded")
    page.eval_on_selector("video", "v => { v.src = v.dataset.source; v.play().catch(()=>{}); }")
    page.wait_for_function("document.querySelector('video').currentTime > .25", timeout=12000)
    assert len(pending) == 1
    pending.pop().abort()  # settle the intercepted request before closing Chromium
    assert page.eval_on_selector("video", "v => v.currentSrc === v.dataset.source && !v.dataset.localVideo")
    assert page.eval_on_selector("video:last-of-type", "v => v.paused && !!v.dataset.localVideo")
    print("Silent stall recovered without starting idle film", flush=True)

    # Exercise both sequence boundaries with failing CDN URLs in a portrait viewport.
    _, html = render({"experience": "qame"}, {"SUPABASE_MEDIA_BASE": BASE})
    for clip in ("qame-film.mp4", "qame-portrait.mp4"):
        html = html.replace(f'{BASE}/{clip}" data-local-video="media/local.mp4"',
                            f'{BASE}/{clip}" data-local-video="{media_url(clip)}"')
    fixture = html
    page.reload(wait_until="domcontentloaded")
    for selector in (".qame-film-video", ".qame-sequence-portrait", ".qame-film-video"):
        page.wait_for_function("""s => {
          const v = document.querySelector(s);
          return !v.hidden && !v.paused && v.currentTime > .1;
        }""", arg=selector, timeout=15000)
        assert page.eval_on_selector(selector, "v => v.currentSrc.startsWith(location.origin)")
        print("Playing", selector, flush=True)
        page.eval_on_selector(selector, "v => {v.currentTime = v.duration - .25}")
    browser.close()
    server.shutdown()
