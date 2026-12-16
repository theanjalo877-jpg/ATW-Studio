"""Exercise four independent, concurrent visitors against a LOCAL Streamlit server.

Run with SUPABASE_MEDIA_BASE=https://media.example.test/studio-media.
Only loopback requests are allowed. Simulated CDN failures must recover locally.
"""
import asyncio
import os
from playwright.async_api import async_playwright

ORIGIN = "http://127.0.0.1:8628/"
CDN = "https://media.example.test/"


async def visit(browser, width, view, slow):
    context = await browser.new_context(viewport={"width": width, "height": 800},
                                        has_touch=width < 768, is_mobile=width < 768)
    page = await context.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    async def route(handler):
        url = handler.request.url
        if url.startswith(ORIGIN):
            return await handler.continue_()
        if url.startswith(CDN):
            requests.append(url)
            if slow:
                await asyncio.sleep(8)
            if not page.is_closed():
                return await handler.fulfill(status=503, body="Unavailable")
        else:
            await handler.abort()

    await context.route("**/*", route)
    try:
        await page.goto(ORIGIN + "?work=" + view, wait_until="domcontentloaded", timeout=60000)
        iframe = page.frame_locator(".st-key-portfolio_viewport iframe").first
        await iframe.locator("video").first.wait_for(state="attached", timeout=60000)
        root = iframe.locator("body")
        if view == "brand":
            await root.evaluate("() => document.fonts.ready.then(()=>true)")
            await root.evaluate("""async () => {
              for(let i=0;i<24;i++) {
                const id=i%2?'fab-designer-studio':'qame';
                document.querySelector('.brand-heading a[href="#'+id+'"]').click();
                await new Promise(r=>setTimeout(r,45));
              }
            }""")
            selector = ".portal-reel"
        else:
            await root.evaluate("""async () => {
              for(let i=0;i<24;i++) {
                scrollTo({top:i%2?0:document.body.scrollHeight,behavior:'instant'});
                await new Promise(r=>setTimeout(r,45));
              }
            }""")
            selector = ".stage-video"
        film = iframe.locator(selector)
        for _ in range(45):
            if await film.evaluate("v=>!v.paused && v.currentTime>.1 && v.readyState>=2"):
                break
            await page.wait_for_timeout(400)
        sample = """v=>[v.currentTime,v.getVideoPlaybackQuality().totalVideoFrames,
                       v.getVideoPlaybackQuality().droppedVideoFrames,
                       v.currentSrc.startsWith(location.ancestorOrigins[0]+'/media/'),
                       v.paused, v.error?.code]"""
        start = await film.evaluate(sample)
        await page.wait_for_timeout(2200)
        end = await film.evaluate(sample)
        playing = await root.evaluate("""()=>[...document.querySelectorAll('video')]
            .filter(v=>!v.paused).map(v=>v.className)""")
        print(width, view, "slow" if slow else "503", start, end, playing, errors, flush=True)
        assert requests and not errors and end[3] and not end[4] and not end[5]
        assert start[0] != end[0] and end[1]-start[1] > end[2]-start[2]
        assert len(playing) == 1
    finally:
        await context.close()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                          args=["--disable-webgl"] if os.getenv("NO_WEBGL") else [])
        try:
            results = await asyncio.gather(*(visit(browser, width, view, (width < 768) == (view == "brand"))
                for width in [390, 1366] for view in ["home", "brand"]), return_exceptions=True)
            for result in results:
                if isinstance(result, BaseException):
                    raise result
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
