import type { SavedEvidenceFrame } from './localEvidenceStore';
import { readLocalAnalysisResultPage, type PersistedLocalFrameResult } from './localAnalysisResultChunkStore';
import { resolveLocalDecodedFrames } from '../vision/localObjectDetection';
import type { LocalFrameDetectionResult } from '../vision/localObjectDetection';

export type LocalAnalysisPresentationFrame = {
  frame: SavedEvidenceFrame;
  result: LocalFrameDetectionResult;
};

export type LocalAnalysisPresentationPage = {
  pageIndex: number;
  pageCount: number;
  totalResults: number;
  frames: LocalAnalysisPresentationFrame[];
};

/**
 * Hydrate only the requested, digest-verified result page for the Analysis Room.
 * At most 32 decoded frame references and inference results are materialized.
 */
export async function loadLocalAnalysisPresentationPage(input: {
  jobId: string;
  pageIndex: number;
}): Promise<LocalAnalysisPresentationPage> {
  const page = await readLocalAnalysisResultPage(input);
  if (page.results.length > 32) throw new Error('LOCAL_PRESENTATION_PAGE_BOUND_EXCEEDED');

  const resolved = await resolveLocalDecodedFrames(
    input.jobId,
    page.results.map((record: PersistedLocalFrameResult) => record.frameFileName),
    page.results.map((record: PersistedLocalFrameResult) => record.frameSha256),
  );
  if (resolved.length !== page.results.length) throw new Error('LOCAL_PRESENTATION_PAGE_INCOMPLETE');

  const frames = page.results.map((record, index) => {
    const file = resolved[index];
    if (file.frameFileName !== record.frameFileName ||
        file.sha256.toLowerCase() !== record.frameSha256.toLowerCase()) {
      throw new Error('LOCAL_PRESENTATION_FRAME_INTEGRITY_FAILED');
    }
    const frame: SavedEvidenceFrame = {
      index: record.sequence,
      timestampSeconds: record.timestampMs / 1000,
      timestampBasis: 'actual',
      width: file.width,
      height: file.height,
      imageFileName: record.frameFileName,
      sha256: record.frameSha256,
      uri: file.uri,
    };
    return { frame, result: record.result };
  });

  return {
    pageIndex: page.pageIndex,
    pageCount: page.pageCount,
    totalResults: page.totalResults,
    frames,
  };
}
