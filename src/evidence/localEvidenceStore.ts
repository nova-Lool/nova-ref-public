import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { VideoThumbnail } from 'expo-video';

const ROOT_NAME = 'nova-ref-evidence';
const MANIFEST_NAME = 'manifest.json';
const SCHEMA_VERSION = 2 as const;

export type EvidenceFrameRecord = {
  index: number;
  timestampSeconds: number;
  timestampBasis: 'actual' | 'requested';
  width: number;
  height: number;
  imageFileName: string;
  sha256: string;
};

export type EvidenceManifest = {
  schemaVersion: 2;
  id: string;
  createdAt: string;
  source: {
    storedFileName: string;
    originalFileName: string | null;
    mimeType: string | null;
    durationMs: number | null;
    sizeBytes: number;
    width: number;
    height: number;
    sha256: string;
  };
  frameSample: {
    count: number;
    frames: EvidenceFrameRecord[];
    imageFilesPersisted: boolean;
    note: string;
  };
};

type LegacyEvidenceManifest = {
  schemaVersion: 1;
  id: string;
  createdAt: string;
  source: EvidenceManifest['source'];
  frameSample: {
    count: number;
    frames: Array<{
      index: number;
      timestampSeconds: number;
      timestampBasis: 'actual' | 'requested';
      width: number;
      height: number;
    }>;
    imageFilesPersisted: false;
    note: string;
  };
};

export type SavedEvidenceFrame = EvidenceFrameRecord & { uri: string };

export type SavedEvidenceSummary = {
  id: string;
  createdAt: string;
  originalFileName: string | null;
  sizeBytes: number;
  frameCount: number;
  sha256: string;
  frames: SavedEvidenceFrame[];
};

function rootDirectory() {
  return new Directory(Paths.document, ROOT_NAME);
}

function caseDirectory(id: string) {
  if (!/^case-[a-z0-9-]+$/.test(id)) {
    throw new Error('Invalid local evidence identifier.');
  }
  return new Directory(rootDirectory(), id);
}

function extensionFromName(name?: string | null) {
  const candidate = name?.split('.').pop()?.toLowerCase() ?? '';
  return /^[a-z0-9]{1,8}$/.test(candidate) ? candidate : 'video';
}

async function persistThumbnail(
  thumbnail: VideoThumbnail,
  destination: File,
): Promise<{ width: number; height: number; sha256: string }> {
  const context = ImageManipulator.manipulate(thumbnail, { maxWidth: 640, maxHeight: 360 });
  let rendered: Awaited<ReturnType<typeof context.renderAsync>> | null = null;
  let temporaryFile: File | null = null;
  try {
    rendered = await context.renderAsync();
    const result = await rendered.saveAsync({ format: SaveFormat.PNG });
    temporaryFile = new File(result.uri);
    if (!temporaryFile.exists) {
      throw new Error('The generated thumbnail file could not be verified.');
    }
    await temporaryFile.copy(destination);
    if (!destination.exists) {
      throw new Error('The persisted evidence frame could not be verified.');
    }
    return {
      width: result.width,
      height: result.height,
      sha256: await destination.digest('SHA-256'),
    };
  } finally {
    if (temporaryFile?.exists) temporaryFile.delete();
    rendered?.release();
    context.release();
  }
}

export async function saveLocalEvidence(input: {
  sourceUri: string;
  originalFileName?: string | null;
  mimeType?: string | null;
  durationMs?: number | null;
  sizeBytes?: number | null;
  width: number;
  height: number;
  frames: Array<{
    timestampSeconds: number;
    timestampBasis: 'actual' | 'requested';
    thumbnail: VideoThumbnail;
  }>;
}): Promise<EvidenceManifest> {
  const id = `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const root = rootDirectory();
  root.create({ idempotent: true, intermediates: true });
  const folder = caseDirectory(id);
  folder.create();

  const storedFileName = `source.${extensionFromName(input.originalFileName)}`;
  const sourceFile = new File(input.sourceUri);
  const storedVideo = new File(folder, storedFileName);

  try {
    if (!sourceFile.exists) throw new Error('The selected source video is no longer readable.');
    const sourceSize = sourceFile.size || input.sizeBytes || 0;
    const availableSpace = Paths.availableDiskSpace;
    const safetyReserve = 48 * 1024 * 1024;
    if (availableSpace > 0 && sourceSize > Math.max(0, availableSpace - safetyReserve)) {
      throw new Error('Not enough free device storage to safely save this video and its evidence frames.');
    }

    await sourceFile.copy(storedVideo);
    if (!storedVideo.exists) {
      throw new Error('The local video copy could not be verified.');
    }
    const sourceSha256 = await storedVideo.digest('SHA-256');
    const storedSize = storedVideo.size;

    const framesDirectory = new Directory(folder, 'frames');
    framesDirectory.create({ idempotent: true, intermediates: true });
    const savedFrames: EvidenceFrameRecord[] = [];

    // Persist one image at a time to keep peak memory bounded on mobile devices.
    for (let index = 0; index < input.frames.length; index += 1) {
      const frame = input.frames[index];
      const imageFileName = `frame-${String(index + 1).padStart(2, '0')}.png`;
      const destination = new File(framesDirectory, imageFileName);
      const image = await persistThumbnail(frame.thumbnail, destination);
      savedFrames.push({
        index: index + 1,
        timestampSeconds: frame.timestampSeconds,
        timestampBasis: frame.timestampBasis,
        width: image.width,
        height: image.height,
        imageFileName,
        sha256: image.sha256,
      });
    }

    const manifest: EvidenceManifest = {
      schemaVersion: SCHEMA_VERSION,
      id,
      createdAt: new Date().toISOString(),
      source: {
        storedFileName,
        originalFileName: input.originalFileName ?? null,
        mimeType: input.mimeType ?? null,
        durationMs: input.durationMs ?? null,
        sizeBytes: typeof storedSize === 'number' && storedSize > 0
          ? storedSize
          : (input.sizeBytes ?? 0),
        width: input.width,
        height: input.height,
        sha256: sourceSha256,
      },
      frameSample: {
        count: savedFrames.length,
        frames: savedFrames,
        imageFilesPersisted: savedFrames.length === input.frames.length,
        note: 'A bounded, evenly-spaced sample across the clip is saved as PNG in this private case directory; each frame has its own SHA-256 digest. This is not exhaustive frame-by-frame decoding. Timestamps remain requested timestamps unless the platform supplied an actual generation time.',
      },
    };

    const manifestFile = new File(folder, MANIFEST_NAME);
    manifestFile.create();
    await manifestFile.write(JSON.stringify(manifest, null, 2));
    if (!manifestFile.exists) {
      throw new Error('The local evidence manifest could not be verified.');
    }
    return manifest;
  } catch (error) {
    if (folder.exists) folder.delete();
    throw error;
  }
}

export async function listLocalEvidence(): Promise<SavedEvidenceSummary[]> {
  const root = rootDirectory();
  if (!root.exists) return [];
  const entries = root.list();
  const summaries: SavedEvidenceSummary[] = [];

  for (const entry of entries) {
    if (!(entry instanceof Directory) || !/^case-[a-z0-9-]+$/.test(entry.name)) continue;
    const manifestFile = new File(entry, MANIFEST_NAME);
    if (!manifestFile.exists) continue;
    try {
      const manifest = JSON.parse(await manifestFile.text()) as EvidenceManifest | LegacyEvidenceManifest;
      if (
        ![1, SCHEMA_VERSION].includes(manifest.schemaVersion) ||
        manifest.id !== entry.name ||
        typeof manifest.source?.sha256 !== 'string'
      ) continue;

      const framesDirectory = new Directory(entry, 'frames');
      const frames: SavedEvidenceFrame[] = manifest.schemaVersion === SCHEMA_VERSION
        ? manifest.frameSample.frames.flatMap((frame) => {
            const imageFile = new File(framesDirectory, frame.imageFileName);
            return imageFile.exists
              ? [{ ...frame, uri: imageFile.uri }]
              : [];
          })
        : [];

      summaries.push({
        id: manifest.id,
        createdAt: manifest.createdAt,
        originalFileName: manifest.source.originalFileName,
        sizeBytes: manifest.source.sizeBytes,
        frameCount: manifest.frameSample.count,
        sha256: manifest.source.sha256,
        frames,
      });
    } catch {
      // A corrupt manifest is not treated as a valid saved evidence case.
    }
  }

  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function deleteLocalEvidence(id: string) {
  const folder = caseDirectory(id);
  if (folder.exists) folder.delete();
}

export async function verifyLocalEvidence(id: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = caseDirectory(id);
    const manifestFile = new File(folder, MANIFEST_NAME);
    if (!folder.exists || !manifestFile.exists) return false;

    const parsed: unknown = JSON.parse(await manifestFile.text());
    if (!parsed || typeof parsed !== 'object') return false;
    const manifest = parsed as EvidenceManifest | LegacyEvidenceManifest;
    if (
      ![1, SCHEMA_VERSION].includes(manifest.schemaVersion) ||
      manifest.id !== id ||
      typeof manifest.source?.storedFileName !== 'string' ||
      !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,8}$/.test(manifest.source.storedFileName) ||
      typeof manifest.source.sha256 !== 'string' ||
      !/^[a-fA-F0-9]{64}$/.test(manifest.source.sha256)
    ) return false;

    const video = new File(folder, manifest.source.storedFileName);
    if (!video.exists || (await video.digest('SHA-256')) !== manifest.source.sha256) return false;

    if (manifest.schemaVersion === SCHEMA_VERSION) {
      const sample = manifest.frameSample;
      if (
        !sample ||
        sample.imageFilesPersisted !== true ||
        !Array.isArray(sample.frames) ||
        !Number.isInteger(sample.count) ||
        sample.count <= 0 ||
        sample.count !== sample.frames.length
      ) return false;

      const framesDirectory = new Directory(folder, 'frames');
      for (let index = 0; index < sample.frames.length; index += 1) {
        const frame = sample.frames[index];
        if (
          !frame ||
          frame.index !== index + 1 ||
          typeof frame.imageFileName !== 'string' ||
          !/^frame-\d{2,}\.png$/.test(frame.imageFileName) ||
          !Number.isFinite(frame.timestampSeconds) ||
          frame.timestampSeconds < 0 ||
          !['actual', 'requested'].includes(frame.timestampBasis) ||
          typeof frame.sha256 !== 'string' ||
          !/^[a-fA-F0-9]{64}$/.test(frame.sha256) ||
          !Number.isInteger(frame.width) ||
          frame.width <= 0 ||
          !Number.isInteger(frame.height) ||
          frame.height <= 0
        ) return false;

        const image = new File(framesDirectory, frame.imageFileName);
        if (!image.exists || (await image.digest('SHA-256')) !== frame.sha256) return false;
      }
    }
    return true;
  } catch {
    // Corrupt manifests, invalid paths, and inaccessible files are never trusted.
    return false;
  }
}


/**
 * Resolve the verified source video to its private app-document URI.
 * Callers must still keep all decoding and derived evidence on-device.
 */
export async function getLocalEvidenceSource(id: string): Promise<{
  uri: string;
  sha256: string;
  sizeBytes: number;
  durationMs: number | null;
}> {
  if (!/^case-[a-z0-9-]+$/.test(id)) throw new Error('INVALID_LOCAL_EVIDENCE_ID');
  const folder = caseDirectory(id);
  const manifestFile = new File(folder, MANIFEST_NAME);
  if (!folder.exists || !manifestFile.exists) throw new Error('LOCAL_EVIDENCE_NOT_FOUND');

  const parsed: unknown = JSON.parse(await manifestFile.text());
  if (!parsed || typeof parsed !== 'object') throw new Error('LOCAL_EVIDENCE_MANIFEST_INVALID');
  const manifest = parsed as EvidenceManifest | LegacyEvidenceManifest;
  if (
    ![1, SCHEMA_VERSION].includes(manifest.schemaVersion) ||
    manifest.id !== id ||
    typeof manifest.source?.storedFileName !== 'string' ||
    !/^[a-zA-Z0-9_-]+\\.[a-zA-Z0-9]{1,8}$/.test(manifest.source.storedFileName) ||
    !/^[a-fA-F0-9]{64}$/.test(manifest.source.sha256)
  ) throw new Error('LOCAL_EVIDENCE_MANIFEST_INVALID');

  const video = new File(folder, manifest.source.storedFileName);
  if (!video.exists || (await video.digest('SHA-256')).toLowerCase() !== manifest.source.sha256.toLowerCase()) {
    throw new Error('LOCAL_EVIDENCE_SOURCE_INTEGRITY_FAILED');
  }
  return {
    uri: video.uri,
    sha256: manifest.source.sha256.toLowerCase(),
    sizeBytes: manifest.source.sizeBytes,
    durationMs: manifest.source.durationMs,
  };
}
