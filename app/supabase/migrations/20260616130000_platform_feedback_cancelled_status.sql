-- Add cancelled status for user-withdrawn feedback tickets.

ALTER TABLE public.platform_feedback_tickets
  DROP CONSTRAINT IF EXISTS platform_feedback_tickets_status_check;

ALTER TABLE public.platform_feedback_tickets
  ADD CONSTRAINT platform_feedback_tickets_status_check CHECK (
    status IN ('new', 'taken_into_account', 'working', 'cancelled', 'closed')
  );

DROP INDEX IF EXISTS public.platform_feedback_tickets_status_idx;

CREATE INDEX platform_feedback_tickets_status_idx
  ON public.platform_feedback_tickets (status)
  WHERE status NOT IN ('closed', 'cancelled');
