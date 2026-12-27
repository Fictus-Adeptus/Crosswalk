"""Reproducible Penn–Fudan transfer experiment. Run from this directory."""

from __future__ import annotations

import argparse
import json
import os
import random
from functools import partial
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parent
DOMAINS = ("Penn", "Fudan")
SEED = 46


def read_samples(root):
    samples = {d: [] for d in DOMAINS}
    for path in sorted((root / "PNGImages").glob("*.png")):
        domain = next((d for d in DOMAINS if path.stem.startswith(d)), None)
        if not domain:
            continue
        mask = cv.imread(str(root / "PedMasks" / (path.stem + "_mask.png")), cv.IMREAD_UNCHANGED)
        if mask is None or mask.ndim != 2:
            raise ValueError(f"Masque invalide: {path.stem}")
        boxes = []
        for label in np.unique(mask):
            if label == 0:
                continue
            ys, xs = np.where(mask == label)
            boxes.append([int(xs.min()), int(ys.min()), int(xs.max() + 1), int(ys.max() + 1)])
        samples[domain].append({"id": path.stem, "path": path, "boxes": boxes})
    # The released archive includes additional small/occluded pedestrians beyond
    # the 345 reported in the original experiment (see added-object-list.txt).
    if (
        sum(map(len, samples.values())) != 170
        or sum(len(s["boxes"]) for rows in samples.values() for s in rows) != 423
    ):
        raise ValueError(
            "L’archive officielle doit contenir 170 images et 423 instances, y compris les objets ajoutés."
        )
    return samples


def split(rows):
    rows = list(rows)
    random.Random(SEED).shuffle(rows)
    a, b = int(len(rows) * 0.6), int(len(rows) * 0.8)
    return {"train": rows[:a], "calibration": rows[a:b], "test": rows[b:]}


def load(sample, clip=0):
    image = cv.imread(str(sample["path"]))
    if image is None:
        raise ValueError(f"Image manquante: {sample['path']}")
    if clip:
        lab = cv.cvtColor(image, cv.COLOR_BGR2LAB)
        lab[:, :, 0] = cv.createCLAHE(clipLimit=clip, tileGridSize=(8, 8)).apply(lab[:, :, 0])
        image = cv.cvtColor(lab, cv.COLOR_LAB2BGR)
    return image


def resize_pair(image, boxes, width, height):
    h, w = image.shape[:2]
    scaled = np.asarray(boxes, dtype=np.float32).reshape(-1, 4) * [
        width / w,
        height / h,
        width / w,
        height / h,
    ]
    return cv.resize(image, (width, height)), scaled


def horizontal_flip(image, boxes):
    boxes = np.asarray(boxes).copy().reshape(-1, 4)
    width = image.shape[1]
    boxes[:, [0, 2]] = width - boxes[:, [2, 0]]
    return cv.flip(image, 1), boxes


def iou(box, other):
    other = np.asarray(other, dtype=float).reshape(-1, 4)
    upper = np.maximum(box[:2], other[:, :2])
    lower = np.minimum(box[2:], other[:, 2:])
    inter = np.prod(np.maximum(lower - upper, 0), axis=1)
    area = np.prod(np.maximum(np.asarray(box[2:]) - box[:2], 0))
    other_area = np.prod(np.maximum(other[:, 2:] - other[:, :2], 0), axis=1)
    return inter / np.maximum(area + other_area - inter, 1e-9)


def nms(detections, threshold):
    if not detections:
        return []
    rows = np.asarray(detections, dtype=float)
    order = np.argsort(-rows[:, 4], kind="stable")
    kept = []
    while len(order):
        idx = order[0]
        kept.append(rows[idx].tolist())
        rest = order[1:]
        order = rest[iou(rows[idx, :4], rows[rest, :4]) <= threshold]
    return kept


def metrics(samples, predictions, operating_score):
    gt = {s["id"]: np.asarray(s["boxes"], dtype=float) for s in samples}
    total = sum(map(len, gt.values()))
    ranked = sorted(((sid, p) for sid in gt for p in predictions[sid]), key=lambda row: -row[1][4])
    matched = {sid: set() for sid in gt}
    tp, fp, scores = [], [], []
    for sid, p in ranked:
        overlaps = iou(p[:4], gt[sid])
        index = int(np.argmax(overlaps)) if len(overlaps) else -1
        hit = index >= 0 and overlaps[index] >= 0.5 and index not in matched[sid]
        if hit:
            matched[sid].add(index)
        tp.append(int(hit))
        fp.append(int(not hit))
        scores.append(p[4])
    tp, fp, scores = np.cumsum(tp), np.cumsum(fp), np.asarray(scores)
    recall = tp / max(total, 1)
    precision = tp / np.maximum(tp + fp, 1)
    envelope = np.maximum.accumulate(np.r_[precision, 0][::-1])[::-1]
    ap = float(np.sum(np.diff(np.r_[0, recall]) * envelope[:-1]))
    accepted = np.flatnonzero(scores >= operating_score)
    if len(accepted):
        k = accepted[-1]
        rt, pt = float(recall[k]), float(precision[k])
        t, f = int(tp[k]), int(fp[k])
    else:
        rt = pt = 0.0
        t = f = 0
    f1 = 2 * rt * pt / max(rt + pt, 1e-9)
    return {
        "ap50": ap,
        "recall": rt,
        "precision": pt,
        "f1": f1,
        "tp": t,
        "fp": f,
        "fn": total - t,
        "instances": total,
        "images": len(samples),
        "pr": {"recall": recall.tolist(), "precision": precision.tolist()},
    }


def hog_descriptor(cell):
    return cv.HOGDescriptor((64, 128), (cell * 2, cell * 2), (cell, cell), (cell, cell), 9)


def train_hog(samples, clip, cell):
    hog = hog_descriptor(cell)
    rng = random.Random(SEED)
    features, labels = [], []

    def add(patch, label):
        if not patch.size:
            return
        image, _ = resize_pair(patch, [], 64, 128)
        features.append(hog.compute(image).reshape(-1))
        labels.append(label)

    for sample in samples:
        orig = load(sample, clip)
        for image, boxes in (
            (orig, np.array(sample["boxes"])),
            horizontal_flip(orig, sample["boxes"]),
        ):
            h, w = image.shape[:2]
            for x1, y1, x2, y2 in boxes:
                add(image[y1:y2, x1:x2], 1)
            accepted = attempts = 0
            while accepted < 20 and attempts < 180:
                attempts += 1
                window_height = rng.randint(max(24, int(h * 0.10)), max(25, int(h * 0.75)))
                window_width = window_height // 2
                if window_width >= w or window_height >= h:
                    continue
                x, y = rng.randint(0, w - window_width), rng.randint(0, h - window_height)
                box = [x, y, x + window_width, y + window_height]
                if np.max(iou(box, boxes), initial=0.0) < 0.1:
                    add(image[y : y + window_height, x : x + window_width], -1)
                    accepted += 1
    x, y = np.asarray(features, dtype=np.float32), np.asarray(labels, dtype=np.int32)
    svm = cv.ml.SVM_create()
    svm.setType(cv.ml.SVM_C_SVC)
    svm.setKernel(cv.ml.SVM_LINEAR)
    svm.setC(0.05)
    svm.train(x, cv.ml.ROW_SAMPLE, y)
    rho, alpha, indices = svm.getDecisionFunction(0)
    weight = (
        np.asarray(alpha).reshape(-1) @ svm.getSupportVectors()[np.asarray(indices).reshape(-1)]
    )
    bias = -rho
    if np.mean(x[y == 1] @ weight + bias) < np.mean(x[y == -1] @ weight + bias):
        weight, bias = -weight, -bias
    hog.setSVMDetector(np.r_[weight, bias].astype(np.float32))
    return hog


def predict_hog(hog, sample, clip):
    image = load(sample, clip)
    h, w = image.shape[:2]
    scale = min(1.0, 800 / max(h, w))
    scan = cv.resize(image, (int(w * scale), int(h * scale))) if scale < 1 else image
    boxes, scores = hog.detectMultiScale(scan, -0.5, (8, 8), (0, 0), 1.12, 0.0, False)
    return sorted(
        [
            [x / scale, y / scale, (x + bw) / scale, (y + bh) / scale, float(score)]
            for (x, y, bw, bh), score in zip(boxes, np.asarray(scores).reshape(-1))
        ],
        key=lambda p: -p[4],
    )[:3000]


def predict_yolo(model, sample, clip):
    # COCO class 0 is person. NMS is applied externally with source-calibrated IoU.
    result = model.predict(
        load(sample, clip), classes=[0], conf=0.005, iou=0.95, max_det=300, imgsz=640, verbose=False
    )[0]
    if result.boxes is None:
        return []
    return np.column_stack(
        (result.boxes.xyxy.cpu().numpy(), result.boxes.conf.cpu().numpy())
    ).tolist()


def cache_predictions(rows, predictor):
    return {s["id"]: predictor(s) for s in rows}


def filtered(raw, overlap):
    return {sid: nms(rows, overlap) for sid, rows in raw.items()}


def calibrate(rows, raw, thresholds):
    best = None
    for overlap in (0.3, 0.5, 0.65):
        predictions = filtered(raw, overlap)
        for threshold in thresholds:
            m = metrics(rows, predictions, threshold)
            key = (m["f1"], m["ap50"])
            if best is None or key > best[0]:
                best = (
                    key,
                    {
                        "nms": overlap,
                        "threshold": threshold,
                        "calibration": {k: v for k, v in m.items() if k != "pr"},
                    },
                )
    return best


def save_example(sample, predictions, threshold, destination):
    image = load(sample)
    for x1, y1, x2, y2 in sample["boxes"]:
        cv.rectangle(image, (x1, y1), (x2, y2), (80, 210, 95), 2)
    for x1, y1, x2, y2, score in predictions:
        if score < threshold:
            continue
        p1, p2 = (int(x1), int(y1)), (int(x2), int(y2))
        cv.rectangle(image, p1, p2, (70, 140, 255), 2)
        cv.putText(
            image,
            f"{score:.2f}",
            (p1[0], max(13, p1[1] - 4)),
            cv.FONT_HERSHEY_SIMPLEX,
            0.48,
            (70, 140, 255),
            1,
            cv.LINE_AA,
        )
    cv.imwrite(str(destination), image, [cv.IMWRITE_JPEG_QUALITY, 82])


def rel_drop(source, target):
    return (source - target) / source if source else None


def run(data, weights, output, methods=("HOG+SVM", "YOLOv8n"), sources=DOMAINS, resume=False):
    cv.setNumThreads(4)
    os.environ.setdefault("YOLO_CONFIG_DIR", str(ROOT / ".uvconfig"))
    samples = read_samples(data)
    partitions = {domain: split(rows) for domain, rows in samples.items()}
    output.mkdir(parents=True, exist_ok=True)
    (output / "overlays").mkdir(exist_ok=True)
    model = None
    yolo_cache = {}

    def predict_cached(sample, clip):
        key = (str(sample["path"]), clip)
        if key not in yolo_cache:
            yolo_cache[key] = predict_yolo(model, sample, clip)
        return yolo_cache[key]

    results = {
        "seed": SEED,
        "dataset": {
            "images": 170,
            "instances": 423,
            "original_instances": 345,
            "annotation_policy": "Tous les identifiants des masques publiés, y compris les piétons ajoutés.",
        },
        "splits": {
            d: {p: [s["id"] for s in rows] for p, rows in groups.items()}
            for d, groups in partitions.items()
        },
        "runs": [],
    }
    result_path = output / "results.json"
    # Keep a working dashboard until all eight conditions are complete.
    if output.resolve() == (ROOT / "public" / "experiment").resolve():
        result_path = output / "checkpoint.json"
    if resume and result_path.exists():
        previous = json.loads(result_path.read_text(encoding="utf-8"))
        if (
            previous.get("splits") != results["splits"]
            or previous.get("dataset") != results["dataset"]
        ):
            raise ValueError("Impossible de reprendre : protocole ou données différents.")
        results = previous
    for source in sources:
        target = next(d for d in DOMAINS if d != source)
        groups = partitions[source]
        calibration = groups["calibration"]
        for method in methods:
            if method == "YOLOv8n" and model is None:
                import torch
                from ultralytics import YOLO

                torch.set_num_threads(4)
                torch.set_num_interop_threads(1)
                model = YOLO(str(weights))
            for contrast in ("original", "CLAHE"):
                if any(
                    r["source"] == source and r["method"] == method and r["contrast"] == contrast
                    for r in results["runs"]
                ):
                    continue
                print(source, target, method, contrast, flush=True)
                best = None
                for clip in (0.0,) if contrast == "original" else (1.5, 3.0):
                    for cell in (8, 16) if method == "HOG+SVM" else (None,):
                        if cell:
                            detector = train_hog(groups["train"], clip, cell)
                            predictor = partial(predict_hog, detector, clip=clip)
                            thresholds = (-0.5, 0.0, 0.5, 1.0, 1.5)
                        else:
                            predictor = partial(predict_cached, clip=clip)
                            thresholds = (0.05, 0.15, 0.3, 0.5, 0.7)
                        raw = cache_predictions(calibration, predictor)
                        key, params = calibrate(calibration, raw, thresholds)
                        params.update({"clip": clip, "cell": cell})
                        if best is None or key > best[0]:
                            best = (key, params, predictor)
                _, params, predictor = best
                run_result = {
                    "source": source,
                    "target": target,
                    "method": method,
                    "contrast": contrast,
                    "params": params,
                    "evaluations": {},
                }
                for scope, rows in (("source", groups["test"]), ("target", samples[target])):
                    predictions = filtered(cache_predictions(rows, predictor), params["nms"])
                    measured = metrics(rows, predictions, params["threshold"])
                    measured["examples"] = []
                    for sample in rows:
                        name = f"{source}_{method.replace('+', '-')}_{contrast}_{scope}_{sample['id']}.jpg"
                        save_example(
                            sample,
                            predictions[sample["id"]],
                            params["threshold"],
                            output / "overlays" / name,
                        )
                        measured["examples"].append(
                            {
                                "id": sample["id"],
                                "overlay": "overlays/" + name,
                                "gt": sample["boxes"],
                                "predictions": [
                                    p
                                    for p in predictions[sample["id"]]
                                    if p[4] >= params["threshold"]
                                ],
                            }
                        )
                    run_result["evaluations"][scope] = measured
                run_result["relative_drop"] = {
                    metric: rel_drop(
                        run_result["evaluations"]["source"][metric],
                        run_result["evaluations"]["target"][metric],
                    )
                    for metric in ("ap50", "recall")
                }
                results["runs"].append(run_result)
                temporary = result_path.with_suffix(".tmp")
                temporary.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
                temporary.replace(result_path)
    if len(results["runs"]) == 8 and result_path.name == "checkpoint.json" and result_path.exists():
        result_path.replace(output / "results.json")
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Évaluation de transfert Penn–Fudan")
    parser.add_argument("--data", type=Path, default=ROOT / "data" / "PennFudanPed")
    parser.add_argument("--weights", type=Path, default=ROOT / "weights" / "yolov8n.pt")
    parser.add_argument("--output", type=Path, default=ROOT / "public" / "experiment")
    parser.add_argument("--method", action="append", choices=("HOG+SVM", "YOLOv8n"))
    parser.add_argument("--source", action="append", choices=DOMAINS)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    if (args.method or args.source) and args.output.resolve() == (
        ROOT / "public" / "experiment"
    ).resolve():
        parser.error(
            "Pour un essai partiel, utilisez --output runs/essai afin de conserver les huit résultats du tableau de bord."
        )
    run(
        args.data,
        args.weights,
        args.output,
        args.method or ("HOG+SVM", "YOLOv8n"),
        args.source or DOMAINS,
        args.resume,
    )
