"""Optional checks for the image and detector utilities."""

import unittest
from importlib.util import find_spec


@unittest.skipUnless(find_spec("cv2") and find_spec("numpy"), "Optional image packages absent")
class DetectionTests(unittest.TestCase):
    def test_duplicate_prediction_counts_once(self):
        from experiment import metrics

        samples = [{"id": "one", "boxes": [[0, 0, 10, 10]]}]
        predictions = {"one": [[0, 0, 10, 10, 0.9], [0, 0, 10, 10, 0.8]]}
        result = metrics(samples, predictions, 0.5)
        self.assertEqual((result["tp"], result["fp"], result["fn"]), (1, 1, 0))
        self.assertEqual(result["ap50"], 1)

    def test_empty_predictions(self):
        from experiment import metrics

        result = metrics([{"id": "one", "boxes": [[0, 0, 10, 10]]}], {"one": []}, 0.5)
        self.assertEqual((result["ap50"], result["recall"], result["fn"]), (0, 0, 1))

    def test_nms(self):
        from experiment import nms

        first, duplicate, other = [0, 0, 10, 10, 0.9], [0, 0, 10, 10, 0.7], [12, 0, 22, 10, 0.8]
        self.assertEqual(nms([duplicate, first, other], 0.5), [first, other])
