# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Standalone Streamlit host for the ATW Studio portfolio."""
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from html import escape
import logging
import os
from pathlib import Path
import re

from threading import RLock
from time import monotonic
from urllib.parse import quote, urljoin, urlsplit

import requests
import streamlit as st
from streamlit.errors import StreamlitSecretNotFoundError

if st.query_params.get("ping") == "1":
    st.write("ok")
    st.stop()

from streamlit import runtime

ASSETS = Path(__file__).with_name("dist")
RELEASE = ASSETS.with_name("release")
FRAGRANCE_POSTER = "after-hours/frames/orbit/poster.webp"


def asset_text(path):
    relative = path.relative_to(ASSETS)
    if path.suffix == ".js":
        release_path = RELEASE / relative
        if release_path.exists():
            return release_path.read_text(encoding="utf-8")
        return path.read_text(encoding="utf-8")
    text = path.read_text(encoding="utf-8")
    if relative.as_posix() == "meridian/index.html":
        # Leave the licensed Three.js and GSAP distributions byte-for-byte intact.
        scripts = iter(("three", "watch-model", "gsap", "watch-motion"))

        def embed(match):
            name = next(scripts)
            if name in {"three", "gsap"}:
                return match[0]
            # These two bundles are built from inline scripts, not standalone dist files.
            bundle = RELEASE / relative.with_name(name + ".js")
            if not bundle.exists():
                return match[0]
            return "<script>" + bundle.read_text(encoding="utf-8") + "</script>"

        text = re.sub(r"<script>.*?</script>", embed, text, flags=re.S)
    if path.suffix == ".css":
        return strip_style_comments(text)
    if path.suffix == ".html":
        text = text.replace("<!-- © 2026 Anjalo Theophine Wilson · All Rights Reserved -->", "")
        text = re.sub(r"<style>(.*?)</style>",
                      lambda m: "<style>" + strip_style_comments(m[1]) + "</style>", text, flags=re.S)
    return text


def strip_style_comments(text):
    return re.sub(r'''("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|/\*.*?\*/''',
                  lambda m: m[1] or "", text, flags=re.S)


# Only the Streamlit copy advertises the standalone site.
OFFICIAL_SITE_BANNER = """
<style>
#official-site {
    display:flex; align-items:center; justify-content:center; gap:clamp(8px,1.5vw,18px);
    position:relative; z-index:20; isolation:isolate; overflow:hidden; min-height:46px;
    padding:6px 12px; box-sizing:border-box; text-decoration:none;
    color:#efe6d5; background:radial-gradient(ellipse at 50% 130%,#452e1c,transparent 68%),#110e0c;
    font:500 13px/1.4 'Plus Jakarta Sans',sans-serif;
}
#official-site::before {
    content:""; position:absolute; inset:auto 0 0; height:1px;
    background:linear-gradient(90deg,transparent,#c89d6c 35%,#fff1bd,#c89d6c 65%,transparent);
}
#official-site::after {
    content:""; position:absolute; inset:0; z-index:-1; transform:translateX(-100%);
    background:linear-gradient(110deg, transparent 40%,#fbd18626 50%,transparent 60%);
}
#official-site strong {
    display:flex; align-items:center; gap:9px; color:#ffda97;
    font:600 19px/1.25 'Cormorant Garamond',Georgia,serif;
}
#official-site strong::before {content:"✦"; font-size:13px; color:#dda961}
#official-site svg {width:15px; height:15px; flex:none}
#official-site:is(:hover,:focus-visible) strong {color:#fff2cf}
#official-site:focus-visible {outline:2px solid #ffda97; outline-offset:-3px}
@media(max-width:480px) {
    #official-site {flex-direction:column; gap:1px; font-size:12px}
    #official-site strong {font-size:18px}
}
@media(prefers-reduced-motion:no-preference) {
    #official-site::before {animation:aw-rule .8s ease-out both}
    #official-site::after {animation:aw-glint 1.6s .25s ease-out}
    #official-site span, #official-site strong {animation:aw-rise .65s .1s cubic-bezier(.22,1,.36,1) both}
    #official-site strong {animation-delay:.26s}
    #official-site strong::before {animation:aw-star .9s .4s ease-out both}
    #official-site svg {transition:transform .3s ease}
    #official-site:is(:hover,:focus-visible) svg {transform:translate(3px,-3px)}
}
@keyframes aw-rule {from{transform:scaleX(0)}}
@keyframes aw-rise {from{opacity:0;transform:translateY(12px)}}
@keyframes aw-star {from{transform:rotate(-135deg) scale(0)}}
@keyframes aw-glint {to{transform:translateX(100%)}}
</style>
<a id="official-site" href="https://__HOST__/" target="_blank" rel="noopener noreferrer">
  <span>__LABEL__</span>
  <strong>__DOMAIN__
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
      <path d="M2 14 14 2M3 2h11v11"/>
    </svg>
  </strong>
</a>
"""


def official_banner(product=None):
    domain = f"{product}.anjalowilson.com" if product else "anjalowilson.com"
    label = "PULSE Early Access" if product == "pulse" else "Visit my official website"
    return (OFFICIAL_SITE_BANNER.replace("__HOST__", domain if product else "www." + domain)
            .replace("__DOMAIN__", domain).replace("__LABEL__", label))


def finish_document(page):
    script = asset_text(ASSETS / "optics.js")
    style = asset_text(ASSETS / "optics.css")
    page = re.sub(r'<script src="(?:\.\./)?optics.js"></script>',
                  lambda _: f"<script>{script}</script>", page, count=1)
    page = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?optics.css">',
                  lambda _: f"<style>{style}</style>", page, count=1)
    heartbeat = asset_text(ASSETS / "heartbeat.js")
    return page.replace("</body>", f"<script>{heartbeat}</script></body>", 1)


MEDIA_BUCKET = "studio-media"
VIDEO_URL = re.compile(
    r"""(?P<attr>\b(?:src|data-source)\s*=\s*)(?P<q>["'])(?:\.\.?/)*(?P<name>[^"'<>:?#]+?\.mp4)(?P=q)""",
    re.IGNORECASE,
)


def setting(name):
    try:
        value = str(st.secrets.get(name) or "").strip()
    except (FileNotFoundError, StreamlitSecretNotFoundError):
        value = ""
    return value or os.getenv(name, "").strip()


def playback_base():
    base = setting("SUPABASE_MEDIA_BASE").rstrip("/")
    # A bare Supabase website URL is not a storage endpoint. Use ATW's public
    # media origin only for this misconfiguration, never for authenticated writes.
    if base.lower() in {"https://supabase.co", "https://supabase.com", "https://www.supabase.com"}:
        return "https://llehlwxvrceyoeukqueh.supabase.co/storage/v1/object/public/studio-media"
    if re.fullmatch(r"https://[a-z0-9]+(?:\.storage)?\.supabase\.co", base):
        return f"{base}/storage/v1/object/public/{MEDIA_BUCKET}"
    return base


def video_manifest():
    return tuple(sorted(path.relative_to(ASSETS).as_posix()
                        for path in ASSETS.rglob("*.mp4") if path.is_file() and not path.is_symlink()))


def upload_video(name, project, path, service_key):
    """Replay 307/308 POSTs on the configured origin or HTTPS Supabase subdomains."""
    project = project.rstrip("/")
    origin = urlsplit(project)
    headers = {"apikey": service_key, "Authorization": f"Bearer {service_key}",
               "Content-Type": "video/mp4", "x-upsert": "true",
               "Cache-Control": "public, max-age=3600"}
    url = f"{project}/storage/v1/object/{MEDIA_BUCKET}/{path}"
    for attempt in range(4):
        # A fresh handle starts at byte zero even if the previous POST consumed it.
        with (ASSETS / name).open("rb") as stream:
            response = requests.post(url, data=stream, headers=headers,
                                     timeout=(5, 90), allow_redirects=False)
        if response.status_code not in (307, 308):
            return response
        location = response.headers.get("Location")
        if not location or attempt == 3:
            logging.warning("Media sync | %s | missing Location or redirect limit reached", name)
            return response
        url = urljoin(url, location)
        target = urlsplit(url)
        host = target.hostname or ""
        same_origin = host == origin.hostname and target.port == origin.port
        supabase = host.endswith(".supabase.co") and host != ".supabase.co"
        if (target.scheme != "https" or not (same_origin or supabase)
                or target.username is not None or "\\" in url):
            logging.warning("Media sync | %s | refused upload redirect to host %r", name, host)
            return response
        # Keep service credentials away from other tenants’ user-controlled functions.
        if not same_origin and (host.endswith(".functions.supabase.co")
                                or target.path.startswith("/functions/")):
            logging.warning("Media sync | %s | refused function redirect to host %r", name, host)
            return response
        logging.info("Media sync | %s | POST HTTP %d redirect to host %r", name,
                     response.status_code, host)


def verify_video(name, base, project, service_key, diagnostic=False):
    """Return the public URL and upload outcome. Never log credentials or headers."""
    path = quote(name, safe="/")
    public = f"{base}/{path}"
    uploaded = False
    log = logging.getLogger(__name__)

    def probe(url):
        response = requests.get(
            url, headers={"Range": "bytes=0-1", "User-Agent": "Mozilla/5.0"},
            stream=True, allow_redirects=True, timeout=(3, 10),
        )
        try:
            code = response.status_code
            if diagnostic:
                log.warning("Media sync | %s | GET %d%s", name, code, " OK" if code in (200, 206) else "")
            if code not in (200, 206):
                return False, code
            mime = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
            valid = mime not in ("text/html", "application/json") and len(response.raw.read(2)) == 2
            return valid, code
        finally:
            response.close()

    method = "GET"
    try:
        can_upload = bool(project and service_key)
        if not (diagnostic and can_upload):
            # Manual uploads may put nested films directly in the bucket root.
            candidates = [public]
            if "/" in path:
                candidates.append(f"{base}/{path.rsplit('/', 1)[1]}")
            for url in candidates:
                valid, code = probe(url)
                if valid:
                    return url, False
                if code not in (400, 404):
                    log.warning("Media sync | %s | unusable GET HTTP %d", name, code)
                    return None, False
            if not can_upload:
                log.warning("Media sync | %s | GET HTTP %d", name, code)
                return None, False

        method = "POST"
        response = upload_video(name, project, path, service_key)
        body = str(response.text).replace(service_key, "[redacted]")
        log.warning("Media sync | %s | POST HTTP %d | %s", name, response.status_code,
                    body.replace("\n", " ").replace("\r", " ") or "(empty body)")
        uploaded = response.status_code in (200, 201)
        if not uploaded:
            return None, False
        method = "GET"
        valid, code = probe(public)
        if not valid:
            log.warning("Media sync | %s | verification failed, GET HTTP %d", name, code)
        return (public if valid else None), uploaded
    except (requests.RequestException, OSError, ValueError) as exc:
        log.warning("Media sync | %s | %s failed (%s)", name, method, type(exc).__name__)
        return None, uploaded


@st.cache_resource(max_entries=2, show_spinner=False)
def media_coordinator(project, service_key, base, manifest):
    # Only the lock and per-configuration coordination slot are permanent.
    return RLock(), {}


def sync_videos(project, service_key, base, manifest, diagnostic=False):
    lock, state = media_coordinator(project, service_key, base, manifest)
    with lock:
        if "running" in state and (not diagnostic or state["forced"]):
            return state["running"]
        if diagnostic or state.get("expires", 0) <= monotonic():
            state.clear()
            state["expires"] = monotonic() + 900
        verified = state.get("verified", {})
        if len(verified) == len(manifest):
            return verified
        pool = ThreadPoolExecutor(max_workers=3, thread_name_prefix="studio-media")
        try:
            jobs = {name: verified.get(name) or pool.submit(verify_video, name, base, project, service_key, diagnostic)
                    for name in manifest}
        finally:
            pool.shutdown(wait=False)
        state.update(running=jobs, forced=diagnostic)

        def finish(_):
            with lock:
                if state.get("running") is not jobs or not all(j.done() for j in jobs.values()):
                    return
                del state["running"]
                passed = {name: j for name, j in jobs.items() if not j.exception() and j.result()[0]}
                state["verified"] = jobs if len(passed) == len(jobs) else passed

        for name, job in jobs.items():
            if name not in verified:
                job.add_done_callback(finish)
        return jobs


def sync_storage(manifest, diagnostic=False):
    project = setting("SUPABASE_URL").rstrip("/")
    key = setting("SUPABASE_SERVICE_KEY")
    base = setting("SUPABASE_MEDIA_BASE").rstrip("/")
    if not project.startswith("https://") or not key:
        if diagnostic:
            logging.warning("Media sync | upload disabled. Check SUPABASE_URL and SUPABASE_SERVICE_KEY.")
        project = key = ""
    public = base or (f"{project}/storage/v1/object/public/{MEDIA_BUCKET}" if project else "")
    if not public.startswith("https://") or not manifest:
        if diagnostic:
            logging.warning("Media sync | check SUPABASE_MEDIA_BASE and dist/ MP4 files.")
        return {}
    jobs = sync_videos(project, key, public, manifest, diagnostic)
    return jobs if base or diagnostic else {}


def diagnose_media():
    manifest = video_manifest()
    with st.spinner("Checking studio media…"):
        jobs = sync_storage(manifest, diagnostic=True)
        results = []
        for name, job in jobs.items():
            try:
                results.append(job.result())
            except Exception as exc:
                logging.error("Media sync | %s | worker failed (%s)", name, type(exc).__name__)
    verified = sum(bool(url) for url, _ in results)
    uploads = sum(uploaded for _, uploaded in results)
    summary = f"Studio media · {verified}/{len(manifest)} verified · {uploads} uploaded this run"
    logging.warning("%s", summary)
    st.caption(summary)
    if verified != len(manifest) or not jobs:
        st.caption("Unverified films stay local. Check the Streamlit server logs for details.")
    elif not uploads:
        st.caption("Public playback verified. Upload credentials were unavailable.")


def mount_videos(page):
    manifest = video_manifest()
    base = playback_base()
    origin = None

    def replace(match):
        nonlocal origin
        name = match["name"]
        if name not in manifest:
            return match[0]
        # Register the full dist path, including films in assets/videos/.
        manager = runtime.get_instance().media_file_mgr
        local = manager.add(str(ASSETS / name), "video/mp4", f"portfolio-video:{name}")
        # Resolve against the enclosing Streamlit app, including Cloud’s /~/+/ prefix.
        if local.startswith("/media/"):
            local = local[1:]
        # The live bucket contains the active films at its root, including assets/videos/.
        remote = f"{base}/{quote(Path(name).name, safe='')}" if base else None
        attr = match["attr"] + match["q"] + escape(remote or local, quote=True) + match["q"]
        if remote:
            origin = "https://" + urlsplit(remote).netloc
            attr += f' data-local-video="{escape(local, quote=True)}"'
        return attr

    page = VIDEO_URL.sub(replace, page)
    if origin:
        page = page.replace("</head>", f'<link rel="preconnect" href="{escape(origin)}"></head>', 1)
    return page


def mount_cinema(page):
    styles = asset_text(ASSETS / "cinema.css")
    script = asset_text(ASSETS / "cinema.js")
    for pose in ("contact-look.webp", "contact-email.webp", "contact-whatsapp.webp"):
        script = script.replace(f'"{pose}"', f'"{webp_data_url(pose)}"')
    page = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?cinema.css">', lambda _: f"<style>{styles}</style>", page)
    page = re.sub(r'<script src="(?:\.\./)?cinema.js" defer></script>', "", page)
    page = page.replace("</body>", f"<script>{script}</script></body>", 1)
    return page


WORK_PAGES = {
    "home": "", "web": "Apps & Systems", "studies": "Case Studies",
    "brand": "Brands & Concepts", "skills": "Skills", "pulse": "PULSE Early Access",
}


@st.cache_data(max_entries=12, show_spinner=False)
def portfolio_html(revision, view="home"):
    page = asset_text(ASSETS / "index.html")
    allowed = {view} if view == "home" else {view, "subpage"}
    page = re.sub(r"<!-- portfolio:([\w,]+) -->(.*?)<!-- /portfolio -->",
                  lambda match: match[2] if allowed.intersection(match[1].split(",")) else "", page, flags=re.S)
    page = page.replace('data-portfolio-page=""', f'data-portfolio-page="{view}"')
    page = re.sub(r'href="(\?work=\w+)"', r'href="/\1" target="_blank" rel="noopener noreferrer"', page)
    page = re.sub(r'href="apps/\?app=(\w+)"', r'href="/?app=\1" target="_blank" rel="noopener noreferrer"', page)
    header = '<header class="top" id="top">'
    banner = official_banner("pulse" if view == "pulse" else None)
    page = page.replace(header, banner + header, 1)
    routes = asset_text(ASSETS / "portfolio-pages.js")
    page = page.replace('<script src="portfolio-pages.js" defer></script>', "")
    styles = asset_text(ASSETS / "studio.css")
    page = page.replace('<link rel="stylesheet" href="maison.css">', f"<style>{asset_text(ASSETS / 'maison.css')}</style>")
    page = inline_maison_script(page, "maison.js")
    scene_styles = asset_text(ASSETS / "studio-scenes.css")
    page = page.replace('<link rel="stylesheet" href="studio-scenes.css">', f"<style>{scene_styles}</style>")
    page = page.replace('href="qame/"', 'href="/?experience=qame" target="_blank" rel="noopener noreferrer"')
    script = asset_text(ASSETS / "studio.js")
    scenes = asset_text(ASSETS / "studio-scenes.js")
    page = page.replace('<script src="studio-scenes.js" defer></script>', "")
    page = page.replace('<script src="studio.js" defer></script>', "")
    page = page.replace('<script src="brand-portals.js" defer></script>', "")
    page = page.replace('<script src="brand-orbit.js" defer></script>', "")
    page = page.replace('<script src="safe-havens/molten-stage.js" defer></script>', "")
    scene_scripts = {"web": "systems-web.js", "studies": "studies-library.js"}
    for name in scene_scripts.values():
        page = page.replace(f'<script src="{name}" defer></script>', "")
    for name in ("storm.js", "rocks.js", "bottle.js"):
        page = page.replace(f'<script src="after-hours/{name}" defer></script>', "")
    page = page.replace('<link rel="stylesheet" href="studio.css">', f"<style>{styles}</style>")

    if view == "home":
        logo = b64encode((ASSETS / "og-logo.png").read_bytes()).decode("ascii")
        page = page.replace('src="og-logo.png"', f'src="data:image/png;base64,{logo}"')

    def embed_image(match):
        return f'"{webp_data_url(match[1])}"'

    page = re.sub(r'"([a-z0-9-]+\.webp)"', embed_image, page)
    page = page.replace('href="meridian/"', 'href="/?experience=meridian" target="_blank" rel="noopener noreferrer"')
    page = page.replace('"meridian/frames/orbit/poster.webp"', f'"{watch_frame_url("orbit/poster.webp")}"')
    page = page.replace('href="after-hours/"', 'href="/?experience=after-hours" target="_blank" rel="noopener noreferrer"')
    page = page.replace(f'"{FRAGRANCE_POSTER}"', f'"{webp_data_url(FRAGRANCE_POSTER)}"')
    watch_page = asset_text(ASSETS / "meridian" / "index.html")
    three, model, *_ = re.findall(r"<script>(.*?)</script>", watch_page, flags=re.S)
    runtime_script = f'<script type="text/plain" id="three-runtime">{three}</script>'
    scripts = f"<script>{routes}</script><script>{script}</script><script>{scenes}</script>"
    if view in scene_scripts:
        scene_script = asset_text(ASSETS / scene_scripts[view])
        if view == "studies":
            crucible = asset_text(ASSETS / "safe-havens" / "molten-stage.js")
            scripts += f"<script>{crucible}</script>"
        return page.replace("</body>", f"{runtime_script}{scripts}<script>{scene_script}</script></body>")
    if view not in {"brand", "home"}:
        return page.replace("</body>", f"{scripts}</body>")
    preview_script = f'{runtime_script}<script type="text/plain" id="watch-renderer">{model}</script>'
    if view == "brand":
        orbit = asset_text(ASSETS / "brand-orbit.js")
        preview_script += f"<script>{orbit}</script>"
        portals = asset_text(ASSETS / "brand-portals.js")
        preview_script += f"<script>{portals}</script>"
    else:
        preview_script += f"<script>{asset_text(ASSETS / 'watch-preview.js')}</script>"
    fragrance = ASSETS / "after-hours"
    storm = asset_text(fragrance / "storm.js")
    rocks = asset_text(fragrance / "rocks.js")
    bottle = asset_text(fragrance / "bottle.js")
    return page.replace("</body>", f"<script>{storm}</script><script>{rocks}</script><script>{bottle}</script>{scripts}{preview_script}</body>")


APPS = {"clearview": "ClearView", "fleetrelay": "FleetRelay", "careem": "Careem Auto-Analyst", "verifydesk": "VerifyDesk"}


@st.cache_data(max_entries=8, show_spinner=False)
def apps_html(revision, app):
    """One Apps & Systems product page: the shared depth tunnel with only the requested product kept."""
    assets = ASSETS / "apps"
    page = (assets / "index.html").read_text(encoding="utf-8")
    page = re.sub(r"<!-- app:(\w+) -->(.*?)<!-- /app -->",
                  lambda match: match[2] if match[1] == app else "", page, flags=re.S)
    page = page.replace('<body class="apps" data-product="clearview">',
                        f'<body class="apps" data-product="{app}" data-app="{app}">')
    page = page.replace('<link rel="stylesheet" href="apps.css">',
                        f"<style>{(assets / 'apps.css').read_text(encoding='utf-8')}</style>")
    for name in ("telemetry.js", "tunnel.js"):
        page = page.replace(f'<script src="{name}" defer></script>', "")
    scripts = "".join(f"<script>{(assets / name).read_text(encoding='utf-8')}</script>" for name in ("telemetry.js", "tunnel.js"))
    page = page.replace('href="https://www.anjalowilson.com/?work=web"',
                        'href="https://www.anjalowilson.com/?work=web" target="_blank" rel="noopener noreferrer"')
    banner = official_banner(app)
    page = page.replace('<main id="main">', '<main id="main" style="padding-top:clamp(70px,40vw,150px)">' + banner, 1)
    return page.replace("</body>", f"{scripts}</body>", 1)


@st.cache_data(max_entries=2, show_spinner=False)
def qame_html(revision):
    assets = ASSETS / "qame"
    page = asset_text(assets / "index.html")
    styles = asset_text(assets / "editorial.css")
    script = asset_text(assets / "editorial.js")
    return (page.replace('<link rel="stylesheet" href="editorial.css">', f"<style>{styles}</style>")
            .replace('<script src="editorial.js" defer></script>', f"<script defer>{script}</script>")
            .replace('"../qame-portrait-poster.webp"', f'"{webp_data_url("qame-portrait-poster.webp")}"')
            .replace('"../qame-film-poster.webp"', f'"{webp_data_url("qame-film-poster.webp")}"')
            .replace('href="../?work=brand#qame"', 'href="/?work=brand#qame" target="_blank" rel="noopener noreferrer"'))


def inline_maison_script(page, url):
    script = asset_text(ASSETS / "maison.js")
    return page.replace(f'<script src="{url}"></script>', f"<script>{script}</script>")


def watch_frame_url(path):
    return webp_data_url(f"meridian/frames/{path}")


def webp_data_url(path):
    data = (ASSETS / path).read_bytes()
    return "data:image/webp;base64," + b64encode(data).decode("ascii")


@st.cache_data(max_entries=2, show_spinner=False)
def meridian_html(revision):
    page = asset_text(ASSETS / "meridian" / "index.html")
    page = page.replace('<link rel="stylesheet" href="../maison.css">', f"<style>{asset_text(ASSETS / 'maison.css')}</style>")
    for name in ("calderis-together.jpg", "calderis-sand.jpg"):
        encoded = b64encode((ASSETS / "meridian" / name).read_bytes()).decode("ascii")
        page = page.replace(f'src="{name}"', f'src="data:image/jpeg;base64,{encoded}"')
    for chapter in ("orbit", "macro", "assembly"):
        path = f"{chapter}/poster.webp"
        page = page.replace(f'src="frames/{path}"', f'src="{watch_frame_url(path)}"')
    watch_assets = ASSETS / "meridian"
    page = page.replace('<link rel="stylesheet" href="editorial.css">',
                        f'<style>{asset_text(watch_assets / "editorial.css")}</style>')
    for script in ("sand.js", "editorial.js"):
        page = page.replace(f'<script src="{script}"></script>',
                            f'<script>{asset_text(watch_assets / script)}</script>')
    page = inline_maison_script(page, "../maison.js")
    return page.replace('href="../"', 'href="/" target="_blank" rel="noopener noreferrer"')


@st.cache_data(max_entries=2, show_spinner=False)
def after_hours_html(revision):
    assets = ASSETS / "after-hours"
    page = asset_text(assets / "index.html")
    styles = asset_text(ASSETS / "studio.css")
    watch = asset_text(ASSETS / "meridian" / "index.html")
    three = re.search(r"<script>(.*?)</script>", watch, flags=re.S)[1]
    bottle = asset_text(assets / "bottle.js")
    storm = asset_text(assets / "storm.js")
    page = page.replace('<script src="storm.js"></script>', f"<script>{storm}</script>")
    rocks = asset_text(assets / "rocks.js")
    page = page.replace('<script src="rocks.js"></script>', f"<script>{rocks}</script>")
    maison_styles = asset_text(ASSETS / "maison.css")
    page = page.replace('<link rel="stylesheet" href="../maison.css">', f"<style>{maison_styles}</style>")
    page = page.replace('<link rel="stylesheet" href="../studio.css">', f"<style>{styles}</style>")
    editorial_css = asset_text(assets / "editorial.css")
    editorial_js = asset_text(assets / "editorial.js")
    page = page.replace('<link rel="stylesheet" href="editorial.css">', f"<style>{editorial_css}</style>")
    page = page.replace('<script src="editorial.js"></script>', f"<script>{editorial_js}</script>")
    page = page.replace('<script src="bottle.js"></script>',
                        f'<script type="text/plain" id="three-runtime">{three}</script><script>{bottle}</script>')
    page = page.replace('"frames/orbit/poster.webp"', f'"{webp_data_url(FRAGRANCE_POSTER)}"')
    return page.replace('href="../"', 'href="/" target="_blank" rel="noopener noreferrer"')


def asset_revision(files):
    paths = set(files) | set(RELEASE.rglob("*.js"))
    return tuple((str(path), path.stat().st_mtime_ns) for path in sorted(paths))


def experience_revisions():
    meridian = ASSETS / "meridian"
    fragrance = ASSETS / "after-hours"
    watch_index = meridian / "index.html"
    maison = (ASSETS / "maison.css", ASSETS / "maison.js")
    poster = ASSETS / FRAGRANCE_POSTER
    return (
        asset_revision((*maison, ASSETS / "index.html", ASSETS / "studio.css",
                        ASSETS / "studio.js", ASSETS / "systems-web.js", ASSETS / "studies-library.js",
                        ASSETS / "brand-portals.js", ASSETS / "brand-orbit.js",
                        ASSETS / "studio-scenes.js",
                        ASSETS / "studio-scenes.css", ASSETS / "portfolio-pages.js", ASSETS / "safe-havens" / "molten-stage.js", *ASSETS.glob("*.webp"), watch_index,
                        meridian / "frames/orbit/poster.webp", poster, fragrance / "bottle.js", fragrance / "storm.js", fragrance / "rocks.js")),
        asset_revision((*maison, watch_index, *meridian.glob("calderis-*.jpg"),
                        *meridian.glob("frames/*/poster.webp"), meridian / "sand.js",
                        meridian / "editorial.css", meridian / "editorial.js")),
        asset_revision((ASSETS / "maison.css", ASSETS / "studio.css", watch_index, poster,
                        *(fragrance / name for name in
                          ("index.html", "editorial.css", "editorial.js", "bottle.js", "storm.js", "rocks.js")))),
    )


@st.cache_data(max_entries=2, show_spinner=False)
def _safe_havens_html(revision):
    assets = ASSETS / "safe-havens"
    page = asset_text(assets / "index.html")
    css = asset_text(assets / "safe-havens.css")
    page = page.replace('<link rel="stylesheet" href="safe-havens.css">', f"<style>{css}</style>")
    data = (assets / "safe_havens_data.json").read_text(encoding="utf-8").replace("<", "\\u003c")
    watch_page = asset_text(ASSETS / "meridian" / "index.html")
    three = re.search(r"<script>(.*?)</script>", watch_page, flags=re.S)[1]
    scripts = f'<script id="safe-havens-data" type="application/json">{data}</script>'
    scripts += f'<script id="safe-havens-three" type="text/plain">{three}</script>'
    for name in ("molten-stage.js", "safe-havens.js"):
        script = asset_text(assets / name)
        page = page.replace(f'<script src="{name}" defer></script>', "")
        scripts += f"<script>{script}</script>"
    return page.replace("</body>", f"{scripts}</body>")


experience = st.query_params.get("experience")
app_view = st.query_params.get("app")
if app_view not in APPS:
    app_view = None
work_view = st.query_params.get("work", "home")
if work_view == "systems":
    work_view = "web"
if work_view not in WORK_PAGES:
    work_view = "home"
is_watch = experience in {"meridian", "emirati"}
is_fragrance = experience == "after-hours"
is_qame = experience == "qame"
is_safe_havens = experience == "safe-havens"
page_title = f"{WORK_PAGES[work_view]} · ATW Studio" if work_view != "home" else "ATW Studio · Anjalo Theophine Wilson"
if is_watch:
    page_title = "Meridian · L. Calderis · ATW Studio"
elif is_fragrance:
    page_title = "After Hours · Midnight Extrait de Parfum"
elif is_qame:
    page_title = "QAMÉ · The Evening Cup"
if is_safe_havens:
    page_title = "Safe Havens Under Pressure · ATW.Analytics"
if app_view:
    page_title = f"{APPS[app_view]} · Apps & Systems · ATW Studio"
st.set_page_config(
    page_title=page_title,
    layout="wide",
)
if st.query_params.get("sync_media") == "1":
    diagnose_media()
    st.stop()

shell_background = "#110E0C"
if is_safe_havens:
    shell_background = "#070605"
elif is_watch or is_fragrance:
    shell_background = "#0b0e0c"
elif not is_qame and work_view == "brand":
    shell_background = "#070605"
elif not is_qame and work_view in {"web", "studies"}:
    shell_background = "#040609"
if app_view:
    shell_background = "#0b0e0c"
st.html("""
<style>
html,body,.stApp,[data-testid="stAppViewContainer"],[data-testid="stMain"],
[data-testid="stMainBlockContainer"],.st-key-portfolio_viewport{
    background:PORTFOLIO_BACKGROUND;
}
[data-testid="stMainBlockContainer"]{max-width:none;padding:0}
#MainMenu,[data-testid="stHeader"],[data-testid="stToolbar"],[data-testid="stFooter"]{display:none}
html:has(.st-key-portfolio_viewport iframe),
body:has(.st-key-portfolio_viewport iframe),
[data-testid="stMain"]:has(.st-key-portfolio_viewport iframe){
    overflow:hidden;
    overscroll-behavior:none;
}
.st-key-portfolio_viewport iframe{
    position:fixed;
    inset:0;
    display:block;
    width:100%!important;
    height:100vh!important;
    height:100dvh!important;
    border:0;
    background:PORTFOLIO_BACKGROUND;
}
</style>
""".replace("PORTFOLIO_BACKGROUND", shell_background))
if experience == "emirati":
    st.query_params["experience"] = "meridian"
if app_view:
    page = apps_html(asset_revision((ASSETS / "apps").iterdir()), app_view)
elif is_safe_havens:
    assets = ASSETS / "safe-havens"
    page = _safe_havens_html(asset_revision((*assets.iterdir(), ASSETS / "meridian" / "index.html")))
else:
    portfolio_revision, watch_revision, fragrance_revision = experience_revisions()
    if is_watch:
        page = meridian_html(watch_revision)
    elif is_fragrance:
        page = after_hours_html(fragrance_revision)
    elif is_qame:
        qame_assets = ASSETS / "qame"
        page = qame_html(asset_revision((
            qame_assets / "index.html", qame_assets / "editorial.css",
            qame_assets / "editorial.js", ASSETS / "qame-film-poster.webp",
            ASSETS / "qame-portrait-poster.webp",
        )))
    else:
        page = portfolio_html(portfolio_revision, work_view)
    page = mount_cinema(page)
with st.container(key="portfolio_viewport"):
    st.iframe(finish_document(mount_videos(page)),
              height=850, alt=page_title)
