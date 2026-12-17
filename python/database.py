"""Storage for saved builds (the "garage"). One small SQLite file, no setup needed."""

import secrets
import sqlite3
from contextlib import closing
from pathlib import Path

MAX_BUILDS = 200

SCHEMA = """
CREATE TABLE IF NOT EXISTS builds (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    generation  TEXT NOT NULL,
    paint       TEXT NOT NULL,
    wheels      TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)
"""


class GarageFull(Exception):
    """Raised when the garage already holds MAX_BUILDS cars."""


class Garage:
    def __init__(self, path):
        self.path = str(path)
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as db, db:
            db.execute(SCHEMA)

    def _connect(self):
        # A new connection per call keeps this safe with the threaded server.
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        return db

    def all(self):
        with closing(self._connect()) as db:
            rows = db.execute("SELECT * FROM builds ORDER BY created_at DESC, rowid DESC")
            return [dict(row) for row in rows]

    def get(self, build_id):
        with closing(self._connect()) as db:
            row = db.execute("SELECT * FROM builds WHERE id = ?", (build_id,)).fetchone()
            return dict(row) if row else None

    def add(self, name, generation, paint, wheels):
        build_id = secrets.token_hex(4)
        with closing(self._connect()) as db, db:
            if db.execute("SELECT COUNT(*) FROM builds").fetchone()[0] >= MAX_BUILDS:
                raise GarageFull
            db.execute(
                "INSERT INTO builds (id, name, generation, paint, wheels) VALUES (?, ?, ?, ?, ?)",
                (build_id, name, generation, paint, wheels),
            )
        return self.get(build_id)

    def remove(self, build_id):
        with closing(self._connect()) as db, db:
            return db.execute("DELETE FROM builds WHERE id = ?", (build_id,)).rowcount > 0
