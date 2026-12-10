export const CLASSIFICATIONS = {
  KNOWN_MALICIOUS: 'Known Malicious',
  SUSPICIOUS: 'Suspicious',
  NO_KNOWN_THREAT: 'No Known Threat Found',
  UNKNOWN: 'Unknown / Unable to Check',
};

export const THREAT_INTEL_STATUS = {
  COMPLETED: 'completed',
  PARTIAL: 'partial',
  MISSING_API_KEY: 'missing_api_key',
  TIMEOUT: 'timeout',
  RATE_LIMITED: 'rate_limited',
  UNAVAILABLE: 'unavailable',
  SKIPPED: 'skipped',
};

// Simple outcome for callers that only need a pass/flag decision.
export const VERDICTS = {
  PASS: 'PASS',
  FLAGGED: 'FLAGGED',
  UNVERIFIED: 'UNVERIFIED',
  INVALID: 'INVALID',
};

export function verdictForClassification(classification) {
  switch (classification) {
    case CLASSIFICATIONS.NO_KNOWN_THREAT:
      return VERDICTS.PASS;
    case CLASSIFICATIONS.KNOWN_MALICIOUS:
    case CLASSIFICATIONS.SUSPICIOUS:
      return VERDICTS.FLAGGED;
    default:
      return VERDICTS.UNVERIFIED;
  }
}
