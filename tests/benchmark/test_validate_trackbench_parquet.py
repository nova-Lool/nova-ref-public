from __future__ import annotations

import unittest

from scripts.benchmark.validate_trackbench_parquet import validate_rows


def row(**overrides):
    value = {
        "sequence": "118577",
        "frame": 0,
        "timestamp": 0.0,
        "track_id": 12,
        "x": -4.5,
        "y": 20.0,
        "w": 30.25,
        "h": 60.5,
        "state": "active",
        "visibility": 0.8,
        "class_name": "person",
        "category": "player",
        "ignore": False,
        "source_conf": 1.0,
        "source_class": 1,
    }
    value.update(overrides)
    return value


class TrackBenchParquetContractTests(unittest.TestCase):
    def test_accepts_zero_index_fractional_and_out_of_bounds_boxes(self):
        result = validate_rows([row()])
        self.assertEqual(result["rows"], 1)
        self.assertEqual(result["sequences"]["118577"]["min_frame"], 0)

    def test_counts_sequences_frames_tracks_and_ignored_rows(self):
        result = validate_rows([
            row(frame=0, track_id=12, ignore=False),
            row(frame=1, track_id=12, ignore=True),
            row(frame=1, track_id=13, ignore=False),
        ])
        sequence = result["sequences"]["118577"]
        self.assertEqual(sequence["rows"], 3)
        self.assertEqual(sequence["annotated_frames"], 2)
        self.assertEqual(sequence["track_ids"], 2)
        self.assertEqual(result["ignored_rows"], 1)

    def test_rejects_missing_required_columns(self):
        value = row()
        del value["visibility"]
        with self.assertRaisesRegex(ValueError, "missing columns"):
            validate_rows([value])

    def test_rejects_negative_frame(self):
        with self.assertRaisesRegex(ValueError, "zero-indexed"):
            validate_rows([row(frame=-1)])

    def test_rejects_non_finite_geometry(self):
        with self.assertRaisesRegex(ValueError, "non-finite"):
            validate_rows([row(x=float("nan"))])

    def test_rejects_invalid_box_dimensions(self):
        with self.assertRaisesRegex(ValueError, "width and height"):
            validate_rows([row(w=0)])

    def test_rejects_invalid_track_id(self):
        with self.assertRaisesRegex(ValueError, "track_id must be positive"):
            validate_rows([row(track_id=0)])

    def test_rejects_invalid_ignore_flag(self):
        with self.assertRaisesRegex(ValueError, "ignore must be boolean"):
            validate_rows([row(ignore=2)])

    def test_rejects_empty_dataset(self):
        with self.assertRaisesRegex(ValueError, "no annotation rows"):
            validate_rows([])

    def test_rejects_fractional_frame_instead_of_truncating(self):
        with self.assertRaisesRegex(ValueError, "frame must be an integer"):
            validate_rows([row(frame=1.5)])

    def test_rejects_fractional_track_id_instead_of_truncating(self):
        with self.assertRaisesRegex(ValueError, "track_id must be an integer"):
            validate_rows([row(track_id=12.5)])

    def test_rejects_boolean_frame_and_track_id(self):
        with self.assertRaisesRegex(ValueError, "frame must be an integer"):
            validate_rows([row(frame=True)])
        with self.assertRaisesRegex(ValueError, "track_id must be an integer"):
            validate_rows([row(track_id=False)])

    def test_accepts_null_visibility_and_reports_it(self):
        result = validate_rows([row(visibility=None)])
        self.assertEqual(result["rows"], 1)
        self.assertEqual(result["null_visibility_rows"], 1)


if __name__ == "__main__":
    unittest.main()
