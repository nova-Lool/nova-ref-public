#!/usr/bin/env python3
"""Evaluate a complete locally held SoccerTrack split with pinned official TrackEval.

The dataset and prediction files must already exist locally. This runner performs
no network access, does not read NOVA REF user evidence, and never copies videos.
Only MOT annotation and prediction CSVs are staged temporarily for TrackEval.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

from scripts.benchmark.run_trackeval_reference import (
    TRACKEVAL_COMMIT,
    TRACKEVAL_REPOSITORY,
    _load_trackeval,
    _validate_and_stage,
)
from scripts.benchmark.validate_football_benchmark_intake import validate_manifest

MATCH_ID = re.compile(r"^[A-Za-z0-9_-]+$")
METRIC_NAMES = ("HOTA", "DetA", "AssA", "MOTA", "IDF1")


def evaluate_split(
    manifest_path: Path,
    dataset_root: Path,
    predictions_root: Path,
    split: str,
    model_sha256: str,
    device: str,
    trackeval_root: Path | None = None,
) -> dict[str, Any]:
    if split not in {"VALIDATION", "TEST"}:
        raise ValueError("split must be VALIDATION or TEST")
    if not re.fullmatch(r"[0-9a-f]{64}", model_sha256):
        raise ValueError("model_sha256 must be a lowercase 64-character SHA-256")
    if not device.strip():
        raise ValueError("device must be a non-empty device description")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    intake = validate_manifest(manifest, dataset_root)
    match_ids = manifest["officialSplits"][split.lower()]
    gt_by_match: dict[str, Path] = {}
    for entry in manifest["files"]:
        if entry["role"] == "MOT_GT" and entry["split"] == split:
            match_id = entry["matchId"]
            if match_id in gt_by_match:
                raise ValueError(f"duplicate MOT_GT entry for match {match_id}")
            if not MATCH_ID.fullmatch(match_id):
                raise ValueError(f"unsafe match ID: {match_id}")
            gt_by_match[match_id] = dataset_root / entry["path"]

    missing_gt = sorted(set(match_ids) - set(gt_by_match))
    if missing_gt:
        raise ValueError(
            f"split {split} is not fully labelled locally; missing MOT_GT for: {', '.join(missing_gt)}"
        )
    extra_gt = sorted(set(gt_by_match) - set(match_ids))
    if extra_gt:
        raise ValueError(f"unexpected MOT_GT match IDs for split {split}: {', '.join(extra_gt)}")

    pred_root = predictions_root.resolve()
    predictions: dict[str, Path] = {}
    for match_id in match_ids:
        prediction = (pred_root / f"{match_id}.txt").resolve()
        if pred_root not in prediction.parents or not prediction.is_file():
            raise ValueError(f"missing or unsafe prediction file for match {match_id}")
        predictions[match_id] = prediction

    trackeval = _load_trackeval(trackeval_root)
    sequence_names = {match_id: f"SOCCERTRACK_{match_id}" for match_id in match_ids}
    with tempfile.TemporaryDirectory(prefix="nova-ref-soccertrack-") as temp_dir:
        root = Path(temp_dir)
        gt_folder = root / "gt"
        tracker_folder = root / "trackers"
        split_folder = gt_folder / "MOT17-train"
        seq_info: dict[str, int] = {}
        for match_id in match_ids:
            sequence = sequence_names[match_id]
            seq_dir = split_folder / sequence
            gt_out = seq_dir / "gt" / "gt.txt"
            pred_out = tracker_folder / "MOT17-train" / "NOVA_REF" / "data" / f"{sequence}.txt"
            length = _validate_and_stage(gt_by_match[match_id], predictions[match_id], gt_out, pred_out)
            (seq_dir / "seqinfo.ini").write_text(
                "[Sequence]\\n"
                f"name={sequence}\\n"
                "imDir=img1\\nframeRate=25\\n"
                f"seqLength={length}\\n"
                "imWidth=1920\\nimHeight=1080\\nimExt=.jpg\\n",
                encoding="utf-8",
            )
            seq_info[sequence] = length

        eval_config = trackeval.Evaluator.get_default_eval_config()
        eval_config.update({
            "USE_PARALLEL": False, "BREAK_ON_ERROR": True,
            "PRINT_RESULTS": False, "PRINT_CONFIG": False,
            "TIME_PROGRESS": False, "OUTPUT_SUMMARY": False,
            "OUTPUT_DETAILED": False, "PLOT_CURVES": False,
            "LOG_ON_ERROR": None,
        })
        dataset_config = trackeval.datasets.MotChallenge2DBox.get_default_dataset_config()
        dataset_config.update({
            "GT_FOLDER": str(gt_folder),
            "TRACKERS_FOLDER": str(tracker_folder),
            "OUTPUT_FOLDER": str(root / "output"),
            "TRACKERS_TO_EVAL": ["NOVA_REF"],
            "CLASSES_TO_EVAL": ["pedestrian"],
            "BENCHMARK": "MOT17",
            "SPLIT_TO_EVAL": "train",
            "SEQ_INFO": seq_info,
            "DO_PREPROC": False,
            "PRINT_CONFIG": False,
        })
        metrics = [
            trackeval.metrics.HOTA(),
            trackeval.metrics.CLEAR({"THRESHOLD": 0.5, "PRINT_CONFIG": False}),
            trackeval.metrics.Identity({"THRESHOLD": 0.5, "PRINT_CONFIG": False}),
        ]
        results, messages = trackeval.Evaluator(eval_config).evaluate(
            [trackeval.datasets.MotChallenge2DBox(dataset_config)], metrics
        )
        dataset_name = next(iter(results))
        if messages[dataset_name].get("NOVA_REF") != "Success":
            raise RuntimeError(f"TrackEval failed: {messages[dataset_name]}")
        tracker_result = results[dataset_name]["NOVA_REF"]
        combined = tracker_result["COMBINED_SEQ"]["pedestrian"]

        def metrics_for(values: dict[str, Any]) -> dict[str, float]:
            return {
                "HOTA": float(sum(values["HOTA"]["HOTA"]) / len(values["HOTA"]["HOTA"])),
                "DetA": float(sum(values["HOTA"]["DetA"]) / len(values["HOTA"]["DetA"])),
                "AssA": float(sum(values["HOTA"]["AssA"]) / len(values["HOTA"]["AssA"])),
                "MOTA": float(values["CLEAR"]["MOTA"]),
                "IDF1": float(values["Identity"]["IDF1"]),
            }

        per_match = {
            match_id: metrics_for(tracker_result[sequence_names[match_id]]["pedestrian"])
            for match_id in match_ids
        }
        return {
            "protocol": "OFFICIAL_TRACKEVAL_SOCCERTRACK_MULTI_SEQUENCE",
            "dataset_id": manifest["datasetId"],
            "dataset_revision": manifest["datasetRevision"],
            "dataset_license": manifest["license"],
            "split": split,
            "match_ids": list(match_ids),
            "verified_intake": intake,
            "trackeval_repository": TRACKEVAL_REPOSITORY,
            "trackeval_commit": TRACKEVAL_COMMIT,
            "model_sha256": model_sha256,
            "device": device,
            "per_match_metrics": per_match,
            "combined_metrics": metrics_for(combined),
            "referee_decision_validation": "NOT_SUPPORTED_BY_MOT_TRACKING_DATA",
            "production_approval": "NOT_APPROVED",
        }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--dataset-root", required=True, type=Path)
    parser.add_argument("--predictions-root", required=True, type=Path)
    parser.add_argument("--split", choices=("VALIDATION", "TEST"), required=True)
    parser.add_argument("--model-sha256", required=True)
    parser.add_argument("--device", required=True, help="For example: Android 14, device/model, CPU XNNPACK")
    parser.add_argument("--trackeval-root", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        report = evaluate_split(
            args.manifest, args.dataset_root, args.predictions_root,
            args.split, args.model_sha256, args.device, args.trackeval_root,
        )
    except (OSError, ValueError, RuntimeError, KeyError, json.JSONDecodeError) as exc:
        parser.exit(2, f"INVALID: {exc}\\n")
    rendered = json.dumps(report, indent=2, sort_keys=True)
    if args.output:
        args.output.write_text(rendered + "\\n", encoding="utf-8")
    print(rendered)


if __name__ == "__main__":
    main()
