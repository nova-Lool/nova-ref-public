export type IfabRulesetResolution = {
  status: 'UNVERIFIED_RULESET' | 'RULESET_SELECTED_METADATA_ONLY';
  edition: string | null;
  effectiveFrom: string | null;
  sourceStatus: string;
  reason: string;
  missing: readonly string[];
  legalAssessmentPermitted: false;
  selectedBy?: string;
  transitionReview?: Readonly<{reviewerId:string;verifiedAt:string;evidenceUrl:string}>;
  sourceUrls?: Readonly<{english:string;arabic:string;index:string}>;
  warning?: string;
};
export function resolveIfabRuleset(input: {
  matchDate?: string;
  competitionStartDate?: string;
  competitionEndDate?: string;
  transitionDecision?: 'ADOPTED_2026_27'|'DELAYED_UNTIL_COMPETITION_END';
  transitionEvidenceUrl?: string;
  transitionVerifiedBy?: string;
  transitionVerifiedAt?: string;
}): IfabRulesetResolution;
export function validateIfabCitation(input: Record<string, unknown>): {
  valid: boolean;
  status: string;
  legalAssessmentPermitted: false;
  error?: string;
  citation?: Record<string, unknown>;
  warning?: string;
};
