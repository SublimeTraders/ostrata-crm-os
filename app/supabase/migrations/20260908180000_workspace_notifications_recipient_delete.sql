-- Recipients must be able to hard-delete their own in-app notifications.
-- Without this policy, DELETE silently affects 0 rows under RLS and items reappear on refresh.

CREATE POLICY workspace_notifications_recipient_delete ON public.workspace_notifications
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());
