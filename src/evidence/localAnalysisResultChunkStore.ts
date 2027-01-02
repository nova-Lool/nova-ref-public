import { Directory, File, Paths } from 'expo-file-system';
import type { LocalFrameDetectionResult } from '../vision/localObjectDetection';

const ROOT = 'nova-ref-analysis-results';
const CHUNK_SIZE = 32;

export type PersistedLocalFrameResult = {
  sequence: number;
  timestampMs: number;
  frameFileName: string;
  frameSha256: string;
  result: LocalFrameDetectionResult;
};

type ResultChunk = {
  schemaVersion: 1;
  jobId: string;
  sourceVideoSha256: string;
  chunkIndex: number;
  previousChunkSha256: string | null;
  firstSequence: number;
  lastSequence: number;
  results: PersistedLocalFrameResult[];
};

type ResultManifest = {
  schemaVersion: 1;
  jobId: string;
  sourceVideoSha256: string;
  revision: number;
  chunkCount: number;
  resultCount: number;
  nextSequence: number;
  chainHeadSha256: string | null;
};

let queue: Promise<void> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const result = queue.then(fn, fn);
  queue = result.then(() => undefined, () => undefined);
  return result;
}
function validateJobId(id: string) {
  if (!/^job-case-[a-z0-9-]+$/.test(id)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
}
function validateHash(hash: string) {
  if (!/^[a-fA-F0-9]{64}$/.test(hash)) throw new Error('INVALID_SHA256');
}
function directory(jobId: string) {
  validateJobId(jobId);
  return new Directory(new Directory(Paths.document, ROOT), jobId);
}
function chunkFile(jobId: string, index: number) {
  if (!Number.isInteger(index) || index < 1) throw new Error('INVALID_RESULT_CHUNK_INDEX');
  return new File(directory(jobId), `result-chunk-${String(index).padStart(8, '0')}.json`);
}
function manifestFile(jobId: string, revision: number) {
  return new File(directory(jobId), `manifest-rev-${String(revision).padStart(8, '0')}.json`);
}
function validateResult(value: unknown): PersistedLocalFrameResult {
  if (!value || typeof value !== 'object') throw new Error('LOCAL_RESULT_RECORD_INVALID');
  const record = value as PersistedLocalFrameResult;
  if (!Number.isInteger(record.sequence) || record.sequence < 1 ||
      !Number.isFinite(record.timestampMs) || record.timestampMs < 0 ||
      typeof record.frameFileName !== 'string' || !/^frame-[a-zA-Z0-9_-]+\\.jpg$/.test(record.frameFileName) ||
      typeof record.frameSha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(record.frameSha256) ||
      !record.result || record.result.status !== 'COMPLETED' ||
      record.result.refereeDecisionModel !== false ||
      record.result.modelScope !== 'GENERIC_COCO_OBJECT_DETECTION_ONLY' ||
      record.result.sourceFrameSha256.toLowerCase() !== record.frameSha256.toLowerCase() ||
      !Array.isArray(record.result.detections)) throw new Error('LOCAL_RESULT_RECORD_INVALID');
  return record;
}
async function readManifest(jobId: string): Promise<ResultManifest | null> {
  const folder = directory(jobId);
  if (!folder.exists) return null;
  const entries = folder.list().filter((entry): entry is File =>
    entry instanceof File && /^manifest-rev-\\d{8}\\.json$/.test(entry.name),
  ).sort((a, b) => a.name.localeCompare(b.name));
  if (!entries.length) return null;
  const latest = JSON.parse(await entries[entries.length - 1].text()) as ResultManifest;
  if (latest.schemaVersion !== 1 || latest.jobId !== jobId ||
      !/^[a-fA-F0-9]{64}$/.test(latest.sourceVideoSha256) ||
      !Number.isInteger(latest.revision) || latest.revision < 1 ||
      !Number.isInteger(latest.chunkCount) || latest.chunkCount < 0 ||
      !Number.isInteger(latest.resultCount) || latest.resultCount < 0 ||
      latest.nextSequence !== latest.resultCount + 1 ||
      !(latest.chainHeadSha256 === null || /^[a-fA-F0-9]{64}$/.test(latest.chainHeadSha256))) {
    throw new Error('LOCAL_RESULT_MANIFEST_CORRUPT');
  }
  if (entries[entries.length - 1].name !== `manifest-rev-${String(latest.revision).padStart(8, '0')}.json`) {
    throw new Error('LOCAL_RESULT_MANIFEST_REVISION_MISMATCH');
  }
  return latest;
}
async function writeImmutable(file: File, value: string): Promise<string> {
  if (file.exists) throw new Error('LOCAL_RESULT_FILE_ALREADY_EXISTS');
  const temp = new File(file.parentDirectory, `${file.name}.tmp`);
  if (temp.exists) temp.delete();
  temp.create();
  await temp.write(value);
  const digest = (await temp.digest('SHA-256')).toLowerCase();
  validateHash(digest);
  temp.move(file);
  if (!file.exists || (await file.digest('SHA-256')).toLowerCase() !== digest) {
    throw new Error('LOCAL_RESULT_ATOMIC_PROMOTION_FAILED');
  }
  return digest;
}
async function readChunk(jobId: string, index: number, previous: string | null) {
  const file = chunkFile(jobId, index);
  if (!file.exists) throw new Error('LOCAL_RESULT_CHUNK_MISSING');
  const raw = await file.text();
  const chunk = JSON.parse(raw) as ResultChunk;
  if (chunk.schemaVersion !== 1 || chunk.jobId !== jobId ||
      !Array.isArray(chunk.results) || chunk.results.length < 1 ||
      chunk.results.length > CHUNK_SIZE ||
      chunk.chunkIndex !== index || chunk.previousChunkSha256 !== previous ||
      chunk.firstSequence !== chunk.results[0]?.sequence ||
      chunk.lastSequence !== chunk.results[chunk.results.length - 1]?.sequence) {
    throw new Error('LOCAL_RESULT_CHUNK_CORRUPT');
  }
  let seq = chunk.firstSequence - 1;
  for (const rawResult of chunk.results) {
    const result = validateResult(rawResult);
    if (result.sequence !== ++seq) throw new Error('LOCAL_RESULT_SEQUENCE_GAP');
  }
  return { chunk, digest: (await file.digest('SHA-256')).toLowerCase() };
}


export async function createLocalAnalysisResultJob(input: {
  jobId: string;
  sourceVideoSha256: string;
}): Promise<{ resultCount: number; nextSequence: number; chunkCount: number }> {
  validateJobId(input.jobId);
  validateHash(input.sourceVideoSha256);
  return locked(async () => {
    const existing = await readManifest(input.jobId);
    if (existing) {
      if (existing.sourceVideoSha256.toLowerCase() !== input.sourceVideoSha256.toLowerCase()) {
        throw new Error('LOCAL_ANALYSIS_SOURCE_HASH_CHANGED');
      }
      return { resultCount: existing.resultCount, nextSequence: existing.nextSequence, chunkCount: existing.chunkCount };
    }
    const folder = directory(input.jobId);
    folder.create({ idempotent: true, intermediates: true });
    const initial: ResultManifest = {
      schemaVersion: 1,
      jobId: input.jobId,
      sourceVideoSha256: input.sourceVideoSha256.toLowerCase(),
      revision: 1,
      chunkCount: 0,
      resultCount: 0,
      nextSequence: 1,
      chainHeadSha256: null,
    };
    await writeImmutable(manifestFile(input.jobId, 1), JSON.stringify(initial));
    return { resultCount: 0, nextSequence: 1, chunkCount: 0 };
  });
}

export async function appendLocalAnalysisResultChunk(input: {
  jobId: string;
  sourceVideoSha256: string;
  results: PersistedLocalFrameResult[];
}): Promise<{ resultCount: number; nextSequence: number; chunkCount: number }> {
  validateJobId(input.jobId);
  validateHash(input.sourceVideoSha256);
  if (!Array.isArray(input.results) || input.results.length < 1 || input.results.length > CHUNK_SIZE) {
    throw new Error('INVALID_RESULT_CHUNK_SIZE');
  }
  const results = input.results.map(validateResult);
  return locked(async () => {
    const current = await readManifest(input.jobId);
    if (!current) throw new Error('LOCAL_RESULT_JOB_NOT_FOUND');
    if (current.sourceVideoSha256.toLowerCase() !== input.sourceVideoSha256.toLowerCase()) {
      throw new Error('LOCAL_ANALYSIS_SOURCE_HASH_CHANGED');
    }
    if (results[0].sequence !== current.nextSequence) {
      throw new Error('LOCAL_RESULT_SEQUENCE_CONFLICT');
    }
    let expectedSequence = current.nextSequence;
    for (const record of results) {
      if (record.sequence !== expectedSequence++) throw new Error('LOCAL_RESULT_SEQUENCE_GAP');
    }
    const index = current.chunkCount + 1;
    const chunk: ResultChunk = {
      schemaVersion: 1,
      jobId: input.jobId,
      sourceVideoSha256: current.sourceVideoSha256,
      chunkIndex: index,
      previousChunkSha256: current.chainHeadSha256,
      firstSequence: results[0].sequence,
      lastSequence: results[results.length - 1].sequence,
      results,
    };
    const destination = chunkFile(input.jobId, index);
    let digest: string;
    if (destination.exists) {
      const recovered = await readChunk(input.jobId, index, current.chainHeadSha256);
      if (JSON.stringify(recovered.chunk) !== JSON.stringify(chunk)) throw new Error('LOCAL_RESULT_ORPHAN_CONFLICT');
      digest = recovered.digest;
    } else {
      digest = await writeImmutable(destination, JSON.stringify(chunk));
    }
    const next: ResultManifest = {
      schemaVersion: 1,
      jobId: input.jobId,
      sourceVideoSha256: current.sourceVideoSha256,
      revision: current.revision + 1,
      chunkCount: index,
      resultCount: current.resultCount + results.length,
      nextSequence: expectedSequence,
      chainHeadSha256: digest,
    };
    const manifest = manifestFile(input.jobId, next.revision);
    await writeImmutable(manifest, JSON.stringify(next));
    return { resultCount: next.resultCount, nextSequence: next.nextSequence, chunkCount: next.chunkCount };
  });
}

export async function readLocalAnalysisResultChunk(input: {
  jobId: string;
  chunkIndex: number;
}): Promise<PersistedLocalFrameResult[]> {
  const manifest = await readManifest(input.jobId);
  if (!manifest || input.chunkIndex < 1 || input.chunkIndex > manifest.chunkCount) {
    throw new Error('LOCAL_RESULT_CHUNK_NOT_FOUND');
  }
  let previous: string | null = null;
  for (let index = 1; index < input.chunkIndex; index += 1) {
    const prior = await readChunk(input.jobId, index, previous);
    if (prior.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) {
      throw new Error('LOCAL_RESULT_SOURCE_HASH_MISMATCH');
    }
    previous = prior.digest;
  }
  const current = await readChunk(input.jobId, input.chunkIndex, previous);
  if (current.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) {
    throw new Error('LOCAL_RESULT_SOURCE_HASH_MISMATCH');
  }
  if (input.chunkIndex === manifest.chunkCount && current.digest !== manifest.chainHeadSha256) {
    throw new Error('LOCAL_RESULT_CHAIN_HEAD_MISMATCH');
  }
  if (input.chunkIndex < manifest.chunkCount) {
    const next = await readChunk(input.jobId, input.chunkIndex + 1, current.digest);
    if (next.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase()) {
      throw new Error('LOCAL_RESULT_SOURCE_HASH_MISMATCH');
    }
  }
  return current.chunk.results;
}

export async function verifyLocalAnalysisResultChain(jobId: string): Promise<boolean> {
  const manifest = await readManifest(jobId);
  if (!manifest) return false;
  let previous: string | null = null;
  let count = 0;
  for (let index = 1; index <= manifest.chunkCount; index += 1) {
    const current = await readChunk(jobId, index, previous);
    if (current.chunk.sourceVideoSha256.toLowerCase() !== manifest.sourceVideoSha256.toLowerCase() ||
        current.chunk.firstSequence !== count + 1) throw new Error('LOCAL_RESULT_CHAIN_INVALID');
    count = current.chunk.lastSequence;
    previous = current.digest;
  }
  if (count !== manifest.resultCount || count + 1 !== manifest.nextSequence ||
      previous !== manifest.chainHeadSha256) throw new Error('LOCAL_RESULT_MANIFEST_MISMATCH');
  return true;
}

 
export function deleteLocalAnalysisResultJob(jobId: string): void {
  const folder = directory(jobId);
  if (folder.exists) folder.delete();
}
