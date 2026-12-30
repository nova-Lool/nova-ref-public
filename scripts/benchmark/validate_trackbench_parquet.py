#!/usr/bin/env python3
"""Read-only validator for TrackBench SoccerTrack v2 boxes.parquet.

Requires optional pyarrow only for the CLI. No media is downloaded and no
annotations are modified. This is schema/metadata validation, not MOT scoring.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from collections import Counter
from numbers import Integral
from pathlib import Path
from typing import Iterable, Mapping

REQUIRED = {
    "sequence", "frame", "timestamp", "track_id", "x", "y", "w", "h",
    "state", "visibility", "class_name", "category", "ignore",
    "source_conf", "source_class",
}


def _strict_integer(value: object, field: str, row_number: int) -> int:
    """Accept integer scalars only; never truncate floats or coerce booleans."""
    if isinstance(value, bool) or not isinstance(value, Integral):
        raise ValueError(
            f"row {row_number}: {field} must be an integer (booleans and fractional values are invalid)"
        )
    return int(value)


def validate_rows(rows: Iterable[Mapping[str, object]]) -> dict[str, object]:
    total = 0
    per_sequence: Counter[str] = Counter()
    frames: dict[str, set[int]] = {}
    tracks: dict[str, set[int]] = {}
    ignored = 0
    null_visibility_rows = 0

    for index, row in enumerate(rows, start=1):
        missing = REQUIRED.difference(row)
        if missing:
            raise ValueError(f"row {index}: missing columns: {', '.join(sorted(missing))}")
        sequence = str(row["sequence"])
        if not sequence:
            raise ValueError(f"row {index}: empty sequence")
        frame = _strict_integer(row["frame"], "frame", index)
        track_id = _strict_integer(row["track_id"], "track_id", index)
        try:
            timestamp = float(row["timestamp"])
            x, y, width, height = (float(row[k]) for k in ("x", "y", "w", "h"))
            visibility_raw = row["visibility"]
            visibility = None if visibility_raw is None else float(visibility_raw)
            source_conf = float(row["source_conf"])
        except (TypeError, ValueError, OverflowError) as exc:
            raise ValueError(f"row {index}: invalid numeric field") from exc

        numeric = (timestamp, x, y, width, height, source_conf) + (() if visibility is None else (visibility,))
        if not all(math.isfinite(v) for v in numeric):
            raise ValueError(f"row {index}: non-finite numeric field")
        if frame < 0:
            raise ValueError(f"row {index}: TrackBench frame must be zero-indexed and non-negative")
        if track_id <= 0:
            raise ValueError(f"row {index}: track_id must be positive")
        if width <= 0 or height <= 0:
            raise ValueError(f"row {index}: box width and height must be positive")
        if timestamp < 0:
            raise ValueError(f"row {index}: timestamp must be non-negative")
        if visibility is None:
            null_visibility_rows += 1
        elif not 0.0 <= visibility <= 1.0:
            raise ValueError(f"row {index}: visibility must be in [0,1] or null")
        ignore = row["ignore"]
        if not isinstance(ignore, (bool, int)) or int(ignore) not in (0, 1):
            raise ValueError(f"row {index}: ignore must be boolean or 0/1")

        per_sequence[sequence] += 1
        frames.setdefault(sequence, set()).add(frame)
        tracks.setdefault(sequence, set()).add(track_id)
        ignored += int(bool(ignore))
        total += 1

    if total == 0:
        raise ValueError("Parquet contains no annotation rows")
    return {
        "rows": total,
        "sequences": {
            name: {
                "rows": per_sequence[name],
                "annotated_frames": len(frames[name]),
                "track_ids": len(tracks[name]),
                "min_frame": min(frames[name]),
                "max_frame": max(frames[name]),
            }
            for name in sorted(per_sequence)
        },
        "ignored_rows": ignored,
        "null_visibility_rows": null_visibility_rows,
        "status": "SCHEMA_VALIDATION_ONLY_NOT_TRACKING_SCORE",
    }


def inspect_parquet(path: Path) -> dict[str, object]:
    try:
        import pyarrow.parquet as pq
    except ImportError as exc:
        raise RuntimeError("Parquet inspection requires pyarrow; install it in the research environment only.") from exc

    if not path.is_file():
        raise FileNotFoundError(path)
    parquet = pq.ParquetFile(path)
    columns = set(parquet.schema_arrow.names)
    missing = REQUIRED.difference(columns)
    if missing:
        raise ValueError(f"Parquet schema missing columns: {', '.join(sorted(missing))}")
    table = parquet.read(columns=sorted(REQUIRED))
    result = validate_rows(table.to_pylist())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    result.update({
        "file": path.name,
        "bytes": path.stat().st_size,
        "sha256": digest,
        "parquet_row_groups": parquet.num_row_groups,
        "parquet_metadata_rows": parquet.metadata.num_rows,
        "schema_columns": sorted(columns),
    })
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parquet", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(inspect_parquet(args.parquet), indent=2, sort_keys=True))
    except (OSError, ValueError, RuntimeError) as exc:
        parser.exit(2, f"INVALID: {exc}\n")


if __name__ == "__main__":
    main()
