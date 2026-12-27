/**
 * Conservative candidate-window scanner for sparse, generic COCO detections.
 *
 * This is a local triage helper only. Bounding-box proximity is NOT contact,
 * a foul, handball, offside, penalty, or proof of any football event.
 * It cannot satisfy specialist evidence requirements or permit a verdict.
 */
const SUPPORTED_LABELS = new Set(['person', 'sports ball']);

export function scanCandidateWindows(frames, options = {}) {
  const personProximity = options.personProximity ?? 0.055;
  const ballNearPerson = options.ballNearPerson ?? 0.075;
  const minScore = options.minScore ?? 0.35;
  const maxTimeGapSeconds = options.maxTimeGapSeconds ?? 1.5;

  if (!Array.isArray(frames)) throw new TypeError('FRAMES_MUST_BE_ARRAY');
  if (![personProximity, ballNearPerson, minScore, maxTimeGapSeconds].every(Number.isFinite) ||
      personProximity < 0 || personProximity > 1 ||
      ballNearPerson < 0 || ballNearPerson > 1 ||
      minScore < 0 || minScore > 1 || maxTimeGapSeconds <= 0) {
    throw new Error('INVALID_CANDIDATE_SCAN_OPTIONS');
  }

  const ordered = frames.map((frame, inputIndex) => ({ ...frame, inputIndex }))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.inputIndex - b.inputIndex);
  for (const frame of ordered) validateFrame(frame);

  const candidates = [];
  for (const frame of ordered) {
    const people = frame.detections
      .map((detection, detectionIndex) => ({ detection, detectionIndex }))
      .filter(item => item.detection.label === 'person' && item.detection.score >= minScore);
    const balls = frame.detections
      .map((detection, detectionIndex) => ({ detection, detectionIndex }))
      .filter(item => item.detection.label === 'sports ball' && item.detection.score >= minScore);

    for (let i = 0; i < people.length; i += 1) {
      for (let j = i + 1; j < people.length; j += 1) {
        const a = people[i], b = people[j];
        const distance = centerDistance(a.detection, b.detection);
        const overlap = intersectionOverUnion(a.detection, b.detection);
        if (distance <= personProximity || overlap > 0) {
          candidates.push(makeCandidate(frame, 'PERSON_PROXIMITY_CANDIDATE',
            [a, b], Math.min(a.detection.score, b.detection.score), {
              normalizedCenterDistance: round(distance),
              boundingBoxIoU: round(overlap),
              threshold: personProximity,
            }));
        }
      }
    }

    for (const person of people) {
      for (const ball of balls) {
        const distance = pointToBoxDistance(center(ball.detection), person.detection);
        if (distance <= ballNearPerson) {
          candidates.push(makeCandidate(frame, 'BALL_NEAR_PERSON_CANDIDATE',
            [person, ball], Math.min(person.detection.score, ball.detection.score), {
              normalizedPointToBoxDistance: round(distance),
              threshold: ballNearPerson,
            }));
        }
      }
    }
  }

  candidates.sort((a, b) => a.timestampSeconds - b.timestampSeconds ||
    a.candidateType.localeCompare(b.candidateType) ||
    a.frameIndex - b.frameIndex);

  return Object.freeze({
    status: candidates.length ? 'CANDIDATE_WINDOWS_FOUND' : 'NO_CANDIDATE_WINDOWS_IN_SAMPLE',
    scope: 'GENERIC_SPARSE_DETECTION_TRIAGE_ONLY',
    verdictPermitted: false,
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
    candidates: Object.freeze(candidates.map(candidate => Object.freeze(candidate))),
    limitations: Object.freeze([
      'Bounding-box proximity is not proof of physical contact or ball touch.',
      'Sparse generic COCO detections can miss brief events and can produce false candidates.',
      'No pose, body-part, ball trajectory, pitch calibration, law, or incident-specific model is evaluated.',
      'Track identity, player identity, intent, offence, restart, and referee decision are not inferred.',
      'Candidates are triage hints only and cannot populate specialist evidence fields.',
    ]),
  });
}

function validateFrame(frame) {
  if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
      !Number.isInteger(frame.index) || frame.index < 0 ||
      !['actual', 'requested'].includes(frame.timestampBasis) ||
      !Array.isArray(frame.detections)) throw new Error('INVALID_CANDIDATE_SCAN_FRAME');
  for (const d of frame.detections) {
    if (!SUPPORTED_LABELS.has(d.label) ||
        ![d.x, d.y, d.width, d.height, d.score].every(Number.isFinite) ||
        d.width <= 0 || d.height <= 0 || d.score < 0 || d.score > 1 ||
        d.x < 0 || d.y < 0 || d.x + d.width > 1.000001 ||
        d.y + d.height > 1.000001) throw new Error('INVALID_CANDIDATE_SCAN_DETECTION');
  }
}
function center(d) { return { x: d.x + d.width / 2, y: d.y + d.height / 2 }; }
function centerDistance(a, b) {
  const ca = center(a), cb = center(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}
function pointToBoxDistance(point, box) {
  const dx = Math.max(box.x - point.x, 0, point.x - (box.x + box.width));
  const dy = Math.max(box.y - point.y, 0, point.y - (box.y + box.height));
  return Math.hypot(dx, dy);
}
function intersectionOverUnion(a, b) {
  const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}
function makeCandidate(frame, candidateType, items, confidence, measurements) {
  return {
    candidateId: candidateType + '-frame-' + frame.index + '-detections-' +
      items.map(item => item.detectionIndex).join('-'),
    candidateType,
    frameIndex: frame.index,
    timestampSeconds: frame.timestampSeconds,
    timestampBasis: frame.timestampBasis,
    detectionIndices: items.map(item => item.detectionIndex),
    confidence: round(confidence),
    measurements,
    interpretation: 'UNVERIFIED_VISUAL_PROXIMITY_ONLY',
    specialistEvidence: false,
    verdictPermitted: false,
  };
}
function round(value) { return Math.round(value * 1e6) / 1e6; }
