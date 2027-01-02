#!/usr/bin/env python3
"""Run the pinned official TrackEval MOTChallenge evaluator on local files.

No network access is performed by this script. TrackEval must already be
available locally (for example via --trackeval-root). Input videos are not
read; only MOTChallenge annotation/prediction CSVs are staged in a temporary
directory and removed when the process exits.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path
from typing import Any


TRACKEVAL_REPOSITORY = "https://github.com/JonathonLuiten/TrackEval"
TRACKEVAL_COMMIT = "12c8791b303e0a0b50f753af204249e622d0281a"


def _load_trackeval(root: Path | None) -> Any:
    if root is not None:
        root = root.resolve()
        if not (root / "trackeval" / "__init__.py").is_file():
            raise ValueError(f"TrackEval package not found under {root}")
        sys.path.insert(0, str(root))
    try:
        import trackeval  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "TrackEval is not installed. Supply --trackeval-root pointing to "
            f"{TRACKEVAL_REPOSITORY} at commit {TRACKEVAL_COMMIT}."
        ) from exc
    return trackeval


def _validate_and_stage(gt_path: Path, pred_path: Path, gt_out: Path, pred_out: Path) -> int:
    if not gt_path.is_file() or not pred_path.is_file():
        raise ValueError("Both --gt and --pred must point to existing local files.")
    frames: list[int] = []
    gt_rows: list[str] = []
    for line_number, raw in enumerate(gt_path.read_text(encoding="utf-8").splitlines(), 1):
        if not raw.strip():
            continue
        fields = [part.strip() for part in raw.split(",")]
        if len(fields) not in (9, 10):
            raise ValueError(f"GT line {line_number}: expected 9 or 10 MOT columns.")
        frame = int(fields[0])
        values = [float(value) for value in fields[2:]]
        if frame < 1 or not all(math.isfinite(value) for value in values):
            raise ValueError(f"GT line {line_number}: invalid frame or non-finite values.")
        frames.append(frame)
        gt_rows.append(",".join(fields[:9]))
    if not frames:
        raise ValueError("Ground-truth file contains no rows.")
    pred_rows: list[str] = []
    for line_number, raw in enumerate(pred_path.read_text(encoding="utf-8").splitlines(), 1):
        if not raw.strip():
            continue
        fields = [part.strip() for part in raw.split(",")]
        if len(fields) not in (7, 10):
            raise ValueError(f"Prediction line {line_number}: expected 7 or 10 MOT columns.")
        frame = int(fields[0])
        values = [float(value) for value in fields[2:]]
        if frame < 1 or not all(math.isfinite(value) for value in values):
            raise ValueError(f"Prediction line {line_number}: invalid frame or non-finite values.")
        if len(fields) == 7:
            fields.extend(["-1", "-1", "-1"])
        pred_rows.append(",".join(fields))
    sequence_length = max(frames + [
        int(row.split(",", 1)[0]) for row in pred_rows
    ] if pred_rows else frames)
    gt_out.parent.mkdir(parents=True, exist_ok=True)
    pred_out.parent.mkdir(parents=True, exist_ok=True)
    gt_out.write_text("\n".join(gt_rows) + "\n", encoding="utf-8")
    pred_out.write_text("\n".join(pred_rows) + ("\n" if pred_rows else ""), encoding="utf-8")
    return sequence_length


def evaluate_with_trackeval(gt_path: Path, pred_path: Path, trackeval_root: Path | None = None) -> dict[str, Any]:
    trackeval = _load_trackeval(trackeval_root)
    sequence = "NOVA_REF_LOCAL_FIXTURE"
    with tempfile.TemporaryDirectory(prefix="nova-ref-trackeval-") as temp_dir:
        root = Path(temp_dir)
        gt_folder = root / "gt"
        tracker_folder = root / "trackers"
        split = "MOT17-train"
        seq_dir = gt_folder / split / sequence
        gt_out = seq_dir / "gt" / "gt.txt"
        pred_out = tracker_folder / split / "NOVA_REF" / "data" / f"{sequence}.txt"
        seq_length = _validate_and_stage(gt_path, pred_path, gt_out, pred_out)
        (seq_dir / "seqinfo.ini").write_text(
            "[Sequence]\n"
            f"name={sequence}\n"
            "imDir=img1\n"
            "frameRate=25\n"
            f"seqLength={seq_length}\n"
            "imWidth=1920\n"
            "imHeight=1080\n"
            "imExt=.jpg\n",
            encoding="utf-8",
        )

        eval_config = trackeval.Evaluator.get_default_eval_config()
        eval_config.update({
            "USE_PARALLEL": False,
            "BREAK_ON_ERROR": True,
            "PRINT_RESULTS": False,
            "PRINT_CONFIG": False,
            "TIME_PROGRESS": False,
            "OUTPUT_SUMMARY": False,
            "OUTPUT_DETAILED": False,
            "PLOT_CURVES": False,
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
            "SEQ_INFO": {sequence: seq_length},
            "DO_PREPROC": False,
            "PRINT_CONFIG": False,
        })
        metrics = [
            trackeval.metrics.HOTA(),
            trackeval.metrics.CLEAR({"THRESHOLD": 0.5, "PRINT_CONFIG": False}),
            trackeval.metrics.Identity({"THRESHOLD": 0.5, "PRINT_CONFIG": False}),
        ]
        evaluator = trackeval.Evaluator(eval_config)
        results, messages = evaluator.evaluate(
            [trackeval.datasets.MotChallenge2DBox(dataset_config)], metrics
        )
        dataset_name = next(iter(results))
        if messages[dataset_name].get("NOVA_REF") != "Success":
            raise RuntimeError(f"TrackEval did not complete successfully: {messages[dataset_name]}")
        sequence_result = results[dataset_name]["NOVA_REF"][sequence]["pedestrian"]
        combined = results[dataset_name]["NOVA_REF"]["COMBINED_SEQ"]["pedestrian"]

        def mean(values: Any) -> float:
            return float(sum(float(value) for value in values) / len(values))

        return {
            "protocol": "OFFICIAL_TRACKEVAL_MOTCHALLENGE_2D",
            "trackeval_repository": TRACKEVAL_REPOSITORY,
            "trackeval_commit": TRACKEVAL_COMMIT,
            "sequence": sequence,
            "sequence_length": seq_length,
            "sequence_metrics": {
                "HOTA": mean(sequence_result["HOTA"]["HOTA"]),
                "DetA": mean(sequence_result["HOTA"]["DetA"]),
                "AssA": mean(sequence_result["HOTA"]["AssA"]),
                "MOTA": float(sequence_result["CLEAR"]["MOTA"]),
                "IDF1": float(sequence_result["Identity"]["IDF1"]),
            },
            "combined_metrics": {
                "HOTA": mean(combined["HOTA"]["HOTA"]),
                "DetA": mean(combined["HOTA"]["DetA"]),
                "AssA": mean(combined["HOTA"]["AssA"]),
                "MOTA": float(combined["CLEAR"]["MOTA"]),
                "IDF1": float(combined["Identity"]["IDF1"]),
            },
            "referee_decision_validation": "NOT_SUPPORTED_BY_MOT_TRACKING_DATA",
            "production_approval": "NOT_APPROVED",
        }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gt", required=True, type=Path, help="Local MOTChallenge GT CSV.")
    parser.add_argument("--pred", required=True, type=Path, help="Local MOTChallenge prediction CSV.")
    parser.add_argument("--trackeval-root", type=Path, help="Local TrackEval checkout at the pinned commit.")
    parser.add_argument("--output", type=Path, help="Optional JSON report path.")
    args = parser.parse_args()
    try:
        report = evaluate_with_trackeval(args.gt, args.pred, args.trackeval_root)
    except (OSError, ValueError, RuntimeError, KeyError) as exc:
        parser.exit(2, f"INVALID: {exc}\n")
    rendered = json.dumps(report, indent=2, sort_keys=True)
    if args.output:
        args.output.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)


if __name__ == "__main__":
    main()
