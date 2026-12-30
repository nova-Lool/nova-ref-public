# SoccerTrack v2 — Dataset Rights, Version and Schema Audit

**Audit date:** 2026-12-29  
**Decision:** CONDITIONAL COMPONENT-BENCHMARK CANDIDATE; NOT APPROVED FOR DOWNLOAD OR PRODUCTION INTEGRATION YET.  
**No media downloaded. No user evidence used.**

## 1. Primary-source findings

Primary Hugging Face dataset card:
https://huggingface.co/datasets/atomscott/soccertrack-v2

Primary project and documentation:
- https://github.com/AtomScott/SoccerTrack-v2
- https://atomscott.github.io/SoccerTrack-v2/
- https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE
- https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA

Verified from the live dataset card on 2026-12-29:
- Dataset card declares `cc-by-4.0`.
- Current release is `v1.2` (tag `v1.2`); older tags `v1.1` and `v1.0` remain available.
- Dataset page explicitly requires the user to agree to share Hugging Face account information to access dataset files. Repository is publicly visible, but files are gated behind acceptance of those conditions.
- Total listed dataset size: 145 GB. Do not download the full dataset for this project.
- Contents: 10 university-level matches (934 minutes), 20 panoramic half-match videos, GSR JSON, BAS events, auxiliary ball tracks, curated MOT subset, and raw calibration/provider exports.
- v1.2 states frame-alignment corrections: GSR frame k corresponds to video frame k; BAS events carry frame and millisecond position relative to the first decoded frame of each half. Synchronization of match 132877 was corrected compared with v1.1.
- Official match-level split:
  - train: 117092, 118575, 118576, 118577, 118578, 128058
  - validation: 117093, 132877
  - test: 128057, 132831
- MOT subset is curated for the SoccerTrack Challenge and consists of paired 4-minute clips, not the full 934-minute match videos.
- GSR provides pitch coordinates, jersey-based identifiers, roles, team side, and persistent track IDs.
- BAS provides 12 event classes and timestamps/frames.
- Important annotation caveat: `ball/` tracks are reconstructed from event anchors and interpolated with straight constant-speed segments; they are not independent per-frame measured ground truth. Positions are clamped to the pitch rectangle in matches 132831 and 132877. Do not use these interpolated values as independent ball-localization truth or contact-time ground truth.

## 2. Rights and access decision

The upstream project separates:
- source code: MIT (repository LICENSE);
- videos and GSR/BAS/MOT dataset: CC BY 4.0 (LICENSE-DATA).

The dataset license permits sharing/adaptation, including commercial use, subject to attribution and indication of changes. Preserve:
- dataset title and creator attribution;
- source URL and CC BY 4.0 license link;
- notice of modifications;
- relevant paper citation when publishing research results.

However, Hugging Face currently requires an authenticated acceptance step and agreement to share account information before files are accessible. NOVA REF must not accept those conditions or access gated files without the account holder's explicit authorization. Do not bypass the gate through mirrors or alternate endpoints. This audit does not accept any terms on the user's behalf.

## 3. Suitability by task

| Component | Dataset suitability | Permitted benchmark interpretation |
|---|---|---|
| MOT player tracking | Useful curated benchmark subset | Tracking metrics on the official match-level split only |
| GSR / pitch coordinates | Useful full-pitch panoramic research labels | Component-level player-to-pitch mapping; substantial camera-domain gap |
| BAS | Useful action spotting labels for listed classes | Event spotting only; not referee adjudication |
| Ball localization | Auxiliary track is interpolated from event anchors | Do not treat as independent per-frame ball ground truth |
| Offside | Insufficient | No adjudicated offside outcomes, no reliable broadcast-camera generalization evidence |
| Fouls / handball / penalties / DOGSO | Insufficient | No referee decision labels or adjudicated legal outcomes |

## 4. Domain and statistical limitations

- Only 10 university-level amateur matches are represented.
- All are full-pitch panoramic recordings; typical user clips may be broadcast close-ups, panned cameras, replays, cropped phone clips, or variable-angle footage.
- Match-level sample size is small. Thousands of frames do not equal thousands of independent matches.
- Do not randomly split frames from the same match across train/validation/test.
- Preserve the official match-level split; report per-match results and uncertainty.
- A good result on this dataset cannot establish accuracy on professional competitions, broadcast clips, or any referee-decision class.

## 5. Safe next step — metadata-first, no media

Before any file access:
1. Obtain explicit user authorization for the Hugging Face access-condition acceptance step, if the dataset remains gated.
2. Pin the upstream code repository commit and dataset revision/tag `v1.2` immutably.
3. Inspect the dataset file manifest and sizes without downloading media.
4. Select only the smallest MOT 4-minute subset needed for a first parser/benchmark proof, subject to the access gate and license attribution.
5. Verify checksums, frame counts, FPS, resolution, annotation schema, and video-to-annotation frame alignment for the selected files.
6. Keep media outside the NOVA REF app repository; never bundle the dataset in the APK.
7. Build offline parsers and evaluation reports for MOT/GSR/BAS separately.
8. Exclude interpolated `ball/` trajectories from ground-truth accuracy metrics.
9. Do not use user-uploaded NOVA REF clips as training data or send them to any service.
10. Do not change the referee decision gate.

## 6. Acceptance checklist for any future benchmark

- [ ] Explicit authorization for gated HF account-information sharing conditions.
- [ ] Immutable code commit SHA and dataset revision v1.2 resolved.
- [ ] File manifest and sizes recorded.
- [ ] CC BY 4.0 attribution/notice added.
- [ ] Smallest required subset selected; no full 145 GB download.
- [ ] SHA-256 checksums and frame metadata verified.
- [ ] Official match-disjoint split retained.
- [ ] GSR/BAS/MOT parsers tested against source schema.
- [ ] Ball interpolation explicitly excluded from independent ground truth.
- [ ] Offline/no-network benchmark test passes.
- [ ] Results reported per task and per match; no referee-accuracy claims.

## 7. Final status

**CONDITIONAL — DO NOT DOWNLOAD YET.**

The dataset is a promising rights-permissive engineering benchmark, but the current HF file-access gate requires an explicit acceptance decision. The next technically safe action is to pin and inspect metadata, then request authorization before any gated file access. No model is admitted and no referee verdict is enabled.

## 8. User-confirmed Hugging Face access update — 2026-12-29

The account holder reports that the live Hugging Face dataset page now displays: **“You have been granted access to this dataset”** and the v1.2 dataset card/file sections are visible. This satisfies the previously pending user-side access-condition step; do not continue to describe the access gate as pending for this account.

This confirmation is not a file-manifest or checksum audit. No dataset payload has been downloaded by this repository workflow, and no authenticated Hugging Face transfer is available through the connected GitHub tools. Next safe action is metadata-only: pin the upstream code commit and v1.2 dataset revision, inspect exact file names/sizes and choose the smallest MOT subset, then obtain and verify checksums/frame metadata before any limited authorized download. Never download all 145 GB. Keep the data outside the app repository and preserve CC BY 4.0 attribution. Do not use `ball/` interpolations as independent ground truth. No referee-verdict scope changes.

**Updated status:** HF access confirmed by account holder; dataset manifest/checksum audit and any subset download remain NOT DONE.

## 9. TrackBench repackage metadata audit — 2026-12-30

A separate public TrackBench repackage was inspected at:
https://huggingface.co/datasets/trackbench/soccertrack_v2

The repackage README claims that source annotations are unchanged in value and only the container changed to Parquet. It describes:
- `annotations/boxes.parquet`: per-box labels, including sequence, zero-based frame, timestamp, track ID, pixel-space x/y/w/h, state, visibility, ignore, and source_conf/source_class fields.
- `sequences.parquet`, `splits.parquet`, and `videos/index.parquet`.
- Videos are claimed to be byte-for-byte copies of the originals.
- MOT is the only task represented by this repackage; it does not provide referee adjudication.

### Metadata observed
- README count: 10 sequences, 59,842 frames, 1,316,524 boxes, 220 tracks.
- Dataset viewer separately displays 1,316,554 rows. This is a 30-row discrepancy and remains unexplained; do not choose either count as independently verified.
- File metadata observed for `annotations/boxes.parquet`: 11.6 MB; SHA-256 `f03e028fa0458e9119250589c8442e95a0fccdaf50951cffa09fc19da8c3b6ce`.
- File metadata observed for `videos/index.parquet`: 4.94 KB; SHA-256 `852e949e427322987975328480681a435ec07d57640246854b3f0615dee7fa8b`.
- The visible TrackBench revision identifier was short hash `0cc75b4`; its full immutable commit SHA was not resolved during this audit.
- The smallest video shown in the file listing was `118577.mp4`, approximately 270 MB. This is only a preliminary candidate, not proof that its annotation subset is the smallest or that the source-to-repackage mapping is correct.

### Schema compatibility findings
- Upstream SoccerTrack MOT documentation describes 1-indexed MOTChallenge frame numbers and class `1=person`, `-1=ignored`.
- TrackBench explicitly documents zero-indexed frames and says boxes may be fractional or extend beyond image boundaries.
- Therefore a direct comparison requires an explicit frame-index conversion test and preservation of ignored/out-of-frame rows. A parser that rejects these valid source semantics would silently bias the benchmark.
- The repository validator is only a legacy MOTChallenge text/seqinfo parser; it is not yet a TrackBench Parquet reader or a source-to-repackage parity checker.

### Current verification boundary
- No Parquet payload was downloaded or read.
- No actual video was downloaded or decoded for dataset parity.
- No row-by-row source-to-repackage comparison, annotation count reconciliation, checksum verification against the video index, or tracking benchmark was run.
- The README's byte-for-byte and unchanged-annotations statements remain maintainer claims, not independently proven facts.
- TrackBench's CC BY 4.0 declaration and upstream data-license statement were observed, but attribution and provenance still need to be preserved in any benchmark output.

**Decision:** TrackBench is a metadata-inspected candidate only. Do not integrate or train from it until the full immutable revision, row-count discrepancy, actual Parquet schema/rows, frame-index mapping, video hashes, and source parity have been verified. Keep it separate from user-uploaded evidence and do not use it to validate referee decisions.

## 10. Android local vision/decoder CI evidence — 2026-12-30

Workflow run: https://github.com/nova-Lool/nova-ref-public/actions/runs/52628425853  
Run ID: `52628425853`; tested commit: `f7dd2fed155595ef3620af709529ab817acbc1dc`.  
Artifact: `nova-ref-local-decoder-instrumentation` (artifact ID `18191252933`), archive SHA-256 reported by GitHub: `49cb98212960f3abb235774131627618035e8eac90b622ad72aed4593a69c4e0`.

The completed Android job reports success for all workflow steps, including local fixture generation, instrumentation setup, pinned offline-model installation, MediaPipe x86_64 APK packaging verification, emulator KVM setup, instrumentation execution, and report upload.

The downloaded Gradle HTML report was inspected:
- Total: 10 tests, 0 failures, 0 skipped; 100% success.
- 9 decoder tests: MP4, MOV, WebM, presentation-timestamp seeking/resume, long-batch memory bound, cancellation-scoped frame-directory cleanup, partial-output cleanup after decode failure, and rotation metadata at 90/180/270 degrees.
- 1 runtime smoke test: packaged model executes on a synthetic bitmap.
- Device reported by the report: `emulator-5554 - 15` (Android 15 emulator).
- Reported total duration: 3.532 seconds.

### Interpretation and limits

This is verified CI evidence for the decoder pipeline and a basic packaged-model runtime smoke test on an Android emulator. It is **not** a football perception benchmark: no real match frames, player/ball ground-truth comparison, camera calibration score, tracking metric, event-spotting score, or referee-decision validation was included. It does not establish performance on a physical Android phone.

### Next benchmark gate

Before model integration or any referee verdict change:
1. Resolve and pin immutable source and dataset revisions for an authorized, minimal SoccerTrack MOT subset.
2. Read the actual annotation payload and reconcile TrackBench's reported row-count discrepancy.
3. Verify frame-index mapping, per-sequence frame counts/FPS/resolution, and actual video checksums against metadata.
4. Run a reproducible offline player-tracking baseline on the official match-disjoint split; report per-match metrics and failures.
5. Keep ball interpolation out of independent ground truth and do not infer referee outcomes from MOT/GSR/BAS labels.
6. Preserve all user-video processing on-device; use only separately authorized public benchmark data for research.

**Updated status:** Android emulator decoder/runtime smoke CI passed (10/10). Real-football perception benchmark and physical-device validation remain NOT DONE. No referee model is approved.


## 11. TrackBench live schema cross-check — 2026-12-30

The live public dataset card was rechecked at https://huggingface.co/datasets/trackbench/soccertrack_v2.

Observed card metadata:
- It still reports 10 sequences, 59,842 frames, 1,316,524 boxes, and 220 tracks.
- The viewer separately reports 1,316,554 rows; the 30-row discrepancy remains unresolved.
- The displayed schema types include `frame: int32`, `track_id: int32`, `timestamp/x/y/w/h: float64`, `visibility: float32`, and `ignore: bool`.
- The card explicitly says `visibility` may be empty when the source has no value. The validator now preserves and counts null visibility instead of rejecting it.
- The card confirms frame indexes start at zero; boxes may be fractional and extend beyond image bounds; track IDs are unique within each sequence.
- The live page still claims the videos are byte-for-byte originals and annotations unchanged in value, but those claims have not been independently verified against source payloads.

Validator hardening performed on a separate branch:
- Reject fractional or boolean `frame` and `track_id` values rather than truncating/coercing them.
- Accept null `visibility` and report its count.
- Regression tests cover these cases.

**Verification boundary:** this remains a live-card metadata cross-check. No Parquet payload or video was downloaded/read; no payload SHA-256, Parquet row-count reconciliation, frame-to-video decode alignment, or tracking metric has been independently measured. The 30-row discrepancy remains a blocking issue for benchmark admission. No referee-verdict scope changes.
