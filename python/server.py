"""Flyline web server. Uses only the Python standard library.

    python python/server.py            then open http://localhost:8911
    python python/server.py --port 9000
"""

import argparse
import json
import mimetypes
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from catalog import Catalog, InvalidBuild
from database import MAX_BUILDS, Garage, GarageFull

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_FOLDERS = ("css", "javascript", "media")  # everything else stays private
MAX_BODY_BYTES = 4096
BUILD_PATH = re.compile(r"^/api/builds/([0-9a-f]{8})$")
BYTE_RANGE = re.compile(r"bytes=(\d*)-(\d*)")

# Windows can map .js to text/plain in the registry, which breaks ES modules.
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".m4a": "audio/mp4",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
}

SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; "
        "style-src 'self' https://fonts.googleapis.com; "
        "font-src https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "media-src 'self'; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


def find_public_file(url_path):
    """Map a URL to a file inside html/, css/ or javascript/, or None."""
    if url_path in ("/", "/index.html"):
        return ROOT / "html" / "index.html"
    folder = url_path.lstrip("/").split("/", 1)[0]
    if folder not in PUBLIC_FOLDERS:
        return None
    try:
        target = (ROOT / url_path.lstrip("/")).resolve()
    except (OSError, ValueError):
        return None
    inside = target.is_relative_to(ROOT / folder)
    return target if inside and target.is_file() else None


class Handler(BaseHTTPRequestHandler):
    server_version = "Flyline"
    sys_version = ""
    timeout = 15

    # --- routes -----------------------------------------------------------

    def do_GET(self):
        url = urlsplit(self.path)
        path = unquote(url.path)
        if path == "/api/catalog":
            return self.send_json(self.server.catalog.data)
        if path == "/api/compare":
            return self.get_compare(parse_qs(url.query))
        if path == "/api/builds":
            return self.send_json({"builds": self.server.garage.all()})
        return self.send_file(find_public_file(path))

    do_HEAD = do_GET

    def do_POST(self):
        if urlsplit(self.path).path != "/api/builds":
            return self.send_problem(HTTPStatus.NOT_FOUND, "There is nothing at this address.")
        payload, problem = self.read_json()
        if problem:
            return self.send_problem(*problem)
        try:
            build = self.server.garage.add(**self.server.catalog.clean_build(payload))
        except InvalidBuild as error:
            return self.send_problem(HTTPStatus.BAD_REQUEST, str(error))
        except GarageFull:
            return self.send_problem(
                HTTPStatus.CONFLICT,
                f"The garage holds {MAX_BUILDS} cars and is full. Remove one, then save again.",
            )
        return self.send_json(build, HTTPStatus.CREATED)

    def do_DELETE(self):
        if not self.is_same_site():
            return self.send_problem(HTTPStatus.FORBIDDEN, "Open the site itself to remove a build.")
        match = BUILD_PATH.match(urlsplit(self.path).path)
        if match and self.server.garage.remove(match[1]):
            return self.send_json({"removed": match[1]})
        return self.send_problem(HTTPStatus.NOT_FOUND, "That build is no longer in the garage.")

    def get_compare(self, query):
        result = self.server.catalog.compare(query.get("a", [""])[0], query.get("b", [""])[0])
        if result is None:
            return self.send_problem(HTTPStatus.BAD_REQUEST, "Choose two 911 generations to compare.")
        return self.send_json(result)

    # --- reading ----------------------------------------------------------

    def is_same_site(self):
        """Other websites open in the same browser must not be able to change the garage."""
        origin = self.headers.get("Origin")
        return origin is None or urlsplit(origin).netloc == self.headers.get("Host")

    def read_json(self):
        """Return (payload, None), or (None, (status, message))."""
        if not self.is_same_site():
            self.close_connection = True
            return None, (HTTPStatus.FORBIDDEN, "Open the site itself to save a build.")
        if self.headers.get_content_type() != "application/json":
            self.close_connection = True
            return None, (HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Send the build as JSON.")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = -1
        if length < 0:
            return None, (HTTPStatus.LENGTH_REQUIRED, "The request has no valid length.")
        if length > MAX_BODY_BYTES:
            self.close_connection = True
            return None, (HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "That build is too large to save.")
        try:
            return json.loads(self.rfile.read(length)), None
        except ValueError:
            return None, (HTTPStatus.BAD_REQUEST, "The build is not valid JSON.")

    # --- writing ----------------------------------------------------------

    def send_body(self, body, content_type, status=HTTPStatus.OK, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        for name, value in SECURITY_HEADERS.items():
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, data, status=HTTPStatus.OK):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_body(body, "application/json; charset=utf-8", status)

    def send_problem(self, status, message):
        self.send_json({"error": message}, status)

    def send_file(self, file):
        if file is None:
            return self.send_problem(HTTPStatus.NOT_FOUND, "There is nothing at this address.")
        content_type = CONTENT_TYPES.get(file.suffix) or mimetypes.guess_type(file.name)[0]
        content_type = content_type or "application/octet-stream"
        body = file.read_bytes()
        size = len(body)
        wanted = self.headers.get("Range")
        if not wanted:
            return self.send_body(body, content_type, headers={"Accept-Ranges": "bytes"})

        # Browsers ask for pieces of audio and video so they can seek and loop.
        match = BYTE_RANGE.fullmatch(wanted.strip())
        first, last = (match[1], match[2]) if match else ("", "")
        if first:
            start, end = int(first), min(int(last), size - 1) if last else size - 1
        elif last:
            start, end = max(0, size - int(last)), size - 1
        else:
            start, end = 1, 0  # not a range we understand
        if start > end or start >= size:
            return self.send_body(b"", content_type, HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE, {"Content-Range": f"bytes */{size}"})
        return self.send_body(
            body[start:end + 1], content_type, HTTPStatus.PARTIAL_CONTENT,
            {"Accept-Ranges": "bytes", "Content-Range": f"bytes {start}-{end}/{size}"},
        )


class FlylineServer(ThreadingHTTPServer):
    daemon_threads = True
    # On Windows the default lets two servers share one port without an error.
    allow_reuse_address = False

    def __init__(self, port, garage_path=ROOT / "data" / "garage.db"):
        self.catalog = Catalog(ROOT / "data" / "generations.json")
        self.garage = Garage(garage_path)
        super().__init__(("127.0.0.1", port), Handler)  # this computer only


def main():
    parser = argparse.ArgumentParser(description="Run the Flyline website on this computer.")
    parser.add_argument("--port", type=int, default=8911)
    port = parser.parse_args().port
    try:
        server = FlylineServer(port)
    except OSError:
        raise SystemExit(f"Port {port} is already in use. Try: python python/server.py --port {port + 1}")
    print(f"Flyline is running at http://localhost:{port}  (press Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
