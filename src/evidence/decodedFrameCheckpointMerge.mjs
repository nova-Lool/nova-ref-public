/**
 * Merge the cumulative verified checkpoint snapshot returned by
 * decodeNextLocalEvidenceBatch without duplicating earlier frames in memory.
 * A sequence may be repeated only when its PTS and SHA-256 are identical.
 */
export function mergeDecodedFrameCheckpoints(checkpointsBySequence, incomingFrames) {
  if (!(checkpointsBySequence instanceof Map) || !Array.isArray(incomingFrames)) {
    throw new TypeError('INVALID_DECODED_CHECKPOINT_COLLECTION');
  }

  for (const frame of incomingFrames) {
    if (!frame || !Number.isInteger(frame.sequence) || frame.sequence < 1 ||
        !Number.isInteger(frame.timestampUs) || frame.timestampUs < 0 ||
        typeof frame.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(frame.sha256)) {
      throw new Error('INVALID_DECODED_CHECKPOINT_FRAME');
    }

    const existing = checkpointsBySequence.get(frame.sequence);
    if (existing && (
      existing.timestampUs !== frame.timestampUs ||
      existing.sha256.toLowerCase() !== frame.sha256.toLowerCase()
    )) {
      throw new Error('LOCAL_DECODE_CHECKPOINT_CONFLICT');
    }
    if (!existing) checkpointsBySequence.set(frame.sequence, frame);
  }

  return checkpointsBySequence.size;
}

export function getOrderedDecodedFrameCheckpoints(checkpointsBySequence) {
  if (!(checkpointsBySequence instanceof Map)) {
    throw new TypeError('INVALID_DECODED_CHECKPOINT_COLLECTION');
  }
  return [...checkpointsBySequence.values()].sort((a, b) => a.sequence - b.sequence);
}
