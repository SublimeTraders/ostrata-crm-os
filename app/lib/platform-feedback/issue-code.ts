import { randomBytes } from "node:crypto";

/** DDMM portion of a platform feedback issue code (e.g. 1606 for 16 June). */
export function buildPlatformFeedbackIssueCodeDatePart(date: Date = new Date()): string {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}${month}`;
}

export function generatePlatformFeedbackIssueCodeSuffix(length = 4): string {
  return randomBytes(Math.ceil(length / 2))
    .toString("hex")
    .slice(0, length)
    .toUpperCase();
}

/** Human-readable issue code without hash prefix (e.g. 1606-A7K2). */
export function generatePlatformFeedbackIssueCode(date: Date = new Date()): string {
  return `${buildPlatformFeedbackIssueCodeDatePart(date)}-${generatePlatformFeedbackIssueCodeSuffix()}`;
}

export function formatPlatformFeedbackIssueCode(issueCode: string): string {
  const trimmed = issueCode.trim();
  if (!trimmed) return "#";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}
