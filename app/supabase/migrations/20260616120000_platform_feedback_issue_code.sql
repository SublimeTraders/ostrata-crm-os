-- Replace sequential issue_number with date-based issue_code (DDMM-XXXX).

ALTER TABLE public.platform_feedback_tickets
  ADD COLUMN IF NOT EXISTS issue_code text;

UPDATE public.platform_feedback_tickets AS ticket
SET issue_code = concat(
  to_char(ticket.created_at AT TIME ZONE 'UTC', 'DDMM'),
  '-',
  upper(substr(replace(ticket.id::text, '-', ''), 1, 4))
)
WHERE ticket.issue_code IS NULL;

ALTER TABLE public.platform_feedback_tickets
  ALTER COLUMN issue_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS platform_feedback_tickets_issue_code_idx
  ON public.platform_feedback_tickets (issue_code);

ALTER TABLE public.platform_feedback_tickets
  DROP COLUMN IF EXISTS issue_number;

DROP SEQUENCE IF EXISTS public.platform_feedback_tickets_issue_number_seq;

DROP INDEX IF EXISTS public.platform_feedback_tickets_issue_number_idx;
