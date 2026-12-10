-- Soft-unlist only: drop kill-switch status from plugins catalog.
-- Existing subscribers keep access when a plugin is moved to draft.

UPDATE public.plugins SET status = 'draft' WHERE status = 'disabled';

ALTER TABLE public.plugins DROP CONSTRAINT plugins_status_check;
ALTER TABLE public.plugins
  ADD CONSTRAINT plugins_status_check
  CHECK (status = ANY (ARRAY['draft'::text, 'published'::text]));

COMMENT ON COLUMN public.plugins.status IS
  'draft = not listed (existing subscribers keep access), published = visible in catalog.';
