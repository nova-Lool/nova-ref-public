#!/usr/bin/env python3
"""Offline MOT diagnostic evaluator for SoccerTrack-style MOTChallenge CSV.

This implementation is deliberately self-contained and does not download data.
It reports HOTA (mean over IoU thresholds 0.05..0.95), DetA, AssA, MOTA,
IDF1, precision and recall. Results are a NOVA REF diagnostic, not a
TrackEval-certified leaderboard score and never validate referee decisions.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class Box:
    frame: int
    identity: int
    x: float
    y: float
    width: float
    height: float
    confidence: float = 1.0

    @property
    def area(self) -> float:
        return self.width * self.height


def _read_rows(path: Path, *, ground_truth: bool) -> tuple[dict[int, list[Box]], dict[int, list[Box]]]:
    valid: dict[int, list[Box]] = defaultdict(list)
    ignored: dict[int, list[Box]] = defaultdict(list)
    with path.open("r", encoding="utf-8", newline="") as handle:
        for line_number, row in enumerate(csv.reader(handle), start=1):
            if not row or (len(row) == 1 and not row[0].strip()):
                continue
            allowed = (9, 10) if ground_truth else (7, 10)
            if len(row) not in allowed:
                raise ValueError(f"{path}:{line_number}: expected {allowed} columns, got {len(row)}")
            try:
                frame = int(row[0])
                identity = int(row[1])
                x, y, width, height = map(float, row[2:6])
                confidence = float(row[6])
                class_id = int(row[7]) if ground_truth else 1
                visibility = float(row[8]) if ground_truth else 1.0
                extra = float(row[9]) if len(row) == 10 else None
            except (ValueError, IndexError) as exc:
                raise ValueError(f"{path}:{line_number}: malformed numeric field") from exc
            numbers = [x, y, width, height, confidence, visibility]
            if extra is not None:
                numbers.append(extra)
            if not all(math.isfinite(value) for value in numbers):
                raise ValueError(f"{path}:{line_number}: non-finite value")
            if frame < 1 or identity <= 0 or width <= 0 or height <= 0:
                raise ValueError(f"{path}:{line_number}: invalid frame, identity or box dimensions")
            box = Box(frame, identity, x, y, width, height, confidence)
            if ground_truth:
                if class_id not in (-1, 1) or not 0.0 <= visibility <= 1.0:
                    raise ValueError(f"{path}:{line_number}: unsupported GT class/visibility")
                if confidence not in (0.0, 1.0):
                    raise ValueError(f"{path}:{line_number}: GT confidence must be 0 or 1")
                if confidence == 0.0 or class_id == -1:
                    ignored[frame].append(box)
                else:
                    valid[frame].append(box)
            else:
                if confidence < 0:
                    raise ValueError(f"{path}:{line_number}: prediction confidence cannot be negative")
                valid[frame].append(box)
    return valid, ignored


def _iou(a: Box, b: Box) -> float:
    left, top = max(a.x, b.x), max(a.y, b.y)
    right = min(a.x + a.width, b.x + b.width)
    bottom = min(a.y + a.height, b.y + b.height)
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    union = a.area + b.area - intersection
    return intersection / union if union > 0 else 0.0


def _ioa(prediction: Box, ignored_gt: Box) -> float:
    left, top = max(prediction.x, ignored_gt.x), max(prediction.y, ignored_gt.y)
    right = min(prediction.x + prediction.width, ignored_gt.x + ignored_gt.width)
    bottom = min(prediction.y + prediction.height, ignored_gt.y + ignored_gt.height)
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    return intersection / prediction.area if prediction.area > 0 else 0.0


def _maximum_assignment(weights: list[list[float]]) -> list[tuple[int, int]]:
    """Rectangular Hungarian assignment maximizing total weight."""
    if not weights or not weights[0]:
        return []
    rows, cols = len(weights), len(weights[0])
    transposed = rows > cols
    matrix = [list(row) for row in weights]
    if transposed:
        matrix = [list(row) for row in zip(*matrix)]
    n, m = len(matrix), len(matrix[0])
    maximum = max(max(row) for row in matrix)
    cost = [[maximum - value for value in row] for row in matrix]
    u, v = [0.0] * (n + 1), [0.0] * (m + 1)
    p, way = [0] * (m + 1), [0] * (m + 1)
    for i in range(1, n + 1):
        p[0] = i
        j0 = 0
        minv = [float("inf")] * (m + 1)
        used = [False] * (m + 1)
        while True:
            used[j0] = True
            i0 = p[j0]
            delta, j1 = float("inf"), 0
            for j in range(1, m + 1):
                if not used[j]:
                    current = cost[i0 - 1][j - 1] - u[i0] - v[j]
                    if current < minv[j]:
                        minv[j], way[j] = current, j0
                    if minv[j] < delta:
                        delta, j1 = minv[j], j
            for j in range(m + 1):
                if used[j]:
                    u[p[j]] += delta
                    v[j] -= delta
                else:
                    minv[j] -= delta
            j0 = j1
            if p[j0] == 0:
                break
        while True:
            j1 = way[j0]
            p[j0] = p[j1]
            j0 = j1
            if j0 == 0:
                break
    pairs = [(p[j] - 1, j - 1) for j in range(1, m + 1) if p[j] != 0]
    return [(col, row) for row, col in pairs] if transposed else pairs


def _match_frame(gt: list[Box], pred: list[Box], threshold: float) -> list[tuple[Box, Box]]:
    if not gt or not pred:
        return []
    similarities = [[_iou(g, p) if _iou(g, p) >= threshold else 0.0 for p in pred] for g in gt]
    pairs = _maximum_assignment(similarities)
    return [(gt[i], pred[j]) for i, j in pairs if similarities[i][j] >= threshold]


def _association_accuracy(pair_counts: dict[tuple[int, int], int],
                           gt_counts: dict[int, int], pred_counts: dict[int, int],
                           true_positives: int) -> float:
    if true_positives == 0:
        return 0.0
    total = 0.0
    for (gt_id, pred_id), count in pair_counts.items():
        union = gt_counts[gt_id] + pred_counts[pred_id] - count
        if union > 0:
            total += count * (count / union)
    return total / true_positives


def _score_at_threshold(gt_by_frame: dict[int, list[Box]], pred_by_frame: dict[int, list[Box]],
                        threshold: float) -> dict[str, object]:
    gt_counts: dict[int, int] = defaultdict(int)
    pred_counts: dict[int, int] = defaultdict(int)
    pair_counts: dict[tuple[int, int], int] = defaultdict(int)
    previous_match: dict[int, int] = {}
    id_switches = 0
    tp = 0
    frames = sorted(set(gt_by_frame) | set(pred_by_frame))
    gt_total = sum(len(items) for items in gt_by_frame.values())
    pred_total = sum(len(items) for items in pred_by_frame.values())
    for frame in frames:
        gt_items, pred_items = gt_by_frame.get(frame, []), pred_by_frame.get(frame, [])
        for item in gt_items:
            gt_counts[item.identity] += 1
        for item in pred_items:
            pred_counts[item.identity] += 1
        matches = _match_frame(gt_items, pred_items, threshold)
        tp += len(matches)
        for g, p in matches:
            pair_counts[(g.identity, p.identity)] += 1
            old = previous_match.get(g.identity)
            if old is not None and old != p.identity:
                id_switches += 1
            previous_match[g.identity] = p.identity
    fp, fn = pred_total - tp, gt_total - tp
    det_a = tp / (tp + fp + fn) if tp + fp + fn else 0.0
    ass_a = _association_accuracy(pair_counts, gt_counts, pred_counts, tp)
    hota = math.sqrt(det_a * ass_a)
    idtp = 0
    if pair_counts:
        gt_ids = sorted({key[0] for key in pair_counts})
        pred_ids = sorted({key[1] for key in pair_counts})
        matrix = [[float(pair_counts.get((g, p), 0)) for p in pred_ids] for g in gt_ids]
        idtp = sum(int(matrix[i][j]) for i, j in _maximum_assignment(matrix))
    idfp, idfn = pred_total - idtp, gt_total - idtp
    idf1 = (2 * idtp / (2 * idtp + idfp + idfn)) if (2 * idtp + idfp + idfn) else 0.0
    mota = 1.0 - ((fn + fp + id_switches) / gt_total) if gt_total else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "id_switches": id_switches,
            "det_a": det_a, "ass_a": ass_a, "hota": hota,
            "idtp": idtp, "idfp": idfp, "idfn": idfn, "idf1": idf1, "mota": mota}


def evaluate(gt_path: Path, prediction_path: Path) -> dict[str, object]:
    gt, ignored = _read_rows(gt_path, ground_truth=True)
    pred, _ = _read_rows(prediction_path, ground_truth=False)
    # Apply the common MOT ignore-region convention: suppress a prediction when
    # more than half of its own area lies inside an ignored GT box.
    ignored_predictions = 0
    filtered: dict[int, list[Box]] = {}
    for frame, items in pred.items():
        kept = []
        for item in items:
            if any(_ioa(item, region) > 0.5 for region in ignored.get(frame, [])):
                ignored_predictions += 1
            else:
                kept.append(item)
        filtered[frame] = kept
    if not any(gt.values()):
        raise ValueError("ground truth has no non-ignored detections")
    thresholds = [round(value / 100, 2) for value in range(5, 100, 5)]
    scores = [_score_at_threshold(gt, filtered, threshold) for threshold in thresholds]
    primary = _score_at_threshold(gt, filtered, 0.5)
    result = {
        "protocol": "NOVA_REF_MOT_DIAGNOSTIC_V1_NOT_TRACKEVAL_CERTIFIED",
        "ground_truth_file": gt_path.name,
        "prediction_file": prediction_path.name,
        "iou_thresholds": thresholds,
        "hota": sum(float(item["hota"]) for item in scores) / len(scores),
        "det_a": sum(float(item["det_a"]) for item in scores) / len(scores),
        "ass_a": sum(float(item["ass_a"]) for item in scores) / len(scores),
        "mota_iou_0_50": primary["mota"],
        "idf1_iou_0_50": primary["idf1"],
        "precision_iou_0_50": primary["tp"] / (primary["tp"] + primary["fp"]) if primary["tp"] + primary["fp"] else 0.0,
        "recall_iou_0_50": primary["tp"] / (primary["tp"] + primary["fn"]) if primary["tp"] + primary["fn"] else 0.0,
        "tp_iou_0_50": primary["tp"],
        "fp_iou_0_50": primary["fp"],
        "fn_iou_0_50": primary["fn"],
        "id_switches_iou_0_50": primary["id_switches"],
        "ignored_ground_truth_rows": sum(len(items) for items in ignored.values()),
        "predictions_suppressed_by_ignore_regions": ignored_predictions,
        "referee_decision_validation": "NOT_SUPPORTED_BY_MOT_TRACKING_DATA",
        "production_approval": "NOT_APPROVED",
    }
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gt", required=True, type=Path, help="MOTChallenge gt.txt")
    parser.add_argument("--pred", required=True, type=Path, help="MOTChallenge prediction CSV")
    parser.add_argument("--output", type=Path, help="Optional JSON report path")
    args = parser.parse_args()
    try:
        report = evaluate(args.gt, args.pred)
    except (OSError, ValueError) as exc:
        parser.exit(2, f"INVALID: {exc}\n")
    rendered = json.dumps(report, indent=2, sort_keys=True)
    if args.output:
        args.output.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)


if __name__ == "__main__":
    main()
