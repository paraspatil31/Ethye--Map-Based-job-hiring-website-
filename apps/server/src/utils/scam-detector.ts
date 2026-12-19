/**
 * Heuristic detector for job scam signals in India.
 * Flags registration fees, security deposit demands, pay-to-work, and MLM scams.
 */

const SCAM_PATTERNS: RegExp[] = [
  /registration\s*(fee|charges?|amount)/i,
  /security\s*(deposit|charges?|amount)/i,
  /uniform\s*(charges?|fee|money)/i,
  /processing\s*(fee|charges?|cost)/i,
  /pay\s*(first|before\s*joining|before\s*interview)/i,
  /send\s*money\s*on\s*(gpay|phonepe|paytm)/i,
  /laptop\s*(deposit|charges?)/i,
  /training\s*(fee|charges?)/i,
  /earn\s*(50000|1\s*lakh|unlimited)\s*daily/i,
  /click\s*link\s*to\s*earn/i,
  /whatsapp\s*task\s*daily\s*income/i,
];

export interface ScamCheckResult {
  isSuspicious: boolean;
  matchedPatterns: string[];
  severity: "none" | "low" | "high";
}

export function detectScamContent(text: string): ScamCheckResult {
  if (!text) {
    return { isSuspicious: false, matchedPatterns: [], severity: "none" };
  }

  const matchedPatterns: string[] = [];
  for (const pattern of SCAM_PATTERNS) {
    if (pattern.test(text)) {
      matchedPatterns.push(pattern.source);
    }
  }

  const isSuspicious = matchedPatterns.length > 0;
  const severity = matchedPatterns.length >= 2 ? "high" : matchedPatterns.length === 1 ? "low" : "none";

  return {
    isSuspicious,
    matchedPatterns,
    severity,
  };
}
