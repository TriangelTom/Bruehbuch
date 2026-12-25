"""Tests für den Speicher der Home-Assistant-Integration. Start: python3 -m unittest discover tests"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "custom_components" / "bruehbuch"))

from store import InvalidRequest, Store  # noqa: E402


def change(id_, updated_at, table="beans", **extra):
    return {"table": table, "row": {"id": id_, "updatedAt": updated_at, **extra}}


class StoreTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.db"
        self.store = Store(self.path)

    def sync(self, since=0, changes=(), instance=None, **options):
        return self.store.sync({"instance": instance, "since": since, "changes": list(changes)}, **options)

    @staticmethod
    def ids(result):
        return [entry["row"]["id"] for entry in result["changes"]]

    def test_second_phone_gets_changes_once(self):
        first = self.sync(changes=[change("a", 1, name="Käffchen"), change("b", 1)])
        self.assertEqual(self.ids(first), [])
        second = self.sync()
        self.assertEqual(self.ids(second), ["a", "b"])
        self.assertEqual(second["changes"][0]["row"]["name"], "Käffchen")
        self.assertEqual(self.ids(self.sync(since=second["rev"])), [])

    def test_pushing_does_not_hide_changes_of_others(self):
        self.sync(changes=[change("theirs", 1)])
        result = self.sync(since=0, changes=[change("mine", 1)])
        self.assertEqual(self.ids(result), ["theirs"])
        self.assertEqual(self.ids(self.sync(since=result["rev"])), [])

    def test_newer_version_wins(self):
        self.sync(changes=[change("a", 5, name="neu")])
        result = self.sync(since=1, changes=[change("a", 3, name="alt")])
        self.assertEqual(result["changes"][0]["row"]["name"], "neu")
        self.sync(changes=[change("a", 9, name="neuer")])
        self.assertEqual(self.sync()["changes"][0]["row"]["name"], "neuer")
        self.assertEqual(len(self.sync()["changes"]), 1)

    def test_large_answers_are_split_without_loss(self):
        self.sync(changes=[change(str(i), 1, blob="x" * 400) for i in range(10)])
        seen, since, more, rounds = [], 0, True, 0
        while more:
            result = self.sync(since=since, page_bytes=1000)
            seen += self.ids(result)
            since, more, rounds = result["rev"], result["more"], rounds + 1
        self.assertEqual(seen, [str(i) for i in range(10)])
        self.assertGreater(rounds, 3)

    def test_same_id_in_two_tables(self):
        self.sync(changes=[change("a", 1), change("a", 1, table="brews")])
        self.assertEqual(len(self.sync()["changes"]), 2)

    def test_survives_restart(self):
        instance = self.sync(changes=[change("a", 1)])["instance"]
        self.store = Store(self.path)
        self.assertEqual(self.ids(self.sync(instance=instance)), ["a"])

    def test_asks_for_full_sync_after_restore(self):
        self.sync(changes=[change("a", 1)])
        self.assertTrue(self.sync(since=7)["reset"])
        rejected = self.sync(instance="anderer", changes=[change("b", 1)])
        self.assertTrue(rejected["reset"])
        self.assertEqual(self.ids(self.sync()), ["a"])

    def test_rejects_broken_requests_completely(self):
        good = change("ok", 1)
        broken = [
            None, [], {}, {"since": -1, "changes": []}, {"since": True, "changes": []}, {"since": 0, "changes": {}},
            {"since": 0, "changes": [good, "x"]},
            {"since": 0, "changes": [good, change("", 1)]},
            {"since": 0, "changes": [good, change("a", "1")]},
            {"since": 0, "changes": [good, change("a", float("nan"))]},
            {"since": 0, "changes": [good, change("a", 1, table="x; DROP")]},
        ]
        for request in broken:
            with self.subTest(request=request), self.assertRaises(InvalidRequest):
                self.store.sync(request)
        self.assertEqual(self.sync()["changes"], [])


if __name__ == "__main__":
    unittest.main()
