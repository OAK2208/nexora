-- Migration: Add started_at column to tasks table to support task start history
ALTER TABLE public.tasks ADD COLUMN started_at timestamptz;
COMMENT ON COLUMN public.tasks.started_at IS 'Set when status transitions to "in_progress". NULL otherwise or reset.';
