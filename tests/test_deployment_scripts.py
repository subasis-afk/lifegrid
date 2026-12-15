from __future__ import annotations

import contextlib
import importlib.util
import sqlite3
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_script(name: str):
    path = ROOT / "scripts" / name
    spec = importlib.util.spec_from_file_location(path.stem, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextlib.contextmanager
def open_sqlite(path: Path):
    connection = sqlite3.connect(path)
    try:
        with connection:
            yield connection
    finally:
        connection.close()


class DeploymentScriptTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.db = self.root / "lifegrid.sqlite3"
        with open_sqlite(self.db) as connection:
            connection.execute("CREATE TABLE sample(id INTEGER PRIMARY KEY, value TEXT NOT NULL)")
            connection.execute("INSERT INTO sample(value) VALUES ('before')")
        self.backup_script = load_script("backup_database.py")
        self.restore_script = load_script("restore_database.py")

    def tearDown(self):
        self.temp.cleanup()

    def test_backup_uses_online_copy_and_integrity_check(self):
        output = self.root / "backups"
        result = self.backup_script.create_backup(self.db, output, retain=5)
        self.assertTrue(result.exists())
        with open_sqlite(result) as connection:
            self.assertEqual(connection.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(connection.execute("SELECT value FROM sample").fetchone()[0], "before")


    def test_backup_retention_keeps_newest_requested_count(self):
        output = self.root / "backups"
        for _ in range(4):
            self.backup_script.create_backup(self.db, output, retain=2)
        backups = sorted(output.glob("lifegrid-*.sqlite3"))
        self.assertEqual(len(backups), 2)

    def test_restore_validates_backup_and_saves_previous_database(self):
        output = self.root / "backups"
        backup = self.backup_script.create_backup(self.db, output, retain=5)
        with open_sqlite(self.db) as connection:
            connection.execute("UPDATE sample SET value='after'")
        restored = self.root / "restored.sqlite3"
        with open_sqlite(restored) as connection:
            connection.execute("CREATE TABLE existing(value TEXT)")
            connection.execute("INSERT INTO existing(value) VALUES ('keep as safety copy')")
        safety = self.root / "pre-restore.sqlite3"
        self.restore_script.copy_database(restored, safety)
        self.restore_script.copy_database(backup, restored)
        with open_sqlite(restored) as connection:
            self.assertEqual(connection.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(connection.execute("SELECT value FROM sample").fetchone()[0], "before")
        with open_sqlite(safety) as connection:
            self.assertEqual(connection.execute("SELECT value FROM existing").fetchone()[0], "keep as safety copy")


if __name__ == "__main__":
    unittest.main()
