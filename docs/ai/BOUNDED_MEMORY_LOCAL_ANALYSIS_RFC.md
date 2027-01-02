# Bounded-Memory Local Video Analysis — Engineering RFC

Status: DESIGN ONLY — NOT IMPLEMENTED
Branch: feat/bounded-memory-local-analysis-design

## 1. Non-negotiable invariants

- The original video, decoded frames, crops, detections, tracks, and intermediate evidence remain in Android app-private storage.
- No remote media upload, remote inference, runtime model download, or media telemetry.
- Every accepted frame is tied to the source-video SHA-256, a monotonically increasing sequence, the decoder presentation timestamp (PTS), and a verified frame SHA-256.
- A partial scan is never represented as a completed scan.
- Generic COCO detections remain generic observations. They cannot trigger an offside, foul, handball, penalty, goal, DOGSO, violent-conduct, or ball-out verdict.
- No 500-frame limit may be raised until storage, recovery, memory, and coverage gates below pass.

## 2. Current verified bottlenecks

The current implementation has two independent 500-frame constraints:
- `localAnalysisJobStore.ts` caps persisted checkpoints at 500.
- `localObjectDetection.ts` caps decode batches and frame sequence values at 500.

The analysis screen decodes up to five 100-frame batches, constructs an in-memory frame array, then accumulates all inference results in `completed` and React state. Temporal tracking and candidate scanning consume the complete in-memory collection. The decode pipeline also resolves the complete checkpoint manifest on each active batch. These patterns are bounded by the present cap, but are not a safe foundation for arbitrarily long video.

The latest PR #98 prevents duplicate checkpoint snapshots from inflating the in-memory map. It does not remove the cap or make inference streaming.

## 3. Target architecture

### A. Durable job manifest (small, bounded metadata)
Store only job metadata and bounded references in the root manifest:
- schemaVersion, job/evidence IDs, source hash, duration and rotation;
- state, revision, created/updated timestamps;
- next decode sequence and next inference sequence;
- coarse-scan interval and coverage cursor;
- chunk index, chunk count, and aggregate integrity digest;
- explicit terminal/failure state.

Do not store an unbounded array of every checkpoint in one JSON file.

### B. Append-only checkpoint chunks
Persist checkpoint chunks of at most 32–64 frames each under the app-private job directory. Each chunk must:
- be written to a temporary file then atomically promoted;
- contain ordered sequence numbers and monotonic PTS values;
- record frame filenames and SHA-256 digests;
- carry a canonical chunk digest and schema version;
- be idempotent for an identical replay and fail closed on sequence/PTS/hash conflicts.

A manifest update happens only after the chunk is durable and re-read/validated. Orphan temp files and unreferenced chunks are recovered or cleaned deterministically.

### C. Incremental local inference
After each decoded chunk:
1. verify each frame file and digest;
2. run local inference one frame at a time;
3. append compact detection records to a separate bounded result chunk;
4. persist the next inference sequence only after the result chunk is durable;
5. release frame pixel buffers and JS references before requesting the next chunk.

Do not keep decoded image objects or all per-frame UI objects in React state. The UI should show progress, a small rolling preview, and a paged timeline loaded from local storage.

### D. Incremental temporal analysis
Maintain a compact, serializable tracker state between chunks. The state must include the last observations required for association, tracklet identifiers, and explicit gap/reset rules. Never join identities across a discontinuity merely because bounding boxes are close.

Candidate windows are persisted as bounded records and rescanned locally. Dense-rescan limits must be visible; any unscanned candidate makes the audit PARTIAL and blocks completeness claims.

### E. Recovery and lifecycle
On app start, enumerate non-terminal jobs. For each job:
- verify source hash and metadata before resume;
- validate the manifest and every referenced chunk;
- resume from the first sequence not durably committed;
- reject source replacement, corrupt chunks, sequence gaps, timestamp regression, or digest conflicts;
- treat a process death between chunk write and manifest update as an orphan-recovery case;
- preserve PAUSED jobs; cancellation transitions to CANCELLED and removes only that job's private data;
- use a single-writer lock and revision compare-and-swap for all manifest updates.

### F. Evidence retention
Keep only the evidence required by the user-facing local report and configured retention policy. Do not delete frames needed for report inspection or candidate re-analysis. If frame retention is reduced, retain the verified frame digest, timestamp, and an explicit unavailable-image status; never imply the frame can still be reopened.

## 4. Coverage policy

A coarse scan may adapt its sampling interval to duration, but it must publish:
- source duration and decoder PTS range;
- first/last observed PTS;
- largest temporal gap and number of gaps above the configured limit;
- decode failures, timestamp anomalies, and any skipped intervals;
- candidate windows found, rescanned, and left unscanned.

A successful decoder EOS means only that the configured sampling schedule reached EOS. It does not mean every video frame was analyzed or every incident was detected. The report must say "sampled temporal coverage" unless an exhaustive frame-by-frame pass is explicitly performed and audited.

## 5. Required test matrix before removing the 500-frame cap

### Unit and property tests
- chunk write/read round-trip and canonical digest stability;
- duplicate identical chunk replay is idempotent;
- changed source hash, PTS, sequence, or frame digest is rejected;
- missing, reordered, truncated, malformed, and corrupt chunks fail closed;
- manifest revision conflicts and concurrent writers;
- crash injection before write, after temp write, after promotion, and before manifest commit;
- bounded chunk and manifest sizes for synthetic long jobs.

### Android instrumentation
- MP4, MOV, WebM; H.264 and VP9 where supported;
- rotation metadata 0/90/180/270;
- long-duration synthetic fixture and real local sample;
- memory high-water mark remains within a documented device budget as duration grows;
- process kill/restart resumes at the exact next sequence without duplicate inference;
- pause/resume and cancel/cleanup;
- low-storage and permission-loss failures;
- corrupt/truncated video and decoder no-progress behavior;
- actual device tests across at least one low-memory and one mid-range Android handset.

### Quality gates
- no frame/evidence network access in static privacy guardrails;
- exact source and frame integrity checks;
- monotonic PTS and sequence;
- no unbounded React state or whole-video decoded-frame accumulation;
- report coverage is consistent with actual persisted scan intervals;
- all existing TypeScript, backend, Android, and privacy tests pass.

## 6. Staged implementation sequence

1. Introduce versioned chunked checkpoint storage alongside the current schema; add migration/read-only compatibility.
2. Change decoder API to return only the new batch during an active run; add one-time verified recovery hydration.
3. Add chunked detection-result storage and incremental inference with per-chunk commits.
4. Replace whole-array tracking with a serializable incremental tracker and bounded candidate-window queue.
5. Replace the all-frames UI with a paged local timeline and bounded preview cache.
6. Add crash-injection, memory-budget, long-video, and Android rotation tests.
7. Only after all gates pass, remove the 500-frame ceiling with a separately reviewed change.

## 7. Production approval

This RFC does not approve the current generic detector for referee decisions. The current decision model remains unvalidated and must abstain. Tracking benchmark results, synthetic tests, successful decoding, or model packaging do not establish referee-decision accuracy. Independent, licensed, incident-specific datasets and held-out evaluation are still required.
