#!/usr/bin/env python3
"""Validate a SoccerTrack v2 MOTChallenge sequence without modifying source data.

This is a metadata/parser gate only. It does not download files or score a tracker.
"""
from __future__ import annotations

import argparse
import configparser
import csv
import json
import math
from pathlib import Path


def validate_sequence(sequence_dir: Path) -> dict[str, object]:
    gt_path = sequence_dir / "gt" / "gt.txt"
    info_path = sequence_dir / "seqinfo.ini"
    if not gt_path.is_file() or not info_path.is_file():
        raise ValueError("expected <sequence>/gt/gt.txt and <sequence>/seqinfo.ini")

    config = configparser.ConfigParser()
    if not config.read(info_path) or not config.has_section("Sequence"):
        raise ValueError("seqinfo.ini is missing [Sequence]")
    section = config["Sequence"]
    try:
        seq_length = section.getint("seqLength")
        width = section.getint("imWidth")
        height = section.getint("imHeight")
        fps = section.getfloat("frameRate")
    except (ValueError, KeyError) as exc:
        raise ValueError("seqinfo.ini has invalid sequence dimensions/rate") from exc
    if min(seq_length, width, height) <= 0 or not math.isfinite(fps) or fps <= 0:
        raise ValueError("sequence dimensions and frameRate must be positive")

    rows = 0
    frames: set[int] = set()
    track_ids: set[int] = set()
    ignored = 0
    with gt_path.open("r", encoding="utf-8", newline="") as handle:
        for line_number, row in enumerate(csv.reader(handle), start=1):
            if not row or (len(row) == 1 and not row[0].strip()):
                continue
            if len(row) not in (9, 10):
                raise ValueError(f"gt.txt line {line_number}: expected 9 or 10 columns, got {len(row)}")
            try:
                frame = int(row[0])
                track_id = int(row[1])
                left, top, box_width, box_height = map(float, row[2:6])
                confidence = float(row[6])
                class_id = int(row[7])
                visibility = float(row[8])
                unused = float(row[9]) if len(row) == 10 else None
            except ValueError as exc:
                raise ValueError(f"gt.txt line {line_number}: non-numeric or malformed field") from exc

            values = [left, top, box_width, box_height, confidence, visibility]
            if unused is not None:
                values.append(unused)
            if not all(math.isfinite(value) for value in values):
                raise ValueError(f"gt.txt line {line_number}: non-finite numeric value")
            if frame < 1 or frame > seq_length:
                raise ValueError(f"gt.txt line {line_number}: frame outside 1..seqLength")
            if track_id <= 0:
                raise ValueError(f"gt.txt line {line_number}: ground-truth track id must be positive")
            if box_width <= 0 or box_height <= 0:
                raise ValueError(f"gt.txt line {line_number}: bounding-box width and height must be positive")
            # Preserve source annotations that extend beyond the image boundary.
            # MOT-style datasets may also use class -1 for ignored regions.
            if confidence not in (0.0, 1.0):
                raise ValueError(f"gt.txt line {line_number}: ground-truth conf must be 0 or 1")
            if class_id not in (-1, 1):
                raise ValueError(f"gt.txt line {line_number}: expected SoccerTrack MOT class 1 or ignore class -1")
            if not 0.0 <= visibility <= 1.0:
                raise ValueError(f"gt.txt line {line_number}: visibility must be in [0,1]")

            rows += 1
            frames.add(frame)
            track_ids.add(track_id)
            ignored += int(confidence == 0.0 or class_id == -1)

    if rows == 0:
        raise ValueError("gt.txt contains no annotation rows")

    return {
        "sequence": section.get("name", sequence_dir.name),
        "rows": rows,
        "annotated_frames": len(frames),
        "track_ids": len(track_ids),
        "ignored_rows_preserved": ignored,
        "seq_length": seq_length,
        "width": width,
        "height": height,
        "fps": fps,
        "status": "SCHEMA_VALIDATION_ONLY_NOT_TRACKING_SCORE",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sequence_dir", type=Path, help="Directory containing gt/gt.txt and seqinfo.ini")
    args = parser.parse_args()
    try:
        result = validate_sequence(args.sequence_dir)
    except (OSError, ValueError) as exc:
        parser.exit(2, f"INVALID: {exc}\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
