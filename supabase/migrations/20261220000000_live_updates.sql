-- Announces changes so every open device updates by itself.
-- Row Level Security still applies: devices only hear about their own user's rows.
alter publication supabase_realtime
  add table public.projects, public.project_logs, public.todos, public.project_order;
