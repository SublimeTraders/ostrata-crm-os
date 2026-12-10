-- Enable live INSERT/DELETE delivery to the notification bell
alter publication supabase_realtime add table public.workspace_notifications;
