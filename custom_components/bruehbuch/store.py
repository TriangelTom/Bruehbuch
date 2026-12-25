"""Speicher für die gemeinsamen Daten.

Bewusst ohne Home Assistant und ohne fremde Pakete, damit er sich einzeln testen lässt.
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
from contextlib import closing
from pathlib import Path
from typing import Any
from uuid import uuid4

# Ab dieser Größe wird eine Antwort geteilt, der Rest folgt mit der nächsten Anfrage.
PAGE_BYTES = 3_000_000
MAX_CHANGES = 5_000

_TABLE_NAME = re.compile(r"[a-z]{1,32}")


class InvalidRequest(ValueError):
    """Die Anfrage passt nicht zum Format der App."""


class Store:
    """Merkt sich zu jedem Eintrag die neueste Fassung und eine fortlaufende Nummer.

    Die Nummer steigt mit jeder Änderung. Ein Handy schickt mit, bis zu welcher Nummer es
    alles kennt, und bekommt nur, was danach kam.
    """

    def __init__(self, path: str | Path) -> None:
        self._path = str(path)
        self._lock = threading.Lock()
        with self._lock, closing(self._connect()) as db, db:
            db.executescript(
                """
                CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS entries (
                    tbl TEXT NOT NULL,
                    id TEXT NOT NULL,
                    updated_at REAL NOT NULL,
                    rev INTEGER NOT NULL,
                    data TEXT NOT NULL,
                    PRIMARY KEY (tbl, id)
                );
                CREATE UNIQUE INDEX IF NOT EXISTS entries_rev ON entries (rev);
                """
            )
            db.execute("INSERT OR IGNORE INTO meta VALUES ('instance', ?)", (uuid4().hex,))

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self._path, timeout=10)

    def sync(self, request: Any, page_bytes: int = PAGE_BYTES) -> dict[str, Any]:
        """Übernimmt Änderungen eines Handys und liefert, was es noch nicht kennt."""
        instance, since, changes = _parse(request)
        with self._lock, closing(self._connect()) as db, db:
            own_instance = db.execute("SELECT value FROM meta WHERE name = 'instance'").fetchone()[0]
            rev = db.execute("SELECT COALESCE(MAX(rev), 0) FROM entries").fetchone()[0]

            # Der Speicher ist neu oder wurde aus einer Sicherung geholt. Dann stimmt der Merker
            # des Handys nicht mehr, und es muss einmal alles neu abgleichen.
            if (instance is not None and instance != own_instance) or since > rev:
                return {"instance": own_instance, "reset": True, "rev": 0, "more": False, "changes": []}

            accepted: set[tuple[str, str]] = set()
            rejected: set[tuple[str, str]] = set()
            for table, row in changes:
                key = (table, row["id"])
                stored = db.execute("SELECT updated_at FROM entries WHERE tbl = ? AND id = ?", key).fetchone()
                if stored and stored[0] >= row["updatedAt"]:
                    if stored[0] > row["updatedAt"]:
                        rejected.add(key)
                    continue
                rev += 1
                db.execute(
                    "INSERT OR REPLACE INTO entries VALUES (?, ?, ?, ?, ?)",
                    (*key, row["updatedAt"], rev, json.dumps(row, ensure_ascii=False, separators=(",", ":"))),
                )
                accepted.add(key)

            # Neuere Fassungen von Einträgen, die das Handy veraltet geschickt hat.
            result = []
            for key in rejected:
                data = db.execute("SELECT data FROM entries WHERE tbl = ? AND id = ?", key).fetchone()[0]
                result.append({"table": key[0], "row": json.loads(data)})

            size, cursor, more = 0, rev, False
            for table, id_, entry_rev, data in db.execute(
                "SELECT tbl, id, rev, data FROM entries WHERE rev > ? ORDER BY rev", (since,)
            ):
                # Was gerade von diesem Handy kam, muss nicht zurück.
                if (table, id_) in accepted or (table, id_) in rejected:
                    continue
                if size and size + len(data) > page_bytes:
                    cursor, more = entry_rev - 1, True
                    break
                size += len(data)
                result.append({"table": table, "row": json.loads(data)})

        return {"instance": own_instance, "reset": False, "rev": cursor, "more": more, "changes": result}


def _parse(request: Any) -> tuple[str | None, int, list[tuple[str, dict[str, Any]]]]:
    if not isinstance(request, dict):
        raise InvalidRequest("Anfrage ist kein Objekt")
    instance, since, changes = request.get("instance"), request.get("since"), request.get("changes")
    if instance is not None and not isinstance(instance, str):
        raise InvalidRequest("instance ist ungültig")
    if type(since) is not int or since < 0:
        raise InvalidRequest("since ist ungültig")
    if not isinstance(changes, list) or len(changes) > MAX_CHANGES:
        raise InvalidRequest("changes ist ungültig")

    parsed = []
    for change in changes:
        table, row = (change.get("table"), change.get("row")) if isinstance(change, dict) else (None, None)
        if not isinstance(table, str) or not _TABLE_NAME.fullmatch(table) or not isinstance(row, dict):
            raise InvalidRequest("Eintrag ist ungültig")
        id_, updated_at = row.get("id"), row.get("updatedAt")
        if not isinstance(id_, str) or not 0 < len(id_) <= 200:
            raise InvalidRequest("id ist ungültig")
        if type(updated_at) not in (int, float) or not 0 <= updated_at < 1e15:
            raise InvalidRequest("updatedAt ist ungültig")
        parsed.append((table, row))
    return instance, since, parsed
