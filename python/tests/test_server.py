"""Run with:  python -m unittest discover -s python/tests"""

import json
import sys
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server import FlylineServer  # noqa: E402

BUILD = {"name": "Sunday car", "generation": "993", "paint": "riviera-blue", "wheels": "silver"}


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.server = FlylineServer(0, Path(self.folder.name) / "garage.db")
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, args=(0.02,), daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.folder.cleanup()

    def request(self, method, path, body=None, headers=None):
        connection = HTTPConnection("127.0.0.1", self.port, timeout=5)
        if body is not None and not isinstance(body, (str, bytes)):
            body = json.dumps(body)
        if headers is None:
            headers = {"Content-Type": "application/json"} if body is not None else {}
        connection.request(method, path, body, headers)
        response = connection.getresponse()
        data = response.read()
        connection.close()
        return response, data

    def json(self, *args, **kwargs):
        response, data = self.request(*args, **kwargs)
        return response.status, json.loads(data)

    def test_pages_and_assets_have_the_right_type(self):
        for path, expected in [
            ("/", "text/html"),
            ("/css/base.css", "text/css"),
            ("/javascript/main.js", "text/javascript"),
        ]:
            with self.subTest(path):
                response, data = self.request("GET", path)
                self.assertEqual(response.status, 200)
                self.assertTrue(response.headers["Content-Type"].startswith(expected))
                self.assertTrue(data)

    def test_byte_ranges_for_audio_and_video(self):
        whole = self.request("GET", "/css/base.css")[1]
        for asked, status, expected in [
            ("bytes=0-9", 206, whole[:10]),
            ("bytes=10-", 206, whole[10:]),
            ("bytes=-5", 206, whole[-5:]),
            ("bytes=0-999999", 206, whole),
        ]:
            with self.subTest(asked):
                response, data = self.request("GET", "/css/base.css", headers={"Range": asked})
                self.assertEqual(response.status, status)
                self.assertEqual(data, expected)
        for asked in ["bytes=999999-", "bytes=-", "pages=1-2", "bytes=9-3"]:
            with self.subTest(asked):
                response, _ = self.request("GET", "/css/base.css", headers={"Range": asked})
                self.assertEqual(response.status, 416)
                self.assertEqual(response.headers["Content-Range"], f"bytes */{len(whole)}")

    def test_private_files_are_not_served(self):
        for path in [
            "/python/server.py", "/data/garage.db", "/css/../python/server.py",
            "/css/%2e%2e/data/generations.json", "/css/..%5cpython%5cserver.py",
            "/css/C:/Windows/win.ini", "/css", "/css/%00", "/nothing",
        ]:
            with self.subTest(path):
                self.assertEqual(self.request("GET", path)[0].status, 404)

    def test_every_generation_points_at_a_real_paint(self):
        status, data = self.json("GET", "/api/catalog")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["generations"]), 8)
        paints = {paint["id"] for paint in data["paints"]}
        self.assertTrue(all(car["paint"] in paints for car in data["generations"]))

    def test_compare_reports_second_minus_first(self):
        status, data = self.json("GET", "/api/compare?a=original&b=992")
        self.assertEqual(status, 200)
        rows = {row["field"]: row for row in data["rows"]}
        self.assertEqual(rows["length_mm"]["difference"], 356)
        self.assertEqual(rows["zero_to_100_s"]["difference"], -4.8)
        self.assertEqual(rows["kg_per_ps"]["first"], 8.3)

    def test_compare_rejects_unknown_cars(self):
        self.assertEqual(self.json("GET", "/api/compare?a=original&b=f40")[0], 400)
        self.assertEqual(self.json("GET", "/api/compare")[0], 400)

    def test_save_list_and_remove_a_build(self):
        status, saved = self.json("POST", "/api/builds", BUILD)
        self.assertEqual(status, 201)
        self.assertEqual(saved["name"], "Sunday car")
        self.assertEqual(self.json("GET", "/api/builds")[1]["builds"], [saved])
        self.assertEqual(self.json("DELETE", f"/api/builds/{saved['id']}")[0], 200)
        self.assertEqual(self.json("GET", "/api/builds")[1]["builds"], [])
        self.assertEqual(self.json("DELETE", f"/api/builds/{saved['id']}")[0], 404)

    def test_empty_name_gets_a_default(self):
        self.assertEqual(self.json("POST", "/api/builds", {**BUILD, "name": "  "})[1]["name"], "My 993")

    def test_bad_builds_are_refused(self):
        for change in [
            {"name": "x" * 41}, {"name": 7}, {"paint": "plaid"},
            {"generation": None}, {"wheels": ["silver"]},
        ]:
            with self.subTest(change):
                status, data = self.json("POST", "/api/builds", {**BUILD, **change})
                self.assertEqual(status, 400)
                self.assertTrue(data["error"])
        self.assertEqual(self.json("POST", "/api/builds", "not json")[0], 400)
        self.assertEqual(self.json("POST", "/api/builds", "[1]")[0], 400)
        self.assertEqual(self.json("POST", "/api/builds", "x" * 5000)[0], 413)

    def test_other_websites_cannot_change_the_garage(self):
        foreign = {"Content-Type": "application/json", "Origin": "https://example.com"}
        self.assertEqual(self.json("POST", "/api/builds", BUILD, foreign)[0], 403)
        self.assertEqual(self.json("POST", "/api/builds", BUILD, {"Content-Type": "text/plain"})[0], 415)
        saved = self.json("POST", "/api/builds", BUILD)[1]
        self.assertEqual(self.json("DELETE", f"/api/builds/{saved['id']}", None, foreign)[0], 403)


if __name__ == "__main__":
    unittest.main()
