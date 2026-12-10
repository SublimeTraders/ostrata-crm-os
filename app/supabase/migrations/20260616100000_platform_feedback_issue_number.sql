-- Sequential issue numbers for platform feedback tickets.

CREATE SEQUENCE IF NOT EXISTS public.platform_feedback_tickets_issue_number_seq;

ALTER TABLE public.platform_feedback_tickets
  ADD COLUMN IF NOT EXISTS issue_number integer;

WITH numbered AS (
  SELECT id, row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.platform_feedback_tickets
)
UPDATE public.platform_feedback_tickets AS ticket
SET issue_number = numbered.rn
FROM numbered
WHERE ticket.id = numbered.id
  AND ticket.issue_number IS NULL;

SELECT setval(
  'public.platform_feedback_tickets_issue_number_seq',
  COALESCE((SELECT MAX(issue_number) FROM public.platform_feedback_tickets), 0),
  true
);

ALTER TABLE public.platform_feedback_tickets
  ALTER COLUMN issue_number SET DEFAULT nextval('public.platform_feedback_tickets_issue_number_seq');

ALTER TABLE public.platform_feedback_tickets
  ALTER COLUMN issue_number SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS platform_feedback_tickets_issue_number_idx
  ON public.platform_feedback_tickets (issue_number);
