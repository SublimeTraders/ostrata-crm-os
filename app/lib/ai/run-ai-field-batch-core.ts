import type { NotificationLocale } from "@/lib/notifications/email-helpers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { runAiFieldBatchJobUntilDone } from "@/lib/ai/run-ai-field-batch-job";

export async function runAiFieldBatchJobCore(input: {
  organizationId: string;
  userId: string;
  jobId: string;
  locale?: NotificationLocale | string | null;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  await runAiFieldBatchJobUntilDone(supabase, input);
}
