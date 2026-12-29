export type IncidentType =
  | 'OFFSIDE'
  | 'FOUL'
  | 'HANDBALL'
  | 'PENALTY'
  | 'GOAL_VALIDITY'
  | 'VIOLENT_CONDUCT'
  | 'DOGSO'
  | 'BALL_OUT'
  | 'OTHER';

export type ReadinessStatus =
  | 'EVIDENCE_INTEGRITY_FAILED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE'
  | 'REFEREE_MODEL_NOT_VALIDATED'
  | 'REVIEW_READY';

export interface OffsideGeometryEvidence {
  cameraCalibrationVerified: boolean;
  pitchPlaneMappingVerified: boolean;
  ballContactMomentVerified: boolean;
  secondLastOpponentContextVerified: boolean;
  relevantBodyPartsVisible: boolean;
  measurementUncertaintyWithinTolerance: boolean;
  maxPositionUncertaintyPixels?: number;
  allowedPositionUncertaintyPixels?: number;
}

export interface EvidenceGateInput {
  incidentType: IncidentType;
  sourceIntegrityVerified: boolean;
  usableFrameCount: number;
  sourceTimestampsVerified: boolean;
  relevantMomentVerified: boolean;
  unobstructedRelevantView: boolean;
  independentViewAvailable: boolean;
  specializedModelValidated: boolean;
  modelMatchesIncidentType: boolean;
  modelCalibrationPassed: boolean;
  humanReviewAvailable: boolean;
  offside?: OffsideGeometryEvidence;
}

export interface EvidenceGateResult {
  status: ReadinessStatus;
  verdictPermitted: false;
  humanReviewRequired: false;
  reasons: readonly string[];
  missingEvidence: readonly string[];
  decision: 'NO_AUTOMATED_REFEREE_VERDICT';
}

export const INCIDENT_TYPES: readonly IncidentType[];
export const READINESS_STATUSES: readonly ReadinessStatus[];
export function evaluateDecisionReadiness(input: EvidenceGateInput): EvidenceGateResult;
