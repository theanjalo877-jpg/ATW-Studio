# © 2026 Anjalo Theophine Wilson · All Rights Reserved
"""Offline checks of the actual Streamlit page assembly and storage requests."""
from contextlib import nullcontext
from pathlib import Path
import os
import re
import runpy
import sys
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://media.example.test/studio-media"
PROJECT = "https://project.example.test"


def render(params, settings=None, env=None):
    st = Mock()
    st.query_params = params
    st.secrets = settings or {}
    st.cache_data = st.cache_resource = lambda **kwargs: lambda fn: fn
    st.container.return_value = nullcontext()
    st.runtime.get_instance.return_value.media_file_mgr.add.return_value = "/media/local.mp4"
    errors = Mock()
    errors.StreamlitSecretNotFoundError = FileNotFoundError
    modules = {"streamlit": st, "streamlit.errors": errors, "requests": Mock()}
    with patch.dict(sys.modules, modules), patch.dict(os.environ, env or {}, clear=True):
        scope = runpy.run_path(str(ROOT / "app.py"))
    return scope, st.iframe.call_args.args[0]


class PortfolioTest(unittest.TestCase):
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
                scope["runtime"].get_instance.assert_not_called()
                urls = re.findall(r'(?:src|data-source)="([^"]+\.mp4)"', page)
                self.assertTrue(all(url.startswith(BASE + "/") for url in urls))
                if route.get("experience") == "qame":
                    self.assertIn(BASE + "/qame-film.mp4", urls)
                if route.get("work") == "brand":
                    self.assertIn(BASE + "/assets/videos/brand-hand.mp4", urls)
                    self.assertIn('id="watch-renderer"', page)
                if route.get("experience") == "safe-havens":
                    self.assertIn('id="safe-havens-data"', page)

    def test_environment_and_fallback(self):
        _, page = render({}, env={"SUPABASE_MEDIA_BASE": BASE})
        self.assertIn(BASE + "/office-intro.mp4", page)
        self.assertIn('rel="preconnect" href="https://media.example.test"', page)
        scope, page = render({})
        self.assertIn('src="media/local.mp4"', page)
        manager = scope["runtime"].get_instance.return_value.media_file_mgr
        self.assertTrue(all(isinstance(call.args[0], str) for call in manager.add.call_args_list))
        scope["requests"].Session.assert_not_called()

    def test_missing_only(self):
        scope, _ = render({}, {"SUPABASE_MEDIA_BASE": BASE})
        client = Mock(headers={})
        scope["requests"].Session.return_value = nullcontext(client)
        sent = []

        def post(url, **kwargs):
            if "json" in kwargs:
                prefix = kwargs["json"]["prefix"]
                rows = [{"name": "office-intro.mp4", "id": "stored"}] if not prefix else []
                result = Mock(status_code=200)
                result.json.return_value = rows
                return result
            self.assertFalse(kwargs["data"].closed)
            self.assertEqual(kwargs["headers"]["x-upsert"], "true")
            self.assertEqual(kwargs["headers"]["Content-Type"], "video/mp4")
            sent.append(url)
            return Mock(status_code=200)

        client.post.side_effect = post
        names = ("office-intro.mp4", "assets/videos/brand-hand.mp4")
        scope["sync_videos"](PROJECT, "test-only", names)
        self.assertEqual(sent, [PROJECT + "/storage/v1/object/studio-media/" + names[1]])
        self.assertEqual(client.headers["apikey"], "test-only")
