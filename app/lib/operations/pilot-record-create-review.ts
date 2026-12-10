import type { PilotRecordCreatedMeta } from "@/lib/operations/types";

/** Whether the user confirmed the new record (leaves create-review footer). */
export function isPilotRecordCreateReviewComplete(
  meta: PilotRecordCreatedMeta,
): boolean {
  return meta.reviewFinalized === true;
}

/** Whether the user cancelled create-review (record discarded). */
export function isPilotRecordCreateReviewDiscarded(
  meta: PilotRecordCreatedMeta,
): boolean {
  return meta.reviewDiscarded === true;
}
