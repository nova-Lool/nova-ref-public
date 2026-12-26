/**
 * Resolve the IFAB edition applicable to a match.
 * Metadata-only: this module never embeds or reproduces IFAB law text.
 * A missing competition transition decision fails closed.
 */
import { IFAB_REGISTRY as registry } from './ifabRegistry.mjs';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_HOSTS = new Set(['theifab.com', 'www.theifab.com', 'downloads.theifab.com']);

function validDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function unverified(reason, missing = []) {
  return Object.freeze({
    status: 'UNVERIFIED_RULESET',
    edition: null,
    effectiveFrom: null,
    sourceStatus: 'UNVERIFIED',
    reason,
    missing: Object.freeze(missing),
    legalAssessmentPermitted: false,
  });
}

/**
 * @param {{
 *  matchDate: string,
 *  competitionStartDate?: string,
 *  competitionEndDate?: string,
 *  transitionDecision?: 'ADOPTED_2026_27'|'DELAYED_UNTIL_COMPETITION_END',
 *  transitionEvidenceUrl?: string,
 *  transitionVerifiedBy?: string,
 *  transitionVerifiedAt?: string
 * }} input
 */
export function resolveIfabRuleset(input) {
  if (input && typeof input === 'object' && Object.keys(input).length === 0) {
    return unverified('MATCH_AND_COMPETITION_METADATA_NOT_COLLECTED', ['matchDate', 'competitionStartDate']);
  }
  if (!input || !validDate(input.matchDate)) return unverified('INVALID_OR_MISSING_MATCH_DATE', ['matchDate']);
  const edition = registry.current_edition;
  const effective = edition.effective_from;
  if (input.matchDate < effective) {
    return unverified('HISTORICAL_EDITION_NOT_REGISTERED', ['verified historical IFAB edition for matchDate']);
  }

  if (!validDate(input.competitionStartDate)) {
    return unverified('COMPETITION_START_DATE_REQUIRED_FOR_TRANSITION_CHECK', ['competitionStartDate']);
  }

  if (input.competitionStartDate > input.matchDate) {
    return unverified('COMPETITION_START_AFTER_MATCH_DATE', ['competitionStartDate on or before matchDate']);
  }
  if (input.competitionEndDate !== undefined) {
    if (!validDate(input.competitionEndDate)) return unverified('INVALID_COMPETITION_END_DATE', ['valid competitionEndDate']);
    if (input.competitionEndDate < input.competitionStartDate) {
      return unverified('COMPETITION_END_BEFORE_START', ['competitionEndDate on or after competitionStartDate']);
    }
    if (input.competitionEndDate < input.matchDate) {
      return unverified('MATCH_AFTER_COMPETITION_END', ['competitionEndDate on or after matchDate']);
    }
  }

  if (input.competitionStartDate < effective) {
    if (!['ADOPTED_2026_27', 'DELAYED_UNTIL_COMPETITION_END'].includes(input.transitionDecision)) {
      return unverified('COMPETITION_TRANSITION_DECISION_NOT_VERIFIED', ['documented competition transition decision']);
    }
    if (typeof input.transitionEvidenceUrl !== 'string') {
      return unverified('COMPETITION_TRANSITION_EVIDENCE_MISSING', ['official competition regulation or announcement URL']);
    }
    let url;
    try { url = new URL(input.transitionEvidenceUrl); } catch { return unverified('INVALID_COMPETITION_EVIDENCE_URL'); }
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return unverified('INVALID_COMPETITION_EVIDENCE_URL');
    if (typeof input.transitionVerifiedBy !== 'string' || !input.transitionVerifiedBy.trim()) {
      return unverified('COMPETITION_TRANSITION_HUMAN_REVIEW_REQUIRED', ['reviewer identity confirming the source content and applicability']);
    }
    if (!validDate(input.transitionVerifiedAt)) {
      return unverified('COMPETITION_TRANSITION_VERIFICATION_DATE_REQUIRED', ['transitionVerifiedAt']);
    }
    if (input.transitionVerifiedAt < '2026-07-01' || input.transitionVerifiedAt > input.matchDate) {
      return unverified('COMPETITION_TRANSITION_VERIFICATION_DATE_INVALID', ['verification date on or after 2026-07-01 and not after matchDate']);
    }
    if (input.transitionDecision === 'DELAYED_UNTIL_COMPETITION_END') {
      if (!validDate(input.competitionEndDate)) return unverified('COMPETITION_END_DATE_REQUIRED', ['competitionEndDate']);
      if (input.matchDate <= input.competitionEndDate) {
        return unverified('COMPETITION_RETAINED_PREVIOUS_EDITION', ['verified previous IFAB edition for this competition']);
      }
    }
  }

  return Object.freeze({
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: edition.edition,
    effectiveFrom: effective,
    sourceStatus: edition.verification_status,
    sourceUrls: Object.freeze({
      english: edition.official_english_pdf_url,
      arabic: edition.official_arabic_pdf_url,
      index: edition.official_documents_index_url,
    }),
    selectedBy: input.competitionStartDate < effective ? 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION' : 'MATCH_DATE_AND_COMPETITION_START_DATE',
    ...(input.competitionStartDate < effective ? { transitionReview: Object.freeze({ reviewerId: input.transitionVerifiedBy.trim(), verifiedAt: input.transitionVerifiedAt, evidenceUrl: new URL(input.transitionEvidenceUrl).toString() }) } : {}),
    legalAssessmentPermitted: false,
    warning: 'Edition metadata selected only. Exact law section text must be checked against the official IFAB source for this case.',
  });
}

/**
 * Validate a report citation's metadata. SECTION_VERIFIED is never inferred
 * from the edition index; caller must supply exact manual/source-review evidence.
 */
export function validateIfabCitation(input) {
  if (!input || typeof input !== 'object') return citationFailure('INVALID_CITATION');
  if (input.governingBody !== 'IFAB') return citationFailure('GOVERNING_BODY_MUST_BE_IFAB');
  if (input.edition !== registry.current_edition.edition) return citationFailure('EDITION_NOT_IN_ACTIVE_REGISTRY');
  if (!Number.isInteger(input.lawNumber) || input.lawNumber < 1 || input.lawNumber > 17) {
    return citationFailure('INVALID_LAW_NUMBER');
  }
  const law = registry.laws.find(item => item.law_number === input.lawNumber);
  if (!law) return citationFailure('LAW_NOT_REGISTERED');
  const section = law.sections.find(item => item.section_number === input.sectionNumber);
  if (!section) return citationFailure('SECTION_NOT_REGISTERED');
  if (!validDate(input.sourceCheckedAt)) return citationFailure('SOURCE_CHECK_DATE_REQUIRED');
  let url;
  try { url = new URL(input.sourceUrl); } catch { return citationFailure('INVALID_IFAB_SOURCE_URL'); }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) {
    return citationFailure('SOURCE_MUST_BE_OFFICIAL_IFAB');
  }
  const sectionVerified = input.sectionVerified === true &&
    typeof input.reviewerId === 'string' && input.reviewerId.trim().length > 0 &&
    typeof input.verificationEvidence === 'string' && input.verificationEvidence.trim().length > 0;
  return Object.freeze({
    valid: true,
    status: sectionVerified ? 'SECTION_VERIFIED' : 'SOURCE_INDEX_VERIFIED',
    citation: Object.freeze({
      governingBody: 'IFAB',
      edition: registry.current_edition.edition,
      effectiveFrom: registry.current_edition.effective_from,
      lawNumber: law.law_number,
      lawTitle: law.title_en,
      sectionNumber: section.section_number,
      sectionTitle: section.title_en,
      sourceUrl: url.toString(),
      sourceCheckedAt: input.sourceCheckedAt,
      verificationStatus: sectionVerified ? 'SECTION_VERIFIED' : 'SOURCE_INDEX_VERIFIED',
      reviewerId: sectionVerified ? input.reviewerId : null,
      verificationEvidence: sectionVerified ? input.verificationEvidence : null,
      legalTextStored: false,
    }),
    legalAssessmentPermitted: false,
    warning: 'Citation metadata does not itself establish that the incident meets the legal test.',
  });
}

function citationFailure(error) {
  return Object.freeze({ valid: false, status: 'UNVERIFIED', error, legalAssessmentPermitted: false });
}
