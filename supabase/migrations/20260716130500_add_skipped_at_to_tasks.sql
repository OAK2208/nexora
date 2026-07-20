-- Migration: Add skipped_at column to tasks table to support task skipping history
ALTER TABLE public.tasks ADD COLUMN skipped_at timestamptz;
comment on column public.tasks.skipped_at is 'Set when status transitions to "skipped". NULL otherwise.';
