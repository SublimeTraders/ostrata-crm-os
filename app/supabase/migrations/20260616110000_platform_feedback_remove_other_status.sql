-- Remove deprecated "other" feedback ticket status.

UPDATE public.platform_feedback_tickets
SET
  status = 'taken_into_account',
  updated_at = now()
WHERE status = 'other';

ALTER TABLE public.platform_feedback_tickets
  DROP CONSTRAINT IF EXISTS platform_feedback_tickets_status_check;

ALTER TABLE public.platform_feedback_tickets
  ADD CONSTRAINT platform_feedback_tickets_status_check CHECK (
    status IN ('new', 'taken_into_account', 'working', 'closed')
  );
