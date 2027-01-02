import { Directory, File, Paths } from 'expo-file-system';
import {
  createIncrementalTrackerState,
  validateState,
} from '../vision/incrementalTemporalTracker.mjs';

const ROOT = 'nova-ref-incremental-tracker';
type TrackerState = ReturnType<typeof createIncrementalTrackerState>;
type Snapshot = {
  schemaVersion: 1;
  jobId: string;
  revision: number;
  sourceVideoSha256: string;
  previousSnapshotSha256: string | null;
  state: TrackerState;
};

function validateJobId(id: string) {
  if (!/^job-case-[a-z0-9-]+$/.test(id)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
}
function validateHash(hash: string) {
  if (!/^[a-fA-F0-9]{64}$/.test(hash)) throw new Error('INVALID_SHA256');
}
function folder(jobId: string) {
  validateJobId(jobId);
  return new Directory(new Directory(Paths.document, ROOT), jobId);
}
function snapshotFile(jobId: string, revision: number) {
  return new File(folder(jobId), `tracker-rev-${String(revision).padStart(8, '0')}.json`);
}
async function readSnapshot(jobId: string, revision: number, previous: string | null, sourceHash: string) {
  const file = snapshotFile(jobId, revision);
  if (!file.exists) throw new Error('LOCAL_TRACKER_SNAPSHOT_MISSING');
  const snapshot = JSON.parse(await file.text()) as Snapshot;
  if (snapshot.schemaVersion !== 1 || snapshot.jobId !== jobId ||
      snapshot.revision !== revision ||
      snapshot.sourceVideoSha256.toLowerCase() !== sourceHash.toLowerCase() ||
      snapshot.previousSnapshotSha256 !== previous) throw new Error('LOCAL_TRACKER_SNAPSHOT_CORRUPT');
  validateState(snapshot.state);
  return { snapshot, digest: (await file.digest('SHA-256')).toLowerCase() };
}
async function latest(jobId: string, sourceHash: string) {
  const dir = folder(jobId);
  if (!dir.exists) return null;
  const files = dir.list().filter((entry): entry is File =>
    entry instanceof File && /^tracker-rev-\\d{8}\\.json$/.test(entry.name),
  ).sort((a, b) => a.name.localeCompare(b.name));
  let previous: string | null = null;
  let last: { snapshot: Snapshot; digest: string } | null = null;
  for (let index = 0; index < files.length; index += 1) {
    const revision = index + 1;
    const current = await readSnapshot(jobId, revision, previous, sourceHash);
    previous = current.digest;
    last = current;
  }
  return last;
}

export async function loadLocalIncrementalTrackerState(input: {
  jobId: string;
  sourceVideoSha256: string;
}): Promise<TrackerState> {
  validateHash(input.sourceVideoSha256);
  const current = await latest(input.jobId, input.sourceVideoSha256);
  return current?.snapshot.state ?? createIncrementalTrackerState();
}

export async function saveLocalIncrementalTrackerState(input: {
  jobId: string;
  sourceVideoSha256: string;
  state: TrackerState;
}): Promise<{ revision: number; lastSequence: number; sha256: string }> {
  validateHash(input.sourceVideoSha256);
  validateState(input.state);
  const current = await latest(input.jobId, input.sourceVideoSha256);
  if (current && input.state.lastSequence < current.snapshot.state.lastSequence) {
    throw new Error('LOCAL_TRACKER_SEQUENCE_REGRESSION');
  }
  if (current && input.state.lastSequence === current.snapshot.state.lastSequence) {
    return {
      revision: current.snapshot.revision,
      lastSequence: current.snapshot.state.lastSequence,
      sha256: current.digest,
    };
  }
  const revision = (current?.snapshot.revision ?? 0) + 1;
  const snapshot: Snapshot = {
    schemaVersion: 1,
    jobId: input.jobId,
    revision,
    sourceVideoSha256: input.sourceVideoSha256.toLowerCase(),
    previousSnapshotSha256: current?.digest ?? null,
    state: input.state,
  };
  const destination = snapshotFile(input.jobId, revision);
  if (destination.exists) throw new Error('LOCAL_TRACKER_SNAPSHOT_ALREADY_EXISTS');
  const temp = new File(destination.parentDirectory, `${destination.name}.tmp`);
  if (temp.exists) temp.delete();
  temp.create();
  await temp.write(JSON.stringify(snapshot));
  const digest = (await temp.digest('SHA-256')).toLowerCase();
  validateHash(digest);
  temp.move(destination);
  if (!destination.exists || (await destination.digest('SHA-256')).toLowerCase() !== digest) {
    throw new Error('LOCAL_TRACKER_ATOMIC_PROMOTION_FAILED');
  }
  return { revision, lastSequence: input.state.lastSequence, sha256: digest };
}

export async function verifyLocalIncrementalTrackerState(input: {
  jobId: string;
  sourceVideoSha256: string;
}): Promise<boolean> {
  validateHash(input.sourceVideoSha256);
  const current = await latest(input.jobId, input.sourceVideoSha256);
  return current !== null;
}

export function deleteLocalIncrementalTrackerState(jobId: string): void {
  const dir = folder(jobId);
  if (dir.exists) dir.delete();
}
