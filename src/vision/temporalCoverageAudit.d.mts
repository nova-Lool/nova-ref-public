export type TemporalTimestampBasis = 'actual' | 'requested';
export interface TemporalCoverageFrame {
  timestampSeconds: number;
  timestampBasis: TemporalTimestampBasis;
}
export interface TemporalCoverageOptions {
  maxAllowedGapSeconds?: number;
  expectedDurationSeconds?: number | null;
  boundaryToleranceSeconds?: number;
}
export type TemporalCoverageStatus =
  | 'NO_TEMPORAL_COVERAGE'
  | 'TEMPORAL_COVERAGE_UNVERIFIABLE'
  | 'TEMPORAL_COVERAGE_INSUFFICIENT'
  | 'TEMPORAL_COVERAGE_INCOMPLETE'
  | 'TEMPORAL_BOUNDARY_INCOMPLETE'
  | 'SAMPLED_TEMPORAL_COVERAGE_ONLY';
export interface TemporalCoverageAudit {
  status: TemporalCoverageStatus;
  frameCount: number;
  actualTimestampCount: number;
  maxObservedGapSeconds: number | null;
  maxAllowedGapSeconds: number;
  gapsOverLimit: number;
  firstTimestampSeconds: number | null;
  lastTimestampSeconds: number | null;
  expectedDurationSeconds: number | null;
  startBoundaryGapSeconds: number | null;
  endBoundaryGapSeconds: number | null;
  boundaryToleranceSeconds: number;
  boundaryCoverage: 'UNKNOWN' | 'NOT_COVERED' | 'WITHIN_TOLERANCE' | 'BOUNDARY_GAP';
  verdictPermitted: false;
  limitations: readonly string[];
}
export function auditTemporalCoverage(
  frames: readonly TemporalCoverageFrame[],
  options?: TemporalCoverageOptions,
): Readonly<TemporalCoverageAudit>;
