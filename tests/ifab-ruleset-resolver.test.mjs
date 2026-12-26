import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveIfabRuleset, validateIfabCitation } from '../src/laws/ifabRulesetResolver.mjs';

test('selects 2026/27 for a competition beginning after effective date', () => {
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-08-01'});
  assert.equal(result.status,'RULESET_SELECTED_METADATA_ONLY');
  assert.equal(result.edition,'2026/27');
  assert.equal(result.legalAssessmentPermitted,false);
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
  const result = resolveIfabRuleset({matchDate:'2026-08-10',competitionStartDate:'2026-05-01',competitionEndDate:'2026-12-01',transitionDecision:'DELAYED_UNTIL_COMPETITION_END',transitionEvidenceUrl:'https://example.org/competition-rules'});
  assert.equal(result.status,'UNVERIFIED_RULESET');
  assert.equal(result.reason,'COMPETITION_RETAINED_PREVIOUS_EDITION');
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
