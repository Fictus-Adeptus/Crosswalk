"""Check all published conditions without downloading images or importing ML libraries."""

import itertools
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from setup_data import prepare

DATA = Path(__file__).resolve().parents[1] / "public" / "experiment"


class DashboardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.results = json.loads((DATA / "results.json").read_text(encoding="utf-8"))
        cls.sizes = json.loads((DATA / "sizes.json").read_text(encoding="utf-8"))

    def test_splits(self):
        all_ids = []
        for domain, split in self.results["splits"].items():
            ids = split["train"] + split["calibration"] + split["test"]
            self.assertTrue(all(i.startswith(domain) for i in ids))
            all_ids.extend(ids)
        self.assertEqual(len(all_ids), 170)
        self.assertEqual(len(set(all_ids)), 170)
        self.assertEqual(set(all_ids), set(self.sizes))

    def test_experiment_matrix(self):
        expected = itertools.product(
            ["Penn", "Fudan"], ["HOG+SVM", "YOLOv8n"], ["original", "CLAHE"]
        )
        actual = [(r["source"], r["method"], r["contrast"]) for r in self.results["runs"]]
        self.assertCountEqual(actual, expected)

    def test_published_examples(self):
        for run in self.results["runs"]:
            self.assertNotEqual(run["source"], run["target"])
            for scope, metrics in run["evaluations"].items():
                with self.subTest(
                    method=run["method"],
                    source=run["source"],
                    scope=scope,
                    contrast=run["contrast"],
                ):
                    examples = metrics["examples"]
                    expected = (
                        self.results["splits"][run["source"]]["test"]
                        if scope == "source"
                        else [key for key in self.sizes if key.startswith(run["target"])]
                    )
                    self.assertCountEqual([e["id"] for e in examples], expected)
                    self.assertEqual(metrics["images"], len(examples))
                    self.assertEqual(metrics["instances"], sum(len(e["gt"]) for e in examples))
                    self.assertEqual(metrics["tp"] + metrics["fn"], metrics["instances"])
                    self.assertEqual(
                        metrics["tp"] + metrics["fp"], sum(len(e["predictions"]) for e in examples)
                    )
                    self.assertAlmostEqual(metrics["recall"], metrics["tp"] / metrics["instances"])
                    for e in examples:
                        w, h = self.sizes[e["id"]]
                        for x1, y1, x2, y2 in e["gt"]:
                            self.assertTrue(0 <= x1 < x2 <= w and 0 <= y1 < y2 <= h)

    def test_ap50_from_precision_recall(self):
        for run in self.results["runs"]:
            for metrics in run["evaluations"].values():
                curve = metrics["pr"]
                self.assertEqual(len(curve["precision"]), len(curve["recall"]))
                best, area = 0, 0
                for i in reversed(range(len(curve["recall"]))):
                    best = max(best, curve["precision"][i])
                    previous = curve["recall"][i - 1] if i else 0
                    area += best * (curve["recall"][i] - previous)
                self.assertAlmostEqual(area, metrics["ap50"])

    def test_viewer_skips_model_download(self):
        from tempfile import TemporaryDirectory

        with (
            TemporaryDirectory() as directory,
            patch("setup_data.ROOT", Path(directory)),
            patch("setup_data.download") as download,
        ):
            root = Path(directory) / "data" / "PennFudanPed"
            for folder, suffix in [("PNGImages", ".png"), ("PedMasks", "_mask.png")]:
                (root / folder).mkdir(parents=True)
                for name in self.sizes:
                    (root / folder / (name + suffix)).touch()
            prepare()
            download.assert_not_called()
            prepare(include_weights=True)
            self.assertEqual(download.call_args.args[1].name, "yolov8n.pt")
