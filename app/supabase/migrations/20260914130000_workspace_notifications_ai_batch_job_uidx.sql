DELETE FROM public.workspace_notifications AS extra
WHERE extra.type = 'ai_field_batch'
  AND extra.metadata ? 'jobId'
  AND extra.ctid NOT IN (
    SELECT MIN(kept.ctid)
    FROM public.workspace_notifications AS kept
    WHERE kept.type = 'ai_field_batch'
      AND kept.metadata ? 'jobId'
    GROUP BY kept.user_id, kept.metadata ->> 'jobId'
  );

CREATE UNIQUE INDEX IF NOT EXISTS workspace_notifications_ai_batch_job_uidx
  ON public.workspace_notifications (user_id, ((metadata ->> 'jobId')))
  WHERE type = 'ai_field_batch' AND (metadata ? 'jobId');

COMMENT ON INDEX public.workspace_notifications_ai_batch_job_uidx IS
  'One in-app notification per AI field batch job per recipient.';
