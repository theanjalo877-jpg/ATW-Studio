# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Standalone Streamlit host for the ATW Studio portfolio."""
from base64 import b64encode
from html import escape
import logging
import os
from pathlib import Path
import re

from urllib.parse import quote, urlsplit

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
        # Never silently fall back to sending developer sources.
        return (RELEASE / relative).read_text(encoding="utf-8")
    text = path.read_text(encoding="utf-8")
    if relative.as_posix() == "meridian/index.html":
        # Leave the licensed Three.js and GSAP distributions byte-for-byte intact.
        scripts = iter(("three", "watch-model", "gsap", "watch-motion"))

        def embed(match):
            name = next(scripts)
            if name in {"three", "gsap"}:
                return match[0]
            return "<script>" + asset_text(path.with_name(name + ".js")) + "</script>"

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
    value = os.environ.get(name, "").strip()
    if not value:
        try:
            value = str(st.secrets.get(name, "")).strip()
        except (FileNotFoundError, StreamlitSecretNotFoundError):
            pass
    return value


def video_manifest():
    return tuple(sorted(path.relative_to(ASSETS).as_posix()
                        for path in ASSETS.rglob("*.mp4") if path.is_file() and not path.is_symlink()))


def stored_names(client, root, prefix):
    # Storage lists one directory at a time. Finish pagination before adding objects.
    names = set()
    offset = 0
    while True:
        response = client.post(
            f"{root}/list/{MEDIA_BUCKET}",
            json={"prefix": prefix, "limit": 100, "offset": offset,
                  "sortBy": {"column": "name", "order": "asc"}},
            timeout=(4, 15), allow_redirects=False,
        )
        if response.status_code != 200:
            raise RuntimeError("Storage listing failed")
        rows = response.json()
        if not isinstance(rows, list):
            raise ValueError("Invalid storage listing")
        names.update(item["name"] for item in rows if item.get("id") is not None)
        if len(rows) < 100:
            return names
        offset += len(rows)


@st.cache_resource(ttl=3600, max_entries=2, show_spinner=False)
def sync_videos(project_url, service_key, manifest):
    """Only missing objects are opened, as file streams, once per cached sync."""
    if not project_url.startswith("https://"):
        raise ValueError("Supabase storage requires HTTPS")
    root = project_url.rstrip("/") + "/storage/v1/object"
    uploaded = []
    with requests.Session() as client:
        client.headers["apikey"] = service_key
        if not service_key.startswith("sb_secret_"):
            client.headers["Authorization"] = "Bearer " + service_key
        folders = {}
        for name in manifest:
            prefix, _, basename = name.rpartition("/")
            if prefix not in folders:
                folders[prefix] = stored_names(client, root, prefix)
            if basename in folders[prefix]:
                continue
            with (ASSETS / name).open("rb") as stream:
                response = client.post(
                    f"{root}/{MEDIA_BUCKET}/{quote(name, safe='/')}", data=stream,
                    headers={"Content-Type": "video/mp4", "x-upsert": "true",
                             "Cache-Control": "public, max-age=3600"},
                    timeout=(5, 90), allow_redirects=False,
                )
            if response.status_code not in (200, 201):
                raise RuntimeError("Storage upload failed")
            uploaded.append(name)
    return tuple(uploaded)


def sync_storage():
    project = setting("SUPABASE_URL")
    service_key = setting("SUPABASE_SERVICE_KEY")
    if project and service_key:
        try:
            sync_videos(project, service_key, video_manifest())
        except (requests.RequestException, OSError, ValueError, RuntimeError, KeyError, TypeError):
            # Never log request headers, configuration values or upstream response bodies.
            logging.getLogger(__name__).warning("Video sync incomplete. Check storage access and bucket settings.")


def mount_videos(page):
    base = setting("SUPABASE_MEDIA_BASE").rstrip("/")

    def replace(match):
        name = match["name"]
        if name.startswith("/") or ".." in name.split("/"):
            return match[0]
        if base:
            url = f"{base}/{quote(name, safe='/')}"
        else:
            asset = ASSETS / name
            if not asset.is_file():
                return match[0]
            # Register by path per session, without a second copy of the video in a Python cache.
            manager = runtime.get_instance().media_file_mgr
            url = manager.add(str(asset), "video/mp4", f"portfolio-video:{name}")
            if url.startswith("/media/"):
                url = url[1:]
        return match["attr"] + match["q"] + escape(url, quote=True) + match["q"]

    if base.startswith("https://") and VIDEO_URL.search(page):
        origin = escape("https://" + urlsplit(base).netloc, quote=True)
        page = page.replace("</head>", f'<link rel="preconnect" href="{origin}"></head>', 1)
    return VIDEO_URL.sub(replace, page)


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
st.set_page_config(
    page_title=page_title,
    layout="wide",
)
shell_background = "#110E0C"
if is_safe_havens:
    shell_background = "#070605"
elif is_watch or is_fragrance:
    shell_background = "#0b0e0c"
elif not is_qame and work_view == "brand":
    shell_background = "#070605"
elif not is_qame and work_view in {"web", "studies"}:
    shell_background = "#040609"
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
if is_safe_havens:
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

# Emit the iframe before the first storage scan or any large streaming uploads.
sync_storage()
