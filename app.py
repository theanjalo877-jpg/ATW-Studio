"""Standalone Streamlit host for the ATW Studio portfolio."""
from base64 import b64encode
from functools import lru_cache
from pathlib import Path
import re

import streamlit as st

if st.query_params.get("ping") == "1":
    st.write("ok")
    st.stop()

from streamlit import runtime

ASSETS = Path(__file__).with_name("dist")
FRAGRANCE_POSTER = "after-hours/frames/orbit/poster.webp"


PORTFOLIO_VIDEOS = (
    "office-intro.mp4", "qame-film.mp4", "qame-portrait.mp4",
    "studio-closing.mp4", "fab-preview.mp4", "pulse-teaser.mp4", "atw-automotive.mp4", "qame-orbit-preview.mp4",
    *(f"assets/videos/{name}.mp4" for name in (
        "qame_ultra", "systems_ultra", "brand-hand", "studies-atmosphere", "meridian-atmosphere", "afterhours-atmosphere",
    )),
)


@lru_cache(maxsize=16)
def _video_bytes(path, _revision):
    return path.read_bytes()


def portfolio_video_urls(page):
    # Streamlit tracks media references per session.
    manager = runtime.get_instance().media_file_mgr
    urls = []
    for name in PORTFOLIO_VIDEOS:
        asset = ASSETS / name
        if f'"{name}"' not in page and f'"../{name}"' not in page:
            continue
        if not asset.is_file():
            continue
        data = _video_bytes(asset, asset.stat().st_mtime_ns)
        urls.append((name, manager.add(data, "video/mp4", f"portfolio-video:{name}")))
    return tuple(urls)


def mount_cinema(page):
    styles = (ASSETS / "cinema.css").read_text(encoding="utf-8")
    script = (ASSETS / "cinema.js").read_text(encoding="utf-8")
    for pose in ("contact-look.webp", "contact-email.webp", "contact-whatsapp.webp"):
        script = script.replace(f'"{pose}"', f'"{webp_data_url(pose)}"')
    page = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?cinema.css">', lambda _: f"<style>{styles}</style>", page)
    page = re.sub(r'<script src="(?:\.\./)?cinema.js" defer></script>', "", page)
    page = page.replace("</body>", f"<script>{script}</script></body>", 1)
    for name, url in portfolio_video_urls(page):
        path = url.removeprefix("/") if url.startswith("/media/") else url
        page = page.replace(f'src="{name}"', f'src="{path}"')
        for prefix in ("", "../"):
            page = page.replace(f'data-source="{prefix}{name}"', f'data-source="{path}"')
    return page


WORK_PAGES = {
    "home": "", "web": "Apps & Systems", "studies": "Case Studies",
    "brand": "Brands & Concepts", "skills": "Skills", "pulse": "PULSE Early Access",
}


@st.cache_data(max_entries=12, show_spinner=False)
def portfolio_html(revision, view="home"):
    page = (ASSETS / "index.html").read_text(encoding="utf-8")
    allowed = {view} if view == "home" else {view, "subpage"}
    page = re.sub(r"<!-- portfolio:([\w,]+) -->(.*?)<!-- /portfolio -->",
                  lambda match: match[2] if allowed.intersection(match[1].split(",")) else "", page, flags=re.S)
    page = page.replace('data-portfolio-page=""', f'data-portfolio-page="{view}"')
    page = re.sub(r'href="(\?work=\w+)"', r'href="/\1" target="_blank" rel="noopener noreferrer"', page)
    page = re.sub(r'href="apps/\?app=(\w+)"', r'href="/?app=\1" target="_blank" rel="noopener noreferrer"', page)
    routes = (ASSETS / "portfolio-pages.js").read_text(encoding="utf-8")
    page = page.replace('<script src="portfolio-pages.js" defer></script>', "")
    styles = (ASSETS / "studio.css").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="maison.css">', f"<style>{(ASSETS / 'maison.css').read_text(encoding='utf-8')}</style>")
    page = inline_maison_script(page, "maison.js")
    scene_styles = (ASSETS / "studio-scenes.css").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="studio-scenes.css">', f"<style>{scene_styles}</style>")
    page = page.replace('href="qame/"', 'href="/?experience=qame" target="_blank" rel="noopener noreferrer"')
    script = (ASSETS / "studio.js").read_text(encoding="utf-8")
    scenes = (ASSETS / "studio-scenes.js").read_text(encoding="utf-8")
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
    watch_page = (ASSETS / "meridian" / "index.html").read_text(encoding="utf-8")
    three, model, *_ = re.findall(r"<script>(.*?)</script>", watch_page, flags=re.S)
    runtime_script = f'<script type="text/plain" id="three-runtime">{three}</script>'
    scripts = f"<script>{routes}</script><script>{script}</script><script>{scenes}</script>"
    if view in scene_scripts:
        scene_script = (ASSETS / scene_scripts[view]).read_text(encoding="utf-8")
        if view == "studies":
            crucible = (ASSETS / "safe-havens" / "molten-stage.js").read_text(encoding="utf-8")
            scripts += f"<script>{crucible}</script>"
        return page.replace("</body>", f"{runtime_script}{scripts}<script>{scene_script}</script></body>")
    if view not in {"brand", "home"}:
        return page.replace("</body>", f"{scripts}</body>")
    preview_script = f'{runtime_script}<script type="text/plain" id="watch-renderer">{model}</script>'
    if view == "brand":
        orbit = (ASSETS / "brand-orbit.js").read_text(encoding="utf-8")
        preview_script += f"<script>{orbit}</script>"
        portals = (ASSETS / "brand-portals.js").read_text(encoding="utf-8")
        preview_script += f"<script>{portals}</script>"
    else:
        preview_script += """
<script>
const watchPreview = document.querySelector('.collection-watch');
const watchLoader = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  watchLoader.disconnect();
  await loadPortfolioThree();
  const program = document.createElement('script');
  program.textContent = document.getElementById('watch-renderer').textContent;
  document.body.append(program);
});
if (watchPreview) watchLoader.observe(watchPreview);
</script>"""
    fragrance = ASSETS / "after-hours"
    storm = (fragrance / "storm.js").read_text(encoding="utf-8")
    rocks = (fragrance / "rocks.js").read_text(encoding="utf-8")
    bottle = (fragrance / "bottle.js").read_text(encoding="utf-8")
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
    page = page.replace('href="../?work=web"', 'href="/?work=web" target="_blank" rel="noopener noreferrer"')
    page = re.sub(r'href="\?app=(\w+)"', r'href="/?app=\1" target="_blank" rel="noopener noreferrer"', page)
    return page.replace("</body>", f"{scripts}</body>", 1)


@st.cache_data(max_entries=2, show_spinner=False)
def qame_html(revision):
    assets = ASSETS / "qame"
    page = (assets / "index.html").read_text(encoding="utf-8")
    styles = (assets / "editorial.css").read_text(encoding="utf-8")
    script = (assets / "editorial.js").read_text(encoding="utf-8")
    return (page.replace('<link rel="stylesheet" href="editorial.css">', f"<style>{styles}</style>")
            .replace('<script src="editorial.js" defer></script>', f"<script defer>{script}</script>")
            .replace('src="../qame-film.mp4"', 'src="qame-film.mp4"')
            .replace('src="../qame-portrait.mp4"', 'src="qame-portrait.mp4"')
            .replace('"../qame-portrait-poster.webp"', f'"{webp_data_url("qame-portrait-poster.webp")}"')
            .replace('"../qame-film-poster.webp"', f'"{webp_data_url("qame-film-poster.webp")}"')
            .replace('href="../?work=brand#qame"', 'href="/?work=brand#qame" target="_blank" rel="noopener noreferrer"'))


def inline_maison_script(page, url):
    script = (ASSETS / "maison.js").read_text(encoding="utf-8")
    return page.replace(f'<script src="{url}"></script>', f"<script>{script}</script>")


def watch_frame_url(path):
    return webp_data_url(f"meridian/frames/{path}")


def webp_data_url(path):
    data = (ASSETS / path).read_bytes()
    return "data:image/webp;base64," + b64encode(data).decode("ascii")


@st.cache_data(max_entries=2, show_spinner=False)
def meridian_html(revision):
    page = (ASSETS / "meridian" / "index.html").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="../maison.css">', f"<style>{(ASSETS / 'maison.css').read_text(encoding='utf-8')}</style>")
    for name in ("calderis-together.jpg", "calderis-sand.jpg"):
        encoded = b64encode((ASSETS / "meridian" / name).read_bytes()).decode("ascii")
        page = page.replace(f'src="{name}"', f'src="data:image/jpeg;base64,{encoded}"')
    for chapter in ("orbit", "macro", "assembly"):
        path = f"{chapter}/poster.webp"
        page = page.replace(f'src="frames/{path}"', f'src="{watch_frame_url(path)}"')
    watch_assets = ASSETS / "meridian"
    page = page.replace('<link rel="stylesheet" href="editorial.css">',
                        f'<style>{(watch_assets / "editorial.css").read_text(encoding="utf-8")}</style>')
    for script in ("sand.js", "editorial.js"):
        page = page.replace(f'<script src="{script}"></script>',
                            f'<script>{(watch_assets / script).read_text(encoding="utf-8")}</script>')
    page = inline_maison_script(page, "../maison.js")
    return page.replace('href="../"', 'href="/" target="_blank" rel="noopener noreferrer"')


@st.cache_data(max_entries=2, show_spinner=False)
def after_hours_html(revision):
    assets = ASSETS / "after-hours"
    page = (assets / "index.html").read_text(encoding="utf-8")
    styles = (ASSETS / "studio.css").read_text(encoding="utf-8")
    watch = (ASSETS / "meridian" / "index.html").read_text(encoding="utf-8")
    three = re.search(r"<script>(.*?)</script>", watch, flags=re.S)[1]
    bottle = (assets / "bottle.js").read_text(encoding="utf-8")
    storm = (assets / "storm.js").read_text(encoding="utf-8")
    page = page.replace('<script src="storm.js"></script>', f"<script>{storm}</script>")
    rocks = (assets / "rocks.js").read_text(encoding="utf-8")
    page = page.replace('<script src="rocks.js"></script>', f"<script>{rocks}</script>")
    maison_styles = (ASSETS / "maison.css").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="../maison.css">', f"<style>{maison_styles}</style>")
    page = page.replace('<link rel="stylesheet" href="../studio.css">', f"<style>{styles}</style>")
    editorial_css = (assets / "editorial.css").read_text(encoding="utf-8")
    editorial_js = (assets / "editorial.js").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="editorial.css">', f"<style>{editorial_css}</style>")
    page = page.replace('<script src="editorial.js"></script>', f"<script>{editorial_js}</script>")
    page = page.replace('<script src="bottle.js"></script>',
                        f'<script type="text/plain" id="three-runtime">{three}</script><script>{bottle}</script>')
    page = page.replace('"frames/orbit/poster.webp"', f'"{webp_data_url(FRAGRANCE_POSTER)}"')
    return page.replace('href="../"', 'href="/" target="_blank" rel="noopener noreferrer"')


def asset_revision(files):
    return tuple((str(path), path.stat().st_mtime_ns) for path in sorted(files))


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


@st.cache_resource(max_entries=1, show_spinner=False)
def warm_experiences(portfolio_revision, meridian_revision, fragrance_revision):
    return (
        portfolio_html(portfolio_revision),
        meridian_html(meridian_revision),
        after_hours_html(fragrance_revision),
    )


HEALTH_HEARTBEAT = """
<script>
(() => {
  const health = new URL('_stcore/health', document.baseURI);
  setInterval(() => {
    if (!document.hidden) fetch(health, { cache: 'no-store' }).catch(() => {});
  }, 240000);
})();
</script>
"""


@st.cache_data(max_entries=2, show_spinner=False)
def _safe_havens_html(revision):
    assets = ASSETS / "safe-havens"
    page = (assets / "index.html").read_text(encoding="utf-8")
    css = (assets / "safe-havens.css").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="safe-havens.css">', f"<style>{css}</style>")
    data = (assets / "safe_havens_data.json").read_text(encoding="utf-8").replace("<", "\\u003c")
    watch_page = (ASSETS / "meridian" / "index.html").read_text(encoding="utf-8")
    three = re.search(r"<script>(.*?)</script>", watch_page, flags=re.S)[1]
    scripts = f'<script id="safe-havens-data" type="application/json">{data}</script>'
    scripts += f'<script id="safe-havens-three" type="text/plain">{three}</script>'
    for name in ("molten-stage.js", "safe-havens.js"):
        script = (assets / name).read_text(encoding="utf-8")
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
    portfolio, meridian, fragrance = warm_experiences(*experience_revisions())
    if is_watch:
        page = meridian
    elif is_fragrance:
        page = fragrance
    elif is_qame:
        qame_assets = ASSETS / "qame"
        page = qame_html(asset_revision((
            qame_assets / "index.html", qame_assets / "editorial.css",
            qame_assets / "editorial.js", ASSETS / "qame-film-poster.webp",
            ASSETS / "qame-portrait-poster.webp",
        )))
    else:
        page = portfolio if work_view == "home" else portfolio_html(experience_revisions()[0], work_view)
    page = mount_cinema(page)
with st.container(key="portfolio_viewport"):
    st.iframe(page.replace("</body>", f"{HEALTH_HEARTBEAT}</body>", 1),
              height=850, alt=page_title)
