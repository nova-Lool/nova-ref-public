import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveIfabRuleset, validateIfabCitation } from '../src/laws/ifabRulesetResolver.mjs';

test('selects 2026/27 for a competition beginning after effective date', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-08-01'});
  assert.equal(result.status,'RULESET_SELECTED_METADATA_ONLY');
  assert.equal(result.edition,'2026/27');
  assert.equal(result.legalAssessmentPermitted,false);
});

test('explains that match and competition metadata have not been collected', () => {
  const result = resolveIfabRuleset({});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'MATCH_AND_COMPETITION_METADATA_NOT_COLLECTED');
  assert.deepEqual(result.missing,['matchDate','competitionStartDate']);
});

test('fails closed when match date is before registered edition', () => {
  const result = resolveIfabRuleset({matchDate:'2026-06-30',competitionStartDate:'2026-06-01'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'HISTORICAL_EDITION_NOT_REGISTERED');
});

test('requires documented competition transition decision', () => {
  const result = resolveIfabRuleset({matchDate:'2026-07-10',competitionStartDate:'2026-05-01'});
  assert.equal(result.reason,'COMPETITION_TRANSITION_DECISION_NOT_VERIFIED');
});

test('requires official competition evidence for early adoption', () => {
  const result = resolveIfabRuleset({matchDate:'2026-07-10',competitionStartDate:'2026-05-01',transitionDecision:'ADOPTED_2026_27'});
  assert.equal(result.reason,'COMPETITION_TRANSITION_EVIDENCE_MISSING');
});

test('does not select 2026/27 while a competition explicitly delays implementation', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-05-01',competitionEndDate:'2026-12-01',transitionDecision:'DELAYED_UNTIL_COMPETITION_END',transitionEvidenceUrl:'https://example.org/competition-rules',transitionVerifiedBy:'reviewer-1',transitionVerifiedAt:'2026-07-02'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_RETAINED_PREVIOUS_EDITION');
});


test('HTTPS evidence URL alone cannot verify a competition transition', () => {
  const result = resolveIfabRuleset({
    matchDate:'2026-07-10',
    competitionStartDate:'2026-05-01',
    transitionDecision:'ADOPTED_2026_27',
    transitionEvidenceUrl:'https://example.org/anything'
  });
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_TRANSITION_HUMAN_REVIEW_REQUIRED');
});

test('requires a dated human review for a competition transition', () => {
  const result = resolveIfabRuleset({
    matchDate:'2026-07-10',
    competitionStartDate:'2026-05-01',
    transitionDecision:'ADOPTED_2026_27',
    transitionEvidenceUrl:'https://example.org/official-rules',
    transitionVerifiedBy:'reviewer-1'
  });
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_TRANSITION_VERIFICATION_DATE_REQUIRED');
});

test('rejects a competition start date after the match date', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-08-11'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_START_AFTER_MATCH_DATE');
});

test('rejects a competition end date before its start date', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-08-01',competitionEndDate:'2026-07-31'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_END_BEFORE_START');
});

test('rejects a match date after the competition end date', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-08-01',competitionEndDate:'2026-08-09'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'MATCH_AFTER_COMPETITION_END');
});

test('records the reviewer evidence when a transition was manually reviewed', () => {
  const result = resolveIfabRuleset({
    matchDate:'2026-07-10',
    competitionStartDate:'2026-05-01',
    transitionDecision:'ADOPTED_2026_27',
    transitionEvidenceUrl:'https://example.org/official-rules',
    transitionVerifiedBy:'reviewer-1',
    transitionVerifiedAt:'2026-07-02'
  });
  assert.equal(result.status,'RULESET_SELECTED_METADATA_ONLY');
  assert.equal(result.selectedBy,'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION');
  assert.equal(result.transitionReview.reviewerId,'reviewer-1');
  assert.equal(result.legalAssessmentPermitted,false);
});

test('citation accepts official IFAB source but remains index-only by default', () => {
  const result = validateIfabCitation({governingBody:'IFAB',edition:'2026/27',lawNumber:11,sectionNumber:'11.1',sourceUrl:'https://www.theifab.com/laws/latest/offside/',sourceCheckedAt:'2026-12-27'});
  assert.equal(result.valid,true);
  assert.equal(result.status,'SOURCE_INDEX_VERIFIED');
  assert.equal(result.legalAssessmentPermitted,false);
  assert.equal(result.citation.legalTextStored,false);
});

test('rejects non-IFAB source even when citation otherwise looks valid', () => {
  const result = validateIfabCitation({governingBody:'IFAB',edition:'2026/27',lawNumber:11,sectionNumber:'11.1',sourceUrl:'https://example.com/law',sourceCheckedAt:'2026-12-27'});
  assert.equal(result.valid,false);
  assert.equal(result.error,'SOURCE_MUST_BE_OFFICIAL_IFAB');
});

test('section verification requires reviewer and evidence; never auto-promotes', () => {
  const result = validateIfabCitation({governingBody:'IFAB',edition:'2026/27',lawNumber:11,sectionNumber:'11.1',sourceUrl:'https://www.theifab.com/laws/latest/offside/',sourceCheckedAt:'2026-12-27',sectionVerified:true});
  assert.equal(result.status,'SOURCE_INDEX_VERIFIED');
});
