"""Check that each public workspace stays on its branded host."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class SubdomainTests(unittest.TestCase):
    def test_live_workspaces(self):
        config = json.loads((ROOT / "vercel.json").read_text())
        for app in ("careem", "clearview", "fleetrelay", "verifydesk"):
            host = f"{app}.anjalowilson.com"
            condition = [{"type": "host", "value": host}]
            with self.subTest(host=host):
                self.assertFalse(any(r.get("has") == condition for r in config.get("redirects", [])))
                first = next(r for r in config["rewrites"] if r["source"] == "/" and
                             r.get("has", condition) == condition)
                self.assertEqual(first["destination"], f"/live/{app}.html")
