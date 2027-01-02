#!/usr/bin/env python3
"""Offline integrity and split gate for a small, locally held football MOT benchmark.

This tool never downloads data, contacts a service, or reads NOVA REF user media.
It validates a caller-supplied manifest and verifies each listed local file.
It is not a tracker, detector, or referee-decision evaluator.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path, PurePosixPath
from typing import Any

SHA256 = re.compile(r"^(?:[0-9a-f]{40}|[0-9a-f]{64})$")
SPLITS = {"TRAIN", "VALIDATION", "TEST"}


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def validate_manifest(manifest: Any, root: Path) -> dict[str, Any]:
    _require(isinstance(manifest, dict), "manifest must be a JSON object")
    _require(manifest.get("schemaVersion") == 1, "unsupported schemaVersion")
    _require(manifest.get("datasetId") == "soccertrack-v2", "unexpected datasetId")
    _require(manifest.get("license") == "CC-BY-4.0", "dataset license must be explicitly recorded as CC-BY-4.0")
    revision = manifest.get("datasetRevision")
    _require(isinstance(revision, str) and SHA256.fullmatch(revision) is not None,
             "datasetRevision must be an immutable 40- or 64-character commit SHA")
    _require(len(revision) in (40, 64), "datasetRevision must be a full immutable commit SHA")

    splits = manifest.get("officialSplits")
    _require(isinstance(splits, dict), "officialSplits is required")
    normalized: dict[str, set[str]] = {}
    for split in SPLITS:
        values = splits.get(split.lower())
        _require(isinstance(values, list) and values, f"officialSplits.{split.lower()} must be a non-empty list")
        _require(all(isinstance(v, str) and v.strip() for v in values),
                 f"officialSplits.{split.lower()} contains an invalid match ID")
        _require(len(values) == len(set(values)), f"officialSplits.{split.lower()} contains duplicate match IDs")
        normalized[split] = set(values)
    _require(not (normalized["TRAIN"] & normalized["VALIDATION"]
                  or normalized["TRAIN"] & normalized["TEST"]
                  or normalized["VALIDATION"] & normalized["TEST"]),
             "official match split leakage detected")

    entries = manifest.get("files")
    _require(isinstance(entries, list) and entries, "files must be a non-empty list")
    seen_paths: set[str] = set()
    verified = 0
    total_bytes = 0
    by_role: dict[str, int] = {}
    root = root.resolve()

    for index, entry in enumerate(entries, start=1):
        _require(isinstance(entry, dict), f"files[{index}] must be an object")
        relative = entry.get("path")
        _require(isinstance(relative, str) and relative.strip(), f"files[{index}].path is required")
        posix = PurePosixPath(relative)
        _require(not posix.is_absolute() and ".." not in posix.parts,
                 f"files[{index}].path must stay inside the supplied dataset root")
        _require(relative not in seen_paths, f"duplicate file path: {relative}")
        seen_paths.add(relative)

        match_id = entry.get("matchId")
        split = entry.get("split")
        role = entry.get("role")
        _require(isinstance(match_id, str) and match_id.strip(), f"files[{index}].matchId is required")
        _require(split in {"TRAIN", "VALIDATION", "TEST"}, f"files[{index}].split is invalid")
        _require(role in {"MOT_GT", "SEQINFO", "VIDEO"}, f"files[{index}].role is invalid")
        _require(match_id in normalized[split], f"match {match_id} is not listed in official {split} split")

        expected_bytes = entry.get("bytes")
        expected_hash = entry.get("sha256")
        _require(isinstance(expected_bytes, int) and not isinstance(expected_bytes, bool) and expected_bytes > 0,
                 f"files[{index}].bytes must be a positive integer")
        _require(isinstance(expected_hash, str) and SHA256.fullmatch(expected_hash) is not None,
                 f"files[{index}].sha256 must be a lowercase SHA-256")

        target = (root / Path(*posix.parts)).resolve()
        _require(target == root or root in target.parents, f"files[{index}].path escapes dataset root")
        _require(target.is_file(), f"missing local file: {relative}")
        actual_bytes = target.stat().st_size
        _require(actual_bytes == expected_bytes,
                 f"size mismatch for {relative}: expected {expected_bytes}, got {actual_bytes}")
        digest = hashlib.sha256()
        with target.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        actual_hash = digest.hexdigest()
        _require(actual_hash == expected_hash, f"SHA-256 mismatch for {relative}")
        verified += 1
        total_bytes += actual_bytes
        by_role[role] = by_role.get(role, 0) + 1

    return {
        "status": "LOCAL_FILES_AND_MATCH_SPLITS_VERIFIED",
        "datasetId": manifest["datasetId"],
        "datasetRevision": revision,
        "license": manifest["license"],
        "verifiedFiles": verified,
        "verifiedBytes": total_bytes,
        "filesByRole": dict(sorted(by_role.items())),
        "refereeDecisionValidation": "NOT_SUPPORTED_BY_MOT_DATA",
        "networkAccess": "NONE",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--root", required=True, type=Path)
    args = parser.parse_args()
    try:
        manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
        result = validate_manifest(manifest, args.root)
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        parser.exit(2, f"INVALID: {exc}\n")
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
