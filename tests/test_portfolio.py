# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Offline checks of the actual Streamlit page assembly and storage requests."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from pathlib import Path
import os
import re
import runpy
import sys
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://media.example.test/studio-media"
PROJECT = "https://project.example.test"


def render(params, settings=None, env=None, http=None):
    st = Mock()
    st.query_params = params
    st.secrets = settings or {}
    st.cache_data = st.cache_resource = lambda **kwargs: lambda fn: fn
    st.container.return_value = nullcontext()
    st.runtime.get_instance.return_value.media_file_mgr.add.return_value = "/media/local.mp4"
    errors = Mock()
    errors.StreamlitSecretNotFoundError = FileNotFoundError
    if http is None:
        http = Mock()
    http.RequestException = OSError
    if not isinstance(http.get.return_value.status_code, int):
        http.get.return_value.status_code = 206
    http.get.return_value.headers = {"Content-Type": "video/mp4"}
    http.get.return_value.raw.read.return_value = bytes(2)
    modules = {"streamlit": st, "streamlit.errors": errors, "requests": http}
    with patch.dict(sys.modules, modules), patch.dict(os.environ, env or {}, clear=True):
        scope = runpy.run_path(str(ROOT / "app.py"))
    return scope, st.iframe.call_args.args[0]


class PortfolioTest(unittest.TestCase):
    def test_streamlit_official_site_banner(self):
        for view in ("home", "brand", "web", "studies", "skills"):
            _, page = render({"work": view})
            self.assertEqual(page.count('id="official-site"'), 1, view)
            self.assertIn('href="https://www.anjalowilson.com/" target="_blank" rel="noopener noreferrer"', page)
            self.assertLess(page.index('id="official-site"'), page.index('<header class="top"'))

    def test_branded_product_links(self):
        _, web = render({"work": "web"})
        for app in ("clearview", "careem", "verifydesk", "fleetrelay", "pulse"):
            url = f'https://{app}.anjalowilson.com/'
            self.assertIn(f'href="{url}"', web)
            _, page = render({"work": app} if app == "pulse" else {"app": app})
            self.assertIn(f'id="official-site" href="{url}"', page)
            if app == "careem":
                self.assertEqual(page.count('href="https://careemautoanalyst-anjalowilson.streamlit.app/"'), 2)
            elif app != "pulse":
                self.assertIn(f'href="https://{app}-', page)

    def test_missing_release_directory(self):
        scope, _ = render({"work": "home"})
        asset_text = scope["asset_text"]
        source = ROOT / "dist" / "portfolio-pages.js"
        self.assertEqual(asset_text(source), (ROOT / "release" / source.name).read_text(encoding="utf-8"))
        with TemporaryDirectory() as temp, patch.dict(asset_text.__globals__, RELEASE=Path(temp)):
            self.assertEqual(asset_text(source), source.read_text(encoding="utf-8"))
            revision = scope["experience_revisions"]()[0]
            for view in ("home", "brand", "web", "studies"):
                with self.subTest(view=view):
                    page = scope["portfolio_html"](revision, view)
                    self.assertIn(f'data-portfolio-page="{view}"', page)
            watch = asset_text(ROOT / "dist" / "meridian" / "index.html")
            self.assertEqual(watch.count("<script>"), 4)

    def test_remote_routes(self):
        routes = [dict(work=name) for name in ("home", "web", "systems", "brand", "studies", "skills", "pulse")]
        routes += [dict(experience=name) for name in ("after-hours", "meridian", "emirati", "qame", "safe-havens")]
        for route in routes:
            with self.subTest(route=route):
                scope, page = render(route, {"SUPABASE_MEDIA_BASE": BASE + "/"})
                self.assertIn("window.ATWOptics", page)
                self.assertNotIn("sourceMappingURL", page)
                self.assertNotIn("<!-- portfolio:", page)
                self.assertNotIn('<script src=', page)
                self.assertNotIn('href="../optics.css"', page)
                urls = re.findall(r'(?:src|data-source)="([^"]+\.mp4)"', page)
                self.assertTrue(all(url.startswith(BASE + "/") for url in urls))
                self.assertEqual(page.count('data-local-video="media/local.mp4"'), len(urls))
                if route.get("experience") == "qame":
                    self.assertIn(BASE + "/qame-film.mp4", urls)
                if route.get("work") == "brand":
                    self.assertIn(BASE + "/brand-hand.mp4", urls)
                    self.assertIn('id="watch-renderer"', page)
                if route.get("experience") == "safe-havens":
                    self.assertIn('id="safe-havens-data"', page)

    def test_supabase_website_is_never_used_as_a_video_host(self):
        for base in ("https://supabase.co/", "https://llehlwxvrceyoeukqueh.supabase.co"):
            _, page = render({"work": "home"}, {"SUPABASE_MEDIA_BASE": base})
            url = "https://llehlwxvrceyoeukqueh.supabase.co/storage/v1/object/public/studio-media"
            self.assertIn(f'src="{url}/office-intro.mp4" data-local-video="media/local.mp4"', page)
            self.assertIn(f'data-source="{url}/qame_ultra.mp4"', page)

    def test_environment_and_fallback(self):
        _, page = render({}, env={"SUPABASE_MEDIA_BASE": BASE})
        self.assertIn(BASE + "/office-intro.mp4", page)
        self.assertIn('rel="preconnect" href="https://media.example.test"', page)
        scope, page = render({})
        self.assertIn('src="media/local.mp4"', page)
        manager = scope["runtime"].get_instance.return_value.media_file_mgr
        self.assertTrue(all(isinstance(call.args[0], str) for call in manager.add.call_args_list))
        scope["requests"].head.assert_not_called()
        scope["requests"].post.assert_not_called()

    def test_empty_bucket_upload_and_verify_every_object(self):
        http = Mock()
        uploaded = set()
        prefix = PROJECT + "/storage/v1/object/studio-media/"

        def get(url, **kwargs):
            return http.get.return_value if url.removeprefix(BASE + "/") in uploaded else Mock(status_code=400)

        def post(url, **kwargs):
            name = url.removeprefix(prefix)
            self.assertEqual(Path(kwargs["data"].name), ROOT / "dist" / name)
            self.assertFalse(kwargs["data"].closed)
            self.assertFalse(kwargs["allow_redirects"])
            headers = kwargs["headers"]
            self.assertEqual(headers["Authorization"], "Bearer test-only")
            self.assertEqual(headers["apikey"], "test-only")
            self.assertEqual(headers["x-upsert"], "true")
            self.assertEqual(headers["Content-Type"], "video/mp4")
            uploaded.add(name)
            return Mock(status_code=200)

        http.get.side_effect = get
        http.post.side_effect = post
        config = {"SUPABASE_URL": PROJECT + "/", "SUPABASE_SERVICE_KEY": "test-only",
                  "SUPABASE_MEDIA_BASE": BASE}
        scope, page = render({}, config, http=http)
        names = scope["video_manifest"]()
        sync = scope["sync_videos"]
        for job in sync(PROJECT, "test-only", BASE, names).values():
            self.assertTrue(job.result()[0])
        self.assertEqual(len(names), 24)
        self.assertEqual(set(names), uploaded)
        self.assertEqual(http.post.call_count, len(names))
        http.head.assert_not_called()
        for call in http.get.call_args_list:
            self.assertTrue(call.kwargs["allow_redirects"])
            self.assertEqual(call.kwargs["headers"], {"Range": "bytes=0-1", "User-Agent": "Mozilla/5.0"})
        self.assertNotIn("test-only", page)
        self.assertIn(BASE + "/office-intro.mp4", page)
        for job in sync(PROJECT, "test-only", BASE, names).values():
            self.assertTrue(job.result()[0])
        self.assertEqual(http.post.call_count, len(names))

    def test_direct_playback_never_contacts_storage_on_render(self):
        for credentials in ({}, {"SUPABASE_URL": PROJECT, "SUPABASE_SERVICE_KEY": "test-only"}):
            http = Mock()
            _, page = render({}, {"SUPABASE_MEDIA_BASE": BASE + "/", **credentials}, http=http)
            http.head.assert_not_called()
            http.get.assert_not_called()
            http.post.assert_not_called()
            self.assertIn(f'src="{BASE}/office-intro.mp4" data-local-video="media/local.mp4"', page)
            self.assertIn(f'data-source="{BASE}/qame_ultra.mp4" data-local-video="media/local.mp4"', page)
            self.assertNotIn("test-only", page)

    def test_failed_batch_retries_then_diagnostic_bypasses_success(self):
        from functools import lru_cache
        scope, _ = render({})
        sync = scope["sync_videos"]
        sync.__globals__["media_coordinator"] = lru_cache()(scope["media_coordinator"])
        http = scope["requests"]
        http.get.side_effect = [Mock(status_code=404), Mock(status_code=404),
                                http.get.return_value, http.get.return_value]
        http.post.side_effect = [Mock(status_code=403, text="Access denied secret-token"),
                                 Mock(status_code=201), Mock(status_code=200)]
        name = "office-intro.mp4"
        args = PROJECT, "secret-token", BASE, (name,)
        shutdown = ThreadPoolExecutor.shutdown
        with patch.object(ThreadPoolExecutor, "shutdown", lambda self, **kw: shutdown(self)):
            with self.assertLogs(level="WARNING") as logs:
                self.assertEqual(sync(*args)[name].result(), (None, False))
            self.assertIn("POST HTTP 403 | Access denied [redacted]", str(logs.output))
            self.assertNotIn("secret-token", str(logs.output))
            jobs = sync(*args)
            self.assertEqual(jobs[name].result(), (BASE + "/" + name, True))
            self.assertIs(sync(*args), jobs)
            with self.assertLogs(level="WARNING") as logs:
                self.assertIsNot(sync(*args, diagnostic=True), jobs)
            self.assertIn("GET 206 OK", str(logs.output))
            http.head.assert_not_called()
            self.assertEqual(http.post.call_count, 3)

    def test_diagnostic_prefers_secrets_and_handles_nested_paths(self):
        scope, _ = render({})
        diagnostic = scope["diagnose_media"]
        st = scope["st"]
        st.secrets = {"SUPABASE_MEDIA_BASE": BASE, "SUPABASE_URL": PROJECT,
                      "SUPABASE_SERVICE_KEY": "server-only"}
        st.spinner.return_value = nullcontext()
        http = scope["requests"]
        http.post.return_value.status_code = 200
        name = "assets/videos/test #1.mp4"
        diagnostic.__globals__["video_manifest"] = lambda: (name,)
        with patch.dict(os.environ, {"SUPABASE_MEDIA_BASE": "https://wrong.example"}), \
                patch.object(Path, "open", return_value=nullcontext(b"film")), \
                self.assertLogs(level="WARNING") as logs:
            diagnostic()
        self.assertIn("1/1 verified", st.caption.call_args.args[0])
        self.assertNotIn("server-only", str(logs.output))
        self.assertEqual(http.get.call_args.args[0], BASE + "/assets/videos/test%20%231.mp4")
        self.assertEqual(http.post.call_args.args[0],
                         PROJECT + "/storage/v1/object/studio-media/assets/videos/test%20%231.mp4")

    def test_force_upload_all_even_if_public(self):
        scope, _ = render({})
        http = scope["requests"]
        http.post.return_value.status_code = 201
        http.get.return_value.status_code = 200
        names = scope["video_manifest"]()
        with self.assertLogs(level="WARNING"):
            jobs = scope["sync_videos"](PROJECT, "server-only", BASE, names, diagnostic=True)
            self.assertTrue(all(job.result() == (BASE + "/" + name, True)
                                for name, job in jobs.items()))
        http.head.assert_not_called()
        self.assertEqual(http.post.call_count, 24)
        self.assertEqual(http.get.call_count, 24)
        self.assertEqual(http.get.return_value.close.call_count, 24)
        for call in http.get.call_args_list:
            self.assertEqual(call.kwargs["headers"], {"Range": "bytes=0-1", "User-Agent": "Mozilla/5.0"})
            self.assertTrue(call.kwargs["allow_redirects"])
            self.assertTrue(call.kwargs["stream"])

    def test_upload_replays_binary_and_headers_on_redirects(self):
        scope, _ = render({})
        http = scope["requests"]
        name = "studio-closing.mp4"
        original = (ROOT / "dist" / name).read_bytes()
        target = "https://abc123.storage.supabase.co/target"
        responses = iter([Mock(status_code=307, headers={"Location": "/first"}),
                          Mock(status_code=308, headers={"Location": target}),
                          Mock(status_code=201, text='{"Key":"studio-closing.mp4"}')])
        urls = []

        def post(url, **kwargs):
            urls.append(url)
            self.assertEqual(kwargs["data"].read(), original)
            self.assertEqual(kwargs["headers"]["apikey"], "test-key")
            self.assertEqual(kwargs["headers"]["Authorization"], "Bearer test-key")
            self.assertEqual(kwargs["headers"]["Content-Type"], "video/mp4")
            self.assertFalse(kwargs["allow_redirects"])
            return next(responses)

        http.post.side_effect = post
        with self.assertLogs(level="WARNING") as logs:
            result = scope["verify_video"](name, BASE, "https://abc123.supabase.co///", "test-key", True)
        self.assertEqual(result, (BASE + "/" + name, True))
        self.assertEqual(urls, ["https://abc123.supabase.co/storage/v1/object/studio-media/" + name,
                                "https://abc123.supabase.co/first", target])
        self.assertIn('POST HTTP 201 | {"Key":"studio-closing.mp4"}', logs.output[0])

    def test_upload_rejects_unsafe_redirects_and_limits_loops(self):
        scope, _ = render({})
        http = scope["requests"]
        for target, count in [("https://other.supabase.co.attacker.example/file", 1),
                              ("https://notsupabase.co/file", 1),
                              ("https://user@other.supabase.co/file", 1),
                              ("https://other.supabase.co/functions/v1/test", 1),
                              ("http://other.supabase.co/file", 1), ("http://project.example.test/", 1),
                              ("//attacker.example/", 1), ("/loop", 4), ("", 1)]:
            http.post.reset_mock()
            http.post.return_value = Mock(status_code=307, headers={"Location": target}, text="Redirecting")
            with self.assertLogs(level="WARNING"):
                result = scope["verify_video"]("studio-closing.mp4", BASE, PROJECT, "test-key", True)
            self.assertEqual(result, (None, False))
            self.assertEqual(http.post.call_count, count)

    def test_regional_storage_redirect_and_relative_followup(self):
        scope, _ = render({})
        http = scope["requests"]
        target = "https://region.storage.supabase.co/storage/v1/object/studio-media/"
        http.post.side_effect = [
            Mock(status_code=308, headers={"Location": target + "first"}),
            Mock(status_code=307, headers={"Location": "office-intro.mp4"}),
            Mock(status_code=200, text="OK"),
        ]
        with self.assertLogs(level="INFO"):
            result = scope["verify_video"]("office-intro.mp4", BASE, PROJECT, "test-key", True)
        self.assertEqual(result, (BASE + "/office-intro.mp4", True))
        self.assertEqual([call.args[0] for call in http.post.call_args_list][1:],
                         [target + "first", target + "office-intro.mp4"])

    def test_flat_bucket_and_partial_cache(self):
        from functools import lru_cache
        scope, _ = render({})
        sync = scope["sync_videos"]
        sync.__globals__["media_coordinator"] = lru_cache()(scope["media_coordinator"])
        http = scope["requests"]
        http.get.side_effect = lambda url, **kw: (http.get.return_value if url == BASE + "/brand-hand.mp4"
                                                  else Mock(status_code=404))
        names = ("assets/videos/brand-hand.mp4", "absent.mp4")
        shutdown = ThreadPoolExecutor.shutdown
        with patch.object(ThreadPoolExecutor, "shutdown", lambda self, **kw: shutdown(self)):
            for _ in range(2):
                jobs = sync("", "", BASE, names)
                self.assertEqual(jobs[names[0]].result(), (BASE + "/brand-hand.mp4", False))
                self.assertEqual(jobs[names[1]].result(), (None, False))
        self.assertEqual(http.get.call_count, 4)
        http.head.assert_not_called()
        http.post.assert_not_called()
