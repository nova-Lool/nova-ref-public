#!/usr/bin/env python3
"""Offline, dependency-free validator for YOLO football detection datasets.

This tool reads only a caller-provided local directory. It performs no network
requests and never copies or uploads image/annotation content.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
DEFAULT_CLASSES = {0: "ball", 1: "player", 2: "referee"}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate(root: Path, class_map: dict[int, str] | None = None) -> dict:
    classes = class_map or DEFAULT_CLASSES
    errors: list[str] = []
    warnings: list[str] = []
    split_stats: dict[str, dict] = {}
    seen_hashes: dict[str, str] = {}
    all_hashes: dict[str, list[str]] = defaultdict(list)

    for split in ("train", "val", "test"):
        image_dir = root / "images" / split
        label_dir = root / "labels" / split
        if not image_dir.exists() and not label_dir.exists():
            continue
        if not image_dir.is_dir() or not label_dir.is_dir():
            errors.append(f"{split}: expected both images/{split} and labels/{split}")
            continue

        images = sorted(p for p in image_dir.iterdir()
                        if p.is_file() and p.suffix.lower() in IMAGE_SUFFIXES)
        labels_by_stem = {p.stem: p for p in label_dir.glob("*.txt") if p.is_file()}
        image_stems = {p.stem for p in images}
        for stem in sorted(image_stems - set(labels_by_stem)):
            errors.append(f"{split}: missing annotation for image stem {stem}")
        for stem in sorted(set(labels_by_stem) - image_stems):
            errors.append(f"{split}: annotation has no matching image stem {stem}")

        counts: Counter[str] = Counter()
        box_count = 0
        for image in images:
            digest = sha256_file(image)
            all_hashes[digest].append(f"{split}/{image.name}")
            if digest in seen_hashes and seen_hashes[digest] != split:
                errors.append(
                    f"exact duplicate image crosses splits: {seen_hashes[digest]} and {split}/{image.name}"
                )
            else:
                seen_hashes[digest] = split

            label = labels_by_stem.get(image.stem)
            if label is None:
                continue
            try:
                lines = label.read_text(encoding="utf-8").splitlines()
            except (OSError, UnicodeError) as exc:
                errors.append(f"{split}/{label.name}: cannot read UTF-8 annotation ({exc})")
                continue
            for line_no, raw in enumerate(lines, 1):
                line = raw.strip()
                if not line:
                    continue
                parts = line.split()
                if len(parts) != 5:
                    errors.append(f"{split}/{label.name}:{line_no}: expected class_id xc yc w h")
                    continue
                try:
                    class_value = float(parts[0])
                    coords = [float(v) for v in parts[1:]]
                except ValueError:
                    errors.append(f"{split}/{label.name}:{line_no}: non-numeric value")
                    continue
                if not math.isfinite(class_value) or not class_value.is_integer():
                    errors.append(f"{split}/{label.name}:{line_no}: class_id must be an integer")
                    continue
                class_id = int(class_value)
                if class_id not in classes:
                    errors.append(f"{split}/{label.name}:{line_no}: unknown class_id {class_id}")
                    continue
                if not all(math.isfinite(v) for v in coords):
                    errors.append(f"{split}/{label.name}:{line_no}: coordinates must be finite")
                    continue
                xc, yc, width, height = coords
                if not (0.0 <= xc <= 1.0 and 0.0 <= yc <= 1.0
                        and 0.0 < width <= 1.0 and 0.0 < height <= 1.0):
                    errors.append(f"{split}/{label.name}:{line_no}: normalized xywh outside valid range")
                    continue
                if xc - width / 2 < -1e-6 or xc + width / 2 > 1 + 1e-6 or yc - height / 2 < -1e-6 or yc + height / 2 > 1 + 1e-6:
                    errors.append(f"{split}/{label.name}:{line_no}: bounding box extends outside image")
                    continue
                counts[classes[class_id]] += 1
                box_count += 1

        split_stats[split] = {
            "images": len(images),
            "annotation_files": len(labels_by_stem),
            "boxes": box_count,
            "class_boxes": dict(sorted(counts.items())),
        }

    if not split_stats:
        errors.append("no train/val/test image+label splits found")
    if "train" not in split_stats or "val" not in split_stats:
        errors.append("both train and val splits are required")
    warnings.append("Exact duplicate detection is byte-based; resized/re-encoded near-duplicates are not detected.")
    warnings.append("This validator cannot establish match/source separation. Supply a rights-cleared, match-grouped manifest and hold out entire matches.")
    warnings.append("Passing structural validation does not establish dataset ownership, commercial rights, model accuracy, or referee-decision capability.")

    return {
        "schema": "nova-ref-football-dataset-validation-v1",
        "root_name": root.name,
        "status": "PASS" if not errors else "FAIL",
        "splits": split_stats,
        "unique_image_hashes": len(all_hashes),
        "cross_split_exact_duplicate_groups": sum(1 for locations in all_hashes.values() if len(set(x.split("/", 1)[0] for x in locations)) > 1),
        "errors": errors,
        "warnings": warnings,
        "network_access": "none",
        "media_upload": "none",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset_root", type=Path, help="Local dataset root containing images/{train,val} and labels/{train,val}")
    parser.add_argument("--output", type=Path, help="Optional local JSON report path")
    args = parser.parse_args()
    result = validate(args.dataset_root)
    rendered = json.dumps(result, indent=2, ensure_ascii=False)
    if args.output:
        args.output.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
