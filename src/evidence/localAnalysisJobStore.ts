import { Directory, File, Paths } from 'expo-file-system';

const ROOT_NAME = 'nova-ref-analysis-jobs';
const SCHEMA_VERSION = 1 as const;
const MAX_CHECKPOINTS = 500;

let writeQueue: Promise<void> = Promise.resolve();

function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

const ALLOWED_TRANSITIONS: Record<LocalAnalysisJobState, LocalAnalysisJobState[]> = {
  QUEUED: ['VALIDATING', 'FAILED', 'CANCELLED'],
  VALIDATING: ['DECODING', 'PAUSED', 'FAILED', 'CANCELLED'],
  DECODING: ['SCANNING', 'PAUSED', 'FAILED', 'CANCELLED'],
  SCANNING: ['SCANNING', 'PAUSED', 'COMPLETED', 'INSUFFICIENT_EVIDENCE', 'FAILED', 'CANCELLED'],
  PAUSED: ['VALIDATING', 'DECODING', 'SCANNING', 'FAILED', 'CANCELLED'],
  COMPLETED: ['CANCELLED'],
  INSUFFICIENT_EVIDENCE: [],
  FAILED: [],
  CANCELLED: [],
};

export type LocalAnalysisJobState =
  | 'QUEUED'
  | 'VALIDATING'
  | 'DECODING'
  | 'SCANNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'FAILED'
  | 'CANCELLED';

export type LocalAnalysisCheckpoint = {
  sequence: number;
  timestampMs: number;
  requestedTimestampMs: number;
  frameFileName: string;
  frameSha256: string;
};

export type LocalAnalysisJob = {
  schemaVersion: 1;
  id: string;
  evidenceId: string;
  sourceVideoSha256: string;
  state: LocalAnalysisJobState;
  createdAt: string;
  updatedAt: string;
  revision: number;
  nextSequence: number;
  coverage: {
    requestedThroughMs: number;
    totalDurationMs: number;
    completedFrames: number;
  };
  checkpoints: LocalAnalysisCheckpoint[];
  failureCode: string | null;
};

function rootDirectory() {
  return new Directory(Paths.document, ROOT_NAME);
}

function validateId(id: string) {
  if (!/^job-case-[a-z0-9-]+$/.test(id)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
}

function jobFile(id: string) {
  validateId(id);
  return new File(rootDirectory(), `${id}.json`);
}

function isState(value: unknown): value is LocalAnalysisJobState {
  return ['QUEUED', 'VALIDATING', 'DECODING', 'SCANNING', 'PAUSED', 'COMPLETED', 'INSUFFICIENT_EVIDENCE', 'FAILED', 'CANCELLED'].includes(String(value));
}

function validateJob(value: unknown, expectedId?: string): LocalAnalysisJob {
  if (!value || typeof value !== 'object') throw new Error('LOCAL_JOB_CORRUPT');
  const job = value as LocalAnalysisJob;
  if (
    job.schemaVersion !== SCHEMA_VERSION ||
    typeof job.id !== 'string' ||
    (expectedId && job.id !== expectedId) ||
    !/^case-[a-z0-9-]+$/.test(job.evidenceId) ||
    !/^[a-fA-F0-9]{64}$/.test(job.sourceVideoSha256) ||
    !isState(job.state) ||
    !Number.isInteger(job.revision) || job.revision < 0 ||
    !Number.isInteger(job.nextSequence) || job.nextSequence < 0 ||
    !Array.isArray(job.checkpoints) || job.checkpoints.length > MAX_CHECKPOINTS ||
    !Number.isFinite(job.coverage?.requestedThroughMs) ||
    !Number.isFinite(job.coverage?.totalDurationMs) ||
    !Number.isInteger(job.coverage?.completedFrames)
  ) throw new Error('LOCAL_JOB_CORRUPT');

  let previousSequence = 0;
  let previousTimestamp = -1;
  for (const checkpoint of job.checkpoints) {
    if (
      !Number.isInteger(checkpoint.sequence) ||
      checkpoint.sequence <= previousSequence ||
      !Number.isFinite(checkpoint.timestampMs) ||
      checkpoint.timestampMs < 0 ||
      checkpoint.timestampMs < previousTimestamp ||
      !Number.isFinite(checkpoint.requestedTimestampMs) ||
      checkpoint.requestedTimestampMs < 0 ||
      !/^frame-[a-zA-Z0-9_-]+\.jpg$/.test(checkpoint.frameFileName) ||
      !/^[a-fA-F0-9]{64}$/.test(checkpoint.frameSha256)
    ) throw new Error('LOCAL_JOB_CHECKPOINT_INVALID');
    previousSequence = checkpoint.sequence;
    previousTimestamp = checkpoint.timestampMs;
  }
  return job;
}

async function writeJob(job: LocalAnalysisJob): Promise<LocalAnalysisJob> {
  const validated = validateJob(job, job.id);
  const root = rootDirectory();
  root.create({ idempotent: true, intermediates: true });
  const file = jobFile(validated.id);
  if (!file.exists) file.create();
  await file.write(JSON.stringify(validated, null, 2));
  const persisted = validateJob(JSON.parse(await file.text()), validated.id);
  return persisted;
}

export async function createLocalAnalysisJob(input: {
  evidenceId: string;
  sourceVideoSha256: string;
  durationMs: number;
}): Promise<LocalAnalysisJob> {
  if (!/^case-[a-z0-9-]+$/.test(input.evidenceId)) throw new Error('INVALID_EVIDENCE_ID');
  if (!/^[a-fA-F0-9]{64}$/.test(input.sourceVideoSha256)) throw new Error('INVALID_SOURCE_VIDEO_HASH');
  if (!Number.isFinite(input.durationMs) || input.durationMs <= 0) throw new Error('INVALID_VIDEO_DURATION');

  return withWriteLock(async () => {
    const id = `job-${input.evidenceId}`;
    const existing = await getLocalAnalysisJob(id);
    if (existing && !['FAILED', 'CANCELLED'].includes(existing.state)) return existing;

    const now = new Date().toISOString();
    return writeJob({
    schemaVersion: SCHEMA_VERSION,
    id,
    evidenceId: input.evidenceId,
    sourceVideoSha256: input.sourceVideoSha256.toLowerCase(),
    state: 'QUEUED',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    nextSequence: 1,
    coverage: { requestedThroughMs: 0, totalDurationMs: input.durationMs, completedFrames: 0 },
    checkpoints: [],
    failureCode: null,
    });
  });
}

export async function getLocalAnalysisJob(id: string): Promise<LocalAnalysisJob | null> {
  const file = jobFile(id);
  if (!file.exists) return null;
  try {
    return validateJob(JSON.parse(await file.text()), id);
  } catch {
    throw new Error('LOCAL_JOB_CORRUPT');
  }
}

export async function listRecoverableLocalAnalysisJobs(): Promise<LocalAnalysisJob[]> {
  const root = rootDirectory();
  if (!root.exists) return [];
  const jobs: LocalAnalysisJob[] = [];
  for (const entry of root.list()) {
    if (!(entry instanceof File) || !/^job-case-[a-z0-9-]+\.json$/.test(entry.name)) continue;
    try {
      const job = validateJob(JSON.parse(await entry.text()), entry.name.replace(/\.json$/, ''));
      if (['QUEUED', 'VALIDATING', 'DECODING', 'SCANNING', 'PAUSED'].includes(job.state)) jobs.push(job);
    } catch {
      // Corrupt jobs are excluded and never resumed as trusted work.
    }
  }
  return jobs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function updateLocalAnalysisJob(
  id: string,
  expectedRevision: number,
  update: {
    state?: LocalAnalysisJobState;
    checkpoint?: LocalAnalysisCheckpoint;
    failureCode?: string | null;
  },
): Promise<LocalAnalysisJob> {
  return withWriteLock(async () => {
  const current = await getLocalAnalysisJob(id);
  if (!current) throw new Error('LOCAL_JOB_NOT_FOUND');
  if (current.revision !== expectedRevision) throw new Error('LOCAL_JOB_REVISION_CONFLICT');
  const cancellingCompletedDecode = current.state === 'COMPLETED' && update.state === 'CANCELLED';
  if (['COMPLETED', 'INSUFFICIENT_EVIDENCE', 'FAILED', 'CANCELLED'].includes(current.state) && !cancellingCompletedDecode) {
    throw new Error('LOCAL_JOB_TERMINAL_STATE');
  }
  const nextState = update.state ?? (update.checkpoint ? 'SCANNING' : current.state);
  if (!ALLOWED_TRANSITIONS[current.state].includes(nextState)) throw new Error('LOCAL_JOB_INVALID_STATE_TRANSITION');

  const checkpoint = update.checkpoint;
  if (checkpoint && (
    checkpoint.sequence !== current.nextSequence ||
    checkpoint.timestampMs < current.coverage.requestedThroughMs ||
    checkpoint.timestampMs > current.coverage.totalDurationMs ||
    current.checkpoints.length >= MAX_CHECKPOINTS
  )) throw new Error('LOCAL_JOB_CHECKPOINT_OUT_OF_ORDER');

  const next: LocalAnalysisJob = {
    ...current,
    state: update.state ?? (checkpoint ? 'SCANNING' : current.state),
    updatedAt: new Date().toISOString(),
    revision: current.revision + 1,
    nextSequence: current.nextSequence + (checkpoint ? 1 : 0),
    coverage: checkpoint ? {
      ...current.coverage,
      requestedThroughMs: checkpoint.timestampMs,
      completedFrames: current.coverage.completedFrames + 1,
    } : current.coverage,
    checkpoints: checkpoint ? [...current.checkpoints, checkpoint] : current.checkpoints,
    failureCode: update.failureCode === undefined ? current.failureCode : update.failureCode,
  };
  return writeJob(next);
  });
}
