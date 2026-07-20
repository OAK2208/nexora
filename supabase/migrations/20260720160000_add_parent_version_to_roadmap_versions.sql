-- Migration: Add parent_version_id and adaptation_reason columns to roadmap_versions
-- To support adaptation auditing, parent-child version relationships, and adaptation tracking.

ALTER TABLE public.roadmap_versions 
  ADD COLUMN parent_version_id uuid REFERENCES public.roadmap_versions(id) ON DELETE SET NULL,
  ADD COLUMN adaptation_reason text;

COMMENT ON COLUMN public.roadmap_versions.parent_version_id IS 'Reference to the parent roadmap version that was adapted to create this version.';
COMMENT ON COLUMN public.roadmap_versions.adaptation_reason IS 'The reason why the roadmap was adapted (e.g. falling_behind, schedule_constraint_update, ahead_of_schedule).';

-- Create an index to support parent-child version lookups efficiently
CREATE INDEX IF NOT EXISTS idx_roadmap_versions_parent_id ON public.roadmap_versions(parent_version_id);
