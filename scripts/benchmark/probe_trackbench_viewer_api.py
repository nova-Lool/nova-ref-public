#!/usr/bin/env python3
"""Read-only, bounded probe of the Hugging Face datasets-server for TrackBench.

This script requests only split/size metadata and at most two 5-row samples per
split. It never downloads Parquet files or videos. Its purpose is to reconcile
the dataset-card box count with the viewer's row count and confirm the live
row schema/index convention; it is not a payload-integrity or MOT benchmark.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

DATASET = "trackbench/soccertrack_v2"
BASE = "https://datasets-server.huggingface.co"
SAMPLE_SIZE = 5
TIMEOUT_SECONDS = 30


def get_json(path: str, params: dict[str, str]) -> dict[str, Any]:
    url = f"{BASE}/{path}?{urllib.parse.urlencode(params)}"
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "NOVA-REF-TrackBench-metadata-audit/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"datasets-server {path} request failed: {exc}") from exc
    if not isinstance(payload, dict):
        raise RuntimeError(f"datasets-server {path} returned a non-object response")
    return payload


def discover_splits() -> list[dict[str, str]]:
    payload = get_json("splits", {"dataset": DATASET})
    raw = payload.get("splits")
    if not isinstance(raw, list) or not raw:
        raise RuntimeError("No dataset splits were returned by the viewer API")
    splits: list[dict[str, str]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        config, split = item.get("config"), item.get("split")
        if isinstance(config, str) and isinstance(split, str):
            splits.append({"config": config, "split": split})
    if not splits:
        raise RuntimeError("Viewer split metadata did not contain config/split names")
    return splits


def inspect_split(config: str, split: str) -> dict[str, Any]:
    common = {"dataset": DATASET, "config": config, "split": split}
    size_payload = get_json("size", common)
    size = size_payload.get("size")
    if not isinstance(size, dict):
        raise RuntimeError(
            f"No size metadata for {config}/{split}; response keys={sorted(size_payload.keys())}"
        )

    # The live datasets-server response may scope /size to one config,
    # yielding size={config, splits:[{split, num_examples, ...}]}. Also
    # tolerate the multi-config envelope and a direct count for API variants.
    reported_count = size.get("num_examples")
    if type(reported_count) is not int:
        split_items = size.get("splits")
        if isinstance(split_items, list):
            for split_item in split_items:
                if (
                    isinstance(split_item, dict)
                    and split_item.get("split") == split
                    and type(split_item.get("num_examples")) is int
                ):
                    reported_count = split_item["num_examples"]
                    break
    if type(reported_count) is not int:
        configs = size.get("configs")
        if isinstance(configs, list):
            for config_item in configs:
                if not isinstance(config_item, dict) or config_item.get("config") != config:
                    continue
                split_items = config_item.get("splits")
                if isinstance(split_items, list):
                    for split_item in split_items:
                        if (
                            isinstance(split_item, dict)
                            and split_item.get("split") == split
                            and type(split_item.get("num_examples")) is int
                        ):
                            reported_count = split_item["num_examples"]
                            break
                break
    if type(reported_count) is not int:
        raise RuntimeError(
            f"Viewer did not provide an exact num_examples for {config}/{split}; "
            f"size keys={sorted(size.keys())}"
        )

    first = get_json("rows", {**common, "offset": "0", "length": str(SAMPLE_SIZE)})
    last_offset = max(0, reported_count - SAMPLE_SIZE)
    last = get_json(
        "rows",
        {**common, "offset": str(last_offset), "length": str(SAMPLE_SIZE)},
    )
    first_rows = first.get("rows", [])
    last_rows = last.get("rows", [])
    if not isinstance(first_rows, list) or not isinstance(last_rows, list):
        raise RuntimeError(f"Malformed row sample for {config}/{split}")

    def summarize(rows: list[Any]) -> list[dict[str, Any]]:
        result = []
        for item in rows:
            if not isinstance(item, dict) or not isinstance(item.get("row"), dict):
                raise RuntimeError("Malformed row item in viewer response")
            row = item["row"]
            result.append({
                "row_idx": item.get("row_idx"),
                "sequence": row.get("sequence"),
                "frame": row.get("frame"),
                "track_id": row.get("track_id"),
                "timestamp": row.get("timestamp"),
                "visibility": row.get("visibility"),
                "columns": sorted(row.keys()),
            })
        return result

    first_total = first.get("num_rows_total")
    last_total = last.get("num_rows_total")
    if first_total != reported_count or last_total != reported_count:
        raise RuntimeError(
            f"Viewer count disagreement inside API for {config}/{split}: "
            f"size={reported_count}, first_rows={first_total}, last_rows={last_total}"
        )

    return {
        "config": config,
        "split": split,
        "num_examples_from_size": reported_count,
        "num_bytes": size.get("num_bytes"),
        "first_sample": summarize(first_rows),
        "last_sample": summarize(last_rows),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expected-card-rows", type=int, default=1_316_524)
    parser.add_argument("--expected-viewer-rows", type=int, default=1_316_554)
    args = parser.parse_args()

    try:
        splits = discover_splits()
        results = [inspect_split(item["config"], item["split"]) for item in splits]
    except RuntimeError as exc:
        print(json.dumps({"status": "API_UNAVAILABLE_OR_INCONSISTENT", "error": str(exc)}, indent=2))
        return 2

    total = sum(item["num_examples_from_size"] for item in results)
    report = {
        "dataset": DATASET,
        "status": "METADATA_ONLY_NO_PAYLOAD_DOWNLOADED",
        "split_count": len(results),
        "splits": results,
        "viewer_total_rows": total,
        "dataset_card_expected_rows": args.expected_card_rows,
        "viewer_page_expected_rows": args.expected_viewer_rows,
        "delta_vs_card": total - args.expected_card_rows,
        "delta_vs_viewer": total - args.expected_viewer_rows,
        "matches_dataset_card_count": total == args.expected_card_rows,
        "matches_previous_viewer_count": total == args.expected_viewer_rows,
        "matches_either_reference_count": total in (args.expected_card_rows, args.expected_viewer_rows),
        "limitations": [
            "No Parquet payload or video was downloaded.",
            "Metadata row counts do not prove source-to-repackage annotation parity.",
            "Five-row boundary samples do not validate every row or video frame alignment.",
            "This is not a tracking metric or referee-decision benchmark.",
        ],
    }
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
