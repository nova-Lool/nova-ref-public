import { Directory, File, Paths } from 'expo-file-system';

const ROOT_NAME = 'nova-ref-analysis-chunks';
const SCHEMA_VERSION = 1 as const;
export const LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE = 32;

export type ChunkedLocalCheckpoint = {
  sequence: number;
  timestampMs: number;
  timestampUs: number;
  requestedTimestampMs: number;
  frameFileName: string;
  frameSha256: string;
};

type CheckpointChunk = {
  schemaVersion: 1;
  jobId: string;
  sourceVideoSha256: string;
  chunkIndex: number;
  firstSequence: number;
  lastSequence: number;
  previousChunkSha256: string | null;
  checkpoints: ChunkedLocalCheckpoint[];
};

type ChunkManifest = {
  schemaVersion: 1;
  jobId: string;
  sourceVideoSha256: string;
  revision: number;
  checkpointChunkCount: number;
  nextSequence: number;
  completedFrames: number;
  lastTimestampMs: number;
  chainHeadSha256: string | null;
  updatedAt: string;
};

let writeQueue: Promise<void> = Promise.resolve();

function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

function validateJobId(jobId: string): void {
  if (!/^job-case-[a-z0-9-]+$/.test(jobId)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
}

function validateHash(hash: string): void {
  if (!/^[a-fA-F0-9]{64}$/.test(hash)) throw new Error('INVALID_SHA256');
}

function jobDirectory(jobId: string): Directory {
  validateJobId(jobId);
  return new Directory(new Directory(Paths.document, ROOT_NAME), jobId);
}

function chunkFile(jobId: string, index: number): File {
  if (!Number.isInteger(index) || index < 1) throw new Error('INVALID_CHECKPOINT_CHUNK_INDEX');
  return new File(jobDirectory(jobId), `checkpoint-chunk-${String(index).padStart(8, '0')}.json`);
}

function manifestFile(jobId: string, revision: number): File {
  if (!Number.isInteger(revision) || revision < 1) throw new Error('INVALID_CHUNK_MANIFEST_REVISION');
  return new File(jobDirectory(jobId), `manifest-rev-${String(revision).padStart(8, '0')}.json`);
}

function validateCheckpoint(value: unknown): ChunkedLocalCheckpoint {
  if (!value || typeof value !== 'object') throw new Error('LOCAL_CHECKPOINT_INVALID');
  const checkpoint = value as ChunkedLocalCheckpoint;
  if (
    !Number.isInteger(checkpoint.sequence) || checkpoint.sequence < 1 ||
    !Number.isFinite(checkpoint.timestampMs) || checkpoint.timestampMs < 0 ||
    !Number.isInteger(checkpoint.timestampUs) || checkpoint.timestampUs < 0 ||
    Math.abs(checkpoint.timestampMs * 1000 - checkpoint.timestampUs) > 1000,
    !Number.isFinite(checkpoint.requestedTimestampMs) || checkpoint.requestedTimestampMs < 0 ||
    typeof checkpoint.frameFileName !== 'string' ||
    !/^frame-[a-zA-Z0-9_-]+\.jpg$/.test(checkpoint.frameFileName) ||
    typeof checkpoint.frameSha256 !== 'string' ||
    !/^[a-fA-F0-9]{64}$/.test(checkpoint.frameSha256)
  ) throw new Error('LOCAL_CHECKPOINT_INVALID');
  return checkpoint;
}

function validateManifest(value: unknown, expectedJobId?: string): ChunkManifest {
  if (!value || typeof value !== 'object') throw new Error('LOCAL_CHUNK_MANIFEST_CORRUPT');
  const manifest = value as ChunkManifest;
  if (
    manifest.schemaVersion !== SCHEMA_VERSION ||
    typeof manifest.jobId !== 'string' ||
    (expectedJobId !== undefined && manifest.jobId !== expectedJobId) ||
    !/^job-case-[a-z0-9-]+$/.test(manifest.jobId) ||
    !/^[a-fA-F0-9]{64}$/.test(manifest.sourceVideoSha256) ||
    !Number.isInteger(manifest.revision) || manifest.revision < 1 ||
    !Number.isInteger(manifest.checkpointChunkCount) || manifest.checkpointChunkCount < 0 ||
    !Number.isInteger(manifest.nextSequence) || manifest.nextSequence < 1 ||
    !Number.isInteger(manifest.completedFrames) || manifest.completedFrames < 0 ||
    !Number.isFinite(manifest.lastTimestampMs) || manifest.lastTimestampMs < -1 ||
    !(manifest.chainHeadSha256 === null || /^[a-fA-F0-9]{64}$/.test(manifest.chainHeadSha256)) ||
    typeof manifest.updatedAt !== 'string'
  ) throw new Error('LOCAL_CHUNK_MANIFEST_CORRUPT');
  if (
    manifest.nextSequence !== manifest.completedFrames + 1 ||
    (manifest.completedFrames === 0 && (manifest.checkpointChunkCount !== 0 || manifest.chainHeadSha256 !== null || manifest.lastTimestampMs !== -1)) ||
    (manifest.completedFrames > 0 && (manifest.checkpointChunkCount < 1 || manifest.chainHeadSha256 === null || manifest.lastTimestampMs < 0))
  ) throw new Error('LOCAL_CHUNK_MANIFEST_INCONSISTENT');
  return manifest;
}

async function readLatestManifest(jobId: string): Promise<ChunkManifest | null> {
  const folder = jobDirectory(jobId);
  if (!folder.exists) return null;
  const manifestEntries = folder.list().filter((entry): entry is File =>
    entry instanceof File && /^manifest-rev-\d{8}\.json$/.test(entry.name),
  ).sort((a, b) => a.name.localeCompare(b.name));
  if (manifestEntries.length === 0) return null;
  // A committed manifest filename with invalid content is corruption, not a reason to roll back.
  const newest = manifestEntries[manifestEntries.length - 1];
  const latest = validateManifest(JSON.parse(await newest.text()), jobId);
  const expectedName = `manifest-rev-${String(latest.revision).padStart(8, '0')}.json`;
  if (newest.name !== expectedName) throw new Error('LOCAL_CHUNK_MANIFEST_REVISION_MISMATCH');
  return latest;
}

async function writeImmutableFile(destination: File, content: string): Promise<string> {
  if (destination.exists) throw new Error('LOCAL_CHUNK_FILE_ALREADY_EXISTS');
  const temporary = new File(destination.parentDirectory, `${destination.name}.tmp`);
  if (temporary.exists) temporary.delete();
  temporary.create();
  await temporary.write(content);
  const digest = await temporary.digest('SHA-256');
  if (!/^[a-fA-F0-9]{64}$/.test(digest)) throw new Error('LOCAL_CHUNK_DIGEST_FAILED');
  temporary.move(destination);
  if (!destination.exists || (await destination.digest('SHA-256')) !== digest) {
    throw new Error('LOCAL_CHUNK_ATOMIC_PROMOTION_FAILED');
  }
  return digest.toLowerCase();
}

async function readAndVerifyChunk(
  jobId: string,
  index: number,
  expectedPreviousDigest: string | null,
): Promise<{ chunk: CheckpointChunk; digest: string }> {
  const file = chunkFile(jobId, index);
  if (!file.exists) throw new Error('LOCAL_CHECKPOINT_CHUNK_MISSING');
  const raw = await file.text();
  const chunk = JSON.parse(raw) as CheckpointChunk;
  if (
    chunk.schemaVersion !== SCHEMA_VERSION ||
    chunk.jobId !== jobId ||
    !/^[a-fA-F0-9]{64}$/.test(chunk.sourceVideoSha256) ||
    chunk.chunkIndex !== index ||
    !Array.isArray(chunk.checkpoints) ||
    chunk.checkpoints.length < 1 ||
    chunk.checkpoints.length > LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE ||
    chunk.firstSequence !== chunk.checkpoints[0]?.sequence ||
    chunk.lastSequence !== chunk.checkpoints[chunk.checkpoints.length - 1]?.sequence ||
    chunk.previousChunkSha256 !== expectedPreviousDigest
  ) throw new Error('LOCAL_CHECKPOINT_CHUNK_INVALID');

  let previousSequence = chunk.firstSequence - 1;
  let previousTimestamp = -1;
  for (const rawCheckpoint of chunk.checkpoints) {
    const checkpoint = validateCheckpoint(rawCheckpoint);
    if (
      checkpoint.sequence !== previousSequence + 1 ||
      checkpoint.timestampMs <= previousTimestamp
    ) throw new Error('LOCAL_CHECKPOINT_CHUNK_ORDER_INVALID');
    previousSequence = checkpoint.sequence;
    previousTimestamp = checkpoint.timestampMs;
  }
  const digest = (await file.digest('SHA-256')).toLowerCase();
  validateHash(digest);
  return { chunk, digest };
}

/** Create or recover a constant-size manifest for a local-only analysis job. */
export async function createChunkedLocalAnalysisJob(input: {
  jobId: string;
  sourceVideoSha256: string;
}): Promise<ChunkManifest> {
  validateJobId(input.jobId);
  validateHash(input.sourceVideoSha256);
  return withWriteLock(async () => {
    const existing = await readLatestManifest(input.jobId);
    if (existing) {
      if (existing.sourceVideoSha256.toLowerCase() !== input.sourceVideoSha256.toLowerCase()) {
        throw new Error('LOCAL_ANALYSIS_SOURCE_HASH_CHANGED');
      }
      return existing;
    }
    const folder = jobDirectory(input.jobId);
    folder.create({ idempotent: true, intermediates: true });
    const initial: ChunkManifest = {
      schemaVersion: SCHEMA_VERSION,
      jobId: input.jobId,
      sourceVideoSha256: input.sourceVideoSha256.toLowerCase(),
      revision: 1,
      checkpointChunkCount: 0,
      nextSequence: 1,
      completedFrames: 0,
      lastTimestampMs: -1,
      chainHeadSha256: null,
      updatedAt: new Date().toISOString(),
    };
    const file = manifestFile(input.jobId, initial.revision);
    await writeImmutableFile(file, JSON.stringify(initial));
    return validateManifest(JSON.parse(await file.text()), input.jobId);
  });
}

/**
 * Append at most 32 compact frame references. A chunk is durable before the
 * next immutable manifest revision commits it. A crash between those writes
 * leaves an orphan chunk that the next identical append can safely adopt.
 */
export async function appendLocalAnalysisCheckpointChunk(input: {
  jobId: string;
  sourceVideoSha256: string;
  checkpoints: ChunkedLocalCheckpoint[];
}): Promise<ChunkManifest> {
  validateJobId(input.jobId);
  validateHash(input.sourceVideoSha256);
  if (!Array.isArray(input.checkpoints) || input.checkpoints.length < 1 ||
      input.checkpoints.length > LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE) {
    throw new Error('INVALID_CHECKPOINT_CHUNK_SIZE');
  }
  const checkpoints = input.checkpoints.map(validateCheckpoint);
  return withWriteLock(async () => {
    let current = await readLatestManifest(input.jobId);
    if (!current) throw new Error('LOCAL_CHUNK_JOB_NOT_FOUND');
    if (current.sourceVideoSha256.toLowerCase() !== input.sourceVideoSha256.toLowerCase()) {
      throw new Error('LOCAL_ANALYSIS_SOURCE_HASH_CHANGED');
    }

    const chunkIndex = current.checkpointChunkCount + 1;
    const expectedFirstSequence = current.nextSequence;
    if (checkpoints[0].sequence !== expectedFirstSequence) {
      // Exact replay of any committed chunk is idempotent; partial or altered replays fail closed.
      let replayPreviousDigest: string | null = null;
      let replayFound: { chunk: CheckpointChunk; digest: string } | null = null;
      for (let index = 1; index <= current.checkpointChunkCount; index += 1) {
        const candidate = await readAndVerifyChunk(input.jobId, index, replayPreviousDigest);
        if (candidate.chunk.sourceVideoSha256.toLowerCase() !== current.sourceVideoSha256.toLowerCase()) throw new Error('LOCAL_CHECKPOINT_SOURCE_HASH_MISMATCH');
        if (candidate.chunk.firstSequence === checkpoints[0].sequence) {
          replayFound = candidate;
          break;
        }
        replayPreviousDigest = candidate.digest;
      }
      if (!replayFound || JSON.stringify(replayFound.chunk.checkpoints) !== JSON.stringify(checkpoints)) {
        throw new Error('LOCAL_CHECKPOINT_REPLAY_CONFLICT');
      }
      return current;
    }

    let previousSequence = current.completedFrames;
    let previousTimestamp = current.lastTimestampMs;
    for (const checkpoint of checkpoints) {
      if (checkpoint.sequence !== previousSequence + 1 || checkpoint.timestampMs <= previousTimestamp ||
          checkpoint.timestampMs > Number.MAX_SAFE_INTEGER) {
        throw new Error('LOCAL_CHECKPOINT_SEQUENCE_OR_TIMESTAMP_CONFLICT');
      }
      previousSequence = checkpoint.sequence;
      previousTimestamp = checkpoint.timestampMs;
    }

    const destination = chunkFile(input.jobId, chunkIndex);
    const expectedChunk: CheckpointChunk = {
      schemaVersion: SCHEMA_VERSION,
      jobId: input.jobId,
      sourceVideoSha256: current.sourceVideoSha256,
      chunkIndex,
      firstSequence: checkpoints[0].sequence,
      lastSequence: checkpoints[checkpoints.length - 1].sequence,
      previousChunkSha256: current.chainHeadSha256,
      checkpoints,
    };
    let chunkDigest: string;
    if (destination.exists) {
      // Recover a chunk committed to disk just before process death.
      const recovered = await readAndVerifyChunk(input.jobId, chunkIndex, current.chainHeadSha256);
      if (recovered.chunk.sourceVideoSha256.toLowerCase() !== current.sourceVideoSha256.toLowerCase() || JSON.stringify(recovered.chunk) !== JSON.stringify(expectedChunk)) {
        throw new Error('LOCAL_CHECKPOINT_ORPHAN_CONFLICT');
      }
      chunkDigest = recovered.digest;
    } else {
      chunkDigest = await writeImmutableFile(destination, JSON.stringify(expectedChunk));
    }

    const next: ChunkManifest = {
      ...current,
      revision: current.revision + 1,
      checkpointChunkCount: chunkIndex,
      nextSequence: previousSequence + 1,
      completedFrames: previousSequence,
      lastTimestampMs: previousTimestamp,
      chainHeadSha256: chunkDigest,
      updatedAt: new Date().toISOString(),
    };
    const manifest = manifestFile(input.jobId, next.revision);
    await writeImmutableFile(manifest, JSON.stringify(next));
    current = validateManifest(JSON.parse(await manifest.text()), input.jobId);
    return current;
  });
}

/** Load and verify one chunk only; callers can page without hydrating the whole video. */
export async function readLocalAnalysisCheckpointChunk(input: {
  jobId: string;
  chunkIndex: number;
}): Promise<ChunkedLocalCheckpoint[]> {
  const manifest = await readLatestManifest(input.jobId);
  if (!manifest || input.chunkIndex > manifest.checkpointChunkCount || input.chunkIndex < 1) {
    throw new Error('LOCAL_CHECKPOINT_CHUNK_NOT_FOUND');
  }
  let previousDigest: string | null = null;
  for (let index = 1; index < input.chunkIndex; index += 1) {
    const prior = await readAndVerifyChunk(input.jobId, index, previousDigest);
    previousDigest = prior.digest;
  }
  const current = await readAndVerifyChunk(input.jobId, input.chunkIndex, previousDigest);
  if (current.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) throw new Error('LOCAL_CHECKPOINT_SOURCE_HASH_MISMATCH');
  if (input.chunkIndex === manifest.checkpointChunkCount &&
      current.digest !== manifest.chainHeadSha256) {
    throw new Error('LOCAL_CHECKPOINT_CHAIN_HEAD_MISMATCH');
  }
  if (input.chunkIndex < manifest.checkpointChunkCount) {
    const next = await readAndVerifyChunk(input.jobId, input.chunkIndex + 1, current.digest);
    if (next.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) {
      throw new Error('LOCAL_CHECKPOINT_SOURCE_HASH_MISMATCH');
    }
  }
  return current.chunk.checkpoints;
}

/** Verify the complete persisted chain without retaining all checkpoint records in memory. */
export async function verifyLocalAnalysisCheckpointChain(jobId: string): Promise<boolean> {
  const manifest = await readLatestManifest(jobId);
  if (!manifest) return false;
  let previousDigest: string | null = null;
  let completedFrames = 0;
  let lastTimestampMs = -1;
  for (let index = 1; index <= manifest.checkpointChunkCount; index += 1) {
    const verified = await readAndVerifyChunk(jobId, index, previousDigest);
    if (verified.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) throw new Error('LOCAL_CHECKPOINT_SOURCE_HASH_MISMATCH');
    if (verified.chunk.firstSequence !== completedFrames + 1) throw new Error('LOCAL_CHECKPOINT_CHAIN_SEQUENCE_GAP');
    completedFrames = verified.chunk.lastSequence;
    lastTimestampMs = verified.chunk.checkpoints[verified.chunk.checkpoints.length - 1].timestampMs;
    previousDigest = verified.digest;
  }
  if (
    completedFrames !== manifest.completedFrames ||
    completedFrames + 1 !== manifest.nextSequence ||
    lastTimestampMs !== manifest.lastTimestampMs ||
    previousDigest !== manifest.chainHeadSha256
  ) throw new Error('LOCAL_CHECKPOINT_CHAIN_MANIFEST_MISMATCH');
  return true;
}


/** Remove only the validated private chunk directory for one cancelled/removed job. */
export function deleteChunkedLocalAnalysisJob(jobId: string): void {
  const folder = jobDirectory(jobId);
  if (folder.exists) folder.delete();
}
