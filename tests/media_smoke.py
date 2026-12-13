# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Decode the actual portfolio films without requiring network, payment or storage credentials."""
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

from test_portfolio import ROOT, BASE, render

assets = ROOT / "dist"
with sync_playwright() as engine, TemporaryDirectory() as tmp:
    browser = engine.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.route("https://**/*", lambda route: route.abort())
    fixture = Path(tmp) / "index.html"
    fixture.write_text('<video muted playsinline loop></video>', encoding="utf-8")
    page.goto(fixture.as_uri())
    videos = set()
    for params in ({"work": "home"}, {"work": "brand"}, {"experience": "after-hours"},
                   {"experience": "meridian"}, {"experience": "qame"}):
        _, html = render(params, {"SUPABASE_MEDIA_BASE": BASE})
        videos.update(re.findall(re.escape(BASE + "/") + r'([^"]+\.mp4)"', html))
    assert videos
    for filename in sorted(videos):
        print("Decoding", filename, flush=True)
        page.eval_on_selector("video", "(v, src) => {v.src = src; v.play()}", (assets / filename).as_uri())
        page.wait_for_function("document.querySelector('video').currentTime > 0.1", timeout=15000)
    # Exercise the production sequence through both boundaries in a portrait viewport.
    _, html = render({"experience": "qame"}, {"SUPABASE_MEDIA_BASE": BASE})
    fixture.write_text(html.replace(BASE, assets.as_uri()), encoding="utf-8")
    page.reload(wait_until="domcontentloaded")
    for selector in (".qame-film-video", ".qame-sequence-portrait", ".qame-film-video"):
        page.wait_for_function("""s => {
          const v = document.querySelector(s);
          return !v.hidden && !v.paused && v.currentTime > .1;
        }""", arg=selector, timeout=5000)
        print("Playing", selector, flush=True)
        page.eval_on_selector(selector, "v => {v.currentTime = v.duration - .25}")
    browser.close()
