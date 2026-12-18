# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Exercise the rendered iframe HTML in headless Chrome with no network or live secrets."""
import sys

from playwright.sync_api import sync_playwright

from test_portfolio import BASE, render


routes = [dict(work=name) for name in ("home", "brand", "web", "studies")]
routes += [dict(experience=name) for name in ("after-hours", "meridian", "qame", "safe-havens")]
if len(sys.argv) == 3:
    start, stride = map(int, sys.argv[1:])
    routes = routes[start::stride]
errors = []

with sync_playwright() as engine:
    browser = engine.chromium.launch(channel="chrome")
    # 3D scenes cap pixel density at 1.5x on phones and 2x on desktop (optics.js), and may step
    # it down to no less than 1x when frames run slow, as they can on a CI machine.
    for width, height, dpr, cap in [(360, 800, 3, 1.5), (1536, 864, 2.5, 2)]:
        context = browser.new_context(viewport={"width": width, "height": height},
                                      device_scale_factor=dpr, reduced_motion="reduce")
        for params in routes:
            _, html = render(params, {"SUPABASE_MEDIA_BASE": BASE})
            print("Checking", params, width, flush=True)
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append((params, width, str(error)[:240])))
            page.route("**/*", lambda route: route.abort())
            page.route("https://studio.test/", lambda route: route.fulfill(content_type="text/html", body=html))
            page.goto("https://studio.test/", wait_until="domcontentloaded")
            for y in (0, .45, 1):
                page.evaluate("y => window.scrollTo(0, document.documentElement.scrollHeight * y)", y)
                page.evaluate("() => new Promise(resolve => ATWOptics.request(() => ATWOptics.request(resolve)))")
                metrics = page.evaluate("""() => [ATWOptics.ratio(),
                    document.documentElement.scrollWidth - innerWidth,
                    document.querySelectorAll('canvas').length]""")
                assert 1 <= metrics[0] <= cap, (params, width, metrics)
                if y == 0:
                    assert metrics[0] == cap, (params, width, metrics)
                assert metrics[1] <= 1, (params, width, metrics)
            print("viewport=", width, params, "canvas count", metrics[2], flush=True)
            page.close()
        context.close()
    browser.close()

assert not errors, errors
