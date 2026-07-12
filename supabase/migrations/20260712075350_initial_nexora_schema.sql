-- =============================================================================
-- Nexora — Phase 4: Initial Database Schema & Security Foundation
-- =============================================================================
-- This migration establishes the complete V1 PostgreSQL schema for Nexora,
-- an adaptive AI learning and career roadmap platform.
--
-- Domain areas covered:
--   1. Identity & Profile
--   2. Goals & Planning
--   3. Skills Catalog
--   4. Roadmaps (Roadmap → Version → Phase → Week → Task, Milestones)
--   5. Roadmap Adaptation
--   6. AI Mentor Conversations
--
-- Design principles:
--   - UUID primary keys via gen_random_uuid()
--   - TEXT + CHECK constraints for lifecycle states (easier evolution than enums)
--   - Partial unique indexes for structural invariants
--   - RLS enabled on all application tables
--   - Ownership-based RLS policies (direct and indirect)
--   - No stored derived data (progress %, overdue, milestone achievement)
--   - Historical data preserved via RESTRICT referential actions
-- =============================================================================


-- =============================================================================
-- 1. EXTENSIONS
-- =============================================================================
-- pgcrypto provides gen_random_uuid(); available by default in Supabase but
-- we ensure it explicitly for migration reproducibility.
create extension if not exists "pgcrypto" with schema "extensions";


-- =============================================================================
-- 2. TABLES — Identity & Profile
-- =============================================================================

-- User Profile: The Nexora application identity, linked 1:1 to auth.users.
-- The profile id IS the auth.users id — no separate surrogate key.
create table public.user_profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text,
  current_status text check (current_status in (
    'student', 'career_pivot', 'self_taught', 'early_career', 'other'
  )),
  general_experience_level text check (general_experience_level in (
    'no_experience', 'beginner', 'intermediate', 'advanced'
  )),
  onboarding_status text not null default 'incomplete' check (onboarding_status in (
    'incomplete', 'completed'
  )),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.user_profiles is
  'Nexora application profile. Linked 1:1 to auth.users. Owns all user data.';

-- Learning Availability: Per-day time budget rows (normalized, not JSON array).
-- total_weekly_hours is derived by SUM(hours_available) across the user's rows.
create table public.learning_availability_days (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.user_profiles(id) on delete cascade,
  day_of_week     smallint not null check (day_of_week between 0 and 6),
  -- 0=Sunday, 1=Monday, ..., 6=Saturday
  hours_available numeric(4,2) not null check (hours_available > 0),
  -- e.g. 2.50 hours; numeric allows half-hour precision

  constraint uq_user_day unique (user_id, day_of_week)
);

comment on table public.learning_availability_days is
  'Per-day learning time budget. One row per active learning day. total_weekly_hours is derived.';
comment on column public.learning_availability_days.day_of_week is
  '0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday';


-- =============================================================================
-- 3. TABLES — Goals & Planning
-- =============================================================================

create table public.goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.user_profiles(id) on delete cascade,
  career_track    text not null,
  -- Free text for V1; allows future track additions without migration.
  status          text not null default 'draft' check (status in (
    'draft', 'active', 'paused', 'completed', 'archived'
  )),
  user_priority   text not null default 'medium' check (user_priority in (
    'high', 'medium', 'low'
  )),
  target_deadline date,
  -- Optional calendar deadline (e.g. placement season start date).
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.goals is
  'A career/learning goal the user is pursuing. Multiple active goals per user allowed.';

-- Goal Time Allocation: How many minutes per week the user allocates to this goal.
-- 1:1 with goals — goal_id is both PK and FK.
create table public.goal_time_allocations (
  goal_id                 uuid primary key references public.goals(id) on delete cascade,
  allocated_weekly_minutes integer not null check (allocated_weekly_minutes > 0),
  created_at              timestamptz not null default now()
);

comment on table public.goal_time_allocations is
  'Weekly time allocation for a goal. Sum across active goals must not exceed global availability (enforced at application layer).';


-- =============================================================================
-- 4. TABLES — Skills Catalog
-- =============================================================================

-- Skills: Global taxonomy. Canonical skills are system-defined; custom skills
-- are user-created. Custom skills have created_by_user_id set.
create table public.skills (
  id                  uuid primary key default gen_random_uuid(),
  skill_name          text not null,
  is_canonical        boolean not null default true,
  created_by_user_id  uuid references public.user_profiles(id) on delete set null,
  -- NULL for canonical skills; set for custom user-entered skills.
  created_at          timestamptz not null default now()
);

comment on table public.skills is
  'Global skill taxonomy. Canonical (system) skills and custom (user-created) skills.';

-- User Skills: Skills a user possesses with proficiency level.
create table public.user_skills (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.user_profiles(id) on delete cascade,
  skill_id          uuid not null references public.skills(id) on delete restrict,
  proficiency_level text not null default 'no_experience' check (proficiency_level in (
    'no_experience', 'beginner', 'intermediate', 'advanced'
  )),
  last_assessed_at  timestamptz not null default now(),

  constraint uq_user_skill unique (user_id, skill_id)
);

comment on table public.user_skills is
  'User-skill proficiency records. One row per user-skill pair.';

-- Goal-Relevant Skills: Associates skills with specific goals.
create table public.goal_relevant_skills (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  skill_id    uuid not null references public.skills(id) on delete restrict,
  importance  text not null default 'required' check (importance in (
    'required', 'nice_to_have'
  )),
  created_at  timestamptz not null default now(),

  constraint uq_goal_skill unique (goal_id, skill_id)
);

comment on table public.goal_relevant_skills is
  'Skills relevant to a specific goal with importance classification.';


-- =============================================================================
-- 5. TABLES — Roadmaps
-- =============================================================================

-- Roadmap: One logical roadmap per goal (V1 invariant).
create table public.roadmaps (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete restrict,
  -- RESTRICT: Cannot delete a goal that has a roadmap; archive the goal instead.
  created_at  timestamptz not null default now(),

  constraint uq_goal_roadmap unique (goal_id)
  -- Enforces: one roadmap per goal.
);

comment on table public.roadmaps is
  'One logical roadmap per goal. Contains multiple sequential versions.';

-- Roadmap Version: A structural snapshot. Only one may be "current" per roadmap.
create table public.roadmap_versions (
  id                      uuid primary key default gen_random_uuid(),
  roadmap_id              uuid not null references public.roadmaps(id) on delete restrict,
  -- RESTRICT: Cannot delete a roadmap with versions; preserves history.
  version_number          integer not null check (version_number > 0),
  status                  text not null default 'generating' check (status in (
    'generating', 'ready', 'current', 'superseded', 'failed'
  )),
  estimated_total_weeks   integer,
  personalized_rationale  text,
  -- Text explaining why this structure matches the user profile.
  activated_at            timestamptz,
  -- When this version became "current". NULL if never activated.
  created_at              timestamptz not null default now(),

  constraint uq_roadmap_version_number unique (roadmap_id, version_number)
  -- Enforces: version numbers unique within a roadmap.
);

-- CRITICAL INVARIANT: At most one "current" version per roadmap.
-- Partial unique index enforces this without triggers.
create unique index uq_roadmap_current_version
  on public.roadmap_versions (roadmap_id)
  where (status = 'current');

comment on table public.roadmap_versions is
  'Versioned roadmap snapshot. Only one version per roadmap may have status=current (enforced by partial unique index).';

-- Phase: A logical segment within a roadmap version.
create table public.phases (
  id                    uuid primary key default gen_random_uuid(),
  roadmap_version_id    uuid not null references public.roadmap_versions(id) on delete cascade,
  position              integer not null check (position > 0),
  title                 text not null,
  phase_objective       text,
  -- High-level description of the phase's educational target.
  created_at            timestamptz not null default now(),

  constraint uq_phase_position unique (roadmap_version_id, position)
);

comment on table public.phases is
  'Logical roadmap segment (e.g. "Phase 1: Web Foundations"). Ordered by position within a version.';

-- Week: A chronological study unit within a phase.
create table public.weeks (
  id                uuid primary key default gen_random_uuid(),
  phase_id          uuid not null references public.phases(id) on delete cascade,
  position          integer not null check (position > 0),
  -- Week number relative to the phase.
  planned_start_date date,
  -- Calendar date when this week's work should begin.
  created_at        timestamptz not null default now(),

  constraint uq_week_position unique (phase_id, position)
);

comment on table public.weeks is
  'Chronological study unit within a phase. Ordered by position.';

-- Task: The smallest actionable learning unit.
create table public.tasks (
  id                          uuid primary key default gen_random_uuid(),
  week_id                     uuid not null references public.weeks(id) on delete cascade,
  position                    integer not null check (position > 0),
  task_name                   text not null,
  task_type                   text not null check (task_type in (
    'conceptual_reading', 'video_tutorial', 'practice_activity', 'code_exercise'
  )),
  status                      text not null default 'not_started' check (status in (
    'not_started', 'in_progress', 'completed', 'skipped'
  )),
  -- "Overdue" is NOT stored; it is derived from planned_date + status.
  estimated_duration_minutes  integer check (estimated_duration_minutes >= 0),
  -- Optional estimated time. NULL if unknown. 0 allowed for trivial tasks.
  planned_date                date,
  -- Scheduled calendar date for this task.
  completed_at                timestamptz,
  -- Set when status transitions to "completed". NULL otherwise.
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),

  constraint uq_task_position unique (week_id, position)
);

comment on table public.tasks is
  'Smallest actionable learning unit. Status is user-driven. Overdue is derived, not stored.';
comment on column public.tasks.status is
  'Stored states: not_started, in_progress, completed, skipped. Overdue/due_today are derived.';

-- Milestone: A meaningful checkpoint (not an executable task).
create table public.milestones (
  id                    uuid primary key default gen_random_uuid(),
  roadmap_version_id    uuid not null references public.roadmap_versions(id) on delete cascade,
  phase_id              uuid references public.phases(id) on delete cascade,
  -- Optional: milestone can be version-level or phase-level.
  milestone_name        text not null,
  description           text,
  required_tasks_count  integer check (required_tasks_count >= 0),
  -- Number of tasks that must be completed to unlock. is_achieved is derived.
  created_at            timestamptz not null default now()
);

comment on table public.milestones is
  'Roadmap checkpoint. is_achieved is derived from task completion, not stored.';


-- =============================================================================
-- 6. TABLES — Roadmap Adaptation
-- =============================================================================

create table public.adaptation_proposals (
  id                    uuid primary key default gen_random_uuid(),
  source_version_id     uuid not null references public.roadmap_versions(id) on delete restrict,
  -- The version being adapted. RESTRICT: preserve proposal history.
  resulting_version_id  uuid references public.roadmap_versions(id) on delete set null,
  -- The new version created when accepted. NULL until accepted.
  trigger_reason        text not null,
  -- E.g. 'schedule_constraint_update', 'falling_behind', 'ahead_of_schedule'
  status                text not null default 'proposed' check (status in (
    'proposed', 'accepted', 'rejected', 'expired'
  )),
  proposed_changes      jsonb,
  -- Structured summary of the delta. Genuinely variable structure justifies jsonb.
  proposed_at           timestamptz not null default now(),
  decided_at            timestamptz
  -- Set when user accepts/rejects. NULL while proposed.
);

comment on table public.adaptation_proposals is
  'Proposed roadmap modifications requiring explicit user approval. AI mentor cannot mutate roadmaps directly.';
comment on column public.adaptation_proposals.proposed_changes is
  'Structured delta summary (jsonb). Variable structure per adaptation type.';


-- =============================================================================
-- 7. TABLES — AI Mentor
-- =============================================================================

-- Mentor Conversation: An isolated chat thread.
create table public.mentor_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.user_profiles(id) on delete cascade,
  goal_id     uuid references public.goals(id) on delete set null,
  -- Optional goal context for the conversation.
  task_id     uuid references public.tasks(id) on delete set null,
  -- Optional task context for the conversation.
  title       text,
  created_at  timestamptz not null default now()
);

comment on table public.mentor_conversations is
  'AI Mentor conversation thread. Provider-independent. Optional goal/task context.';

-- Mentor Message: A single exchange within a conversation.
create table public.mentor_messages (
  id                uuid primary key default gen_random_uuid(),
  conversation_id   uuid not null references public.mentor_conversations(id) on delete cascade,
  role              text not null check (role in ('user', 'assistant', 'system')),
  content           text not null,
  sent_at           timestamptz not null default now()
);

comment on table public.mentor_messages is
  'Single message in a mentor conversation. Provider-independent storage.';


-- =============================================================================
-- 8. INDEXES
-- =============================================================================
-- Only indexes not already created by PRIMARY KEY or UNIQUE constraints.

-- Goals: dashboard query "my active goals"
create index idx_goals_user_status on public.goals (user_id, status);

-- Roadmap versions: find current version for a roadmap
-- (The partial unique index uq_roadmap_current_version covers the current lookup.
--  This composite index supports broader version listing queries.)
create index idx_roadmap_versions_roadmap_status
  on public.roadmap_versions (roadmap_id, status);

-- Tasks: "today's tasks" — find tasks by planned date and status
create index idx_tasks_planned_date_status
  on public.tasks (planned_date, status);

-- Mentor conversations: user's conversation list
create index idx_mentor_conversations_user
  on public.mentor_conversations (user_id);

-- Mentor messages: chronological retrieval within a conversation
create index idx_mentor_messages_conversation_sent
  on public.mentor_messages (conversation_id, sent_at);

-- Adaptation proposals: proposals for a specific source version
create index idx_adaptation_proposals_source_status
  on public.adaptation_proposals (source_version_id, status);

-- Milestones: lookup by roadmap version
create index idx_milestones_version
  on public.milestones (roadmap_version_id);

-- Milestones: lookup by phase (when phase-linked)
create index idx_milestones_phase
  on public.milestones (phase_id)
  where (phase_id is not null);


-- =============================================================================
-- 9. ROW LEVEL SECURITY — ENABLE
-- =============================================================================

alter table public.user_profiles enable row level security;
alter table public.learning_availability_days enable row level security;
alter table public.goals enable row level security;
alter table public.goal_time_allocations enable row level security;
alter table public.skills enable row level security;
alter table public.user_skills enable row level security;
alter table public.goal_relevant_skills enable row level security;
alter table public.roadmaps enable row level security;
alter table public.roadmap_versions enable row level security;
alter table public.phases enable row level security;
alter table public.weeks enable row level security;
alter table public.tasks enable row level security;
alter table public.milestones enable row level security;
alter table public.adaptation_proposals enable row level security;
alter table public.mentor_conversations enable row level security;
alter table public.mentor_messages enable row level security;


-- =============================================================================
-- 10. RLS POLICIES — Direct Ownership Tables
-- =============================================================================

-- ---------- user_profiles ----------
-- Direct ownership: id = auth.uid()
create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using (id = auth.uid());

create policy "user_profiles_insert_own"
  on public.user_profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "user_profiles_update_own"
  on public.user_profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "user_profiles_delete_own"
  on public.user_profiles for delete
  to authenticated
  using (id = auth.uid());

-- ---------- learning_availability_days ----------
-- Direct ownership: user_id = auth.uid()
create policy "availability_select_own"
  on public.learning_availability_days for select
  to authenticated
  using (user_id = auth.uid());

create policy "availability_insert_own"
  on public.learning_availability_days for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "availability_update_own"
  on public.learning_availability_days for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "availability_delete_own"
  on public.learning_availability_days for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------- goals ----------
-- Direct ownership: user_id = auth.uid()
create policy "goals_select_own"
  on public.goals for select
  to authenticated
  using (user_id = auth.uid());

create policy "goals_insert_own"
  on public.goals for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "goals_update_own"
  on public.goals for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "goals_delete_own"
  on public.goals for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------- user_skills ----------
-- Direct ownership: user_id = auth.uid()
create policy "user_skills_select_own"
  on public.user_skills for select
  to authenticated
  using (user_id = auth.uid());

create policy "user_skills_insert_own"
  on public.user_skills for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "user_skills_update_own"
  on public.user_skills for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "user_skills_delete_own"
  on public.user_skills for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------- mentor_conversations ----------
-- Direct ownership: user_id = auth.uid()
create policy "mentor_conversations_select_own"
  on public.mentor_conversations for select
  to authenticated
  using (user_id = auth.uid());

create policy "mentor_conversations_insert_own"
  on public.mentor_conversations for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "mentor_conversations_update_own"
  on public.mentor_conversations for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "mentor_conversations_delete_own"
  on public.mentor_conversations for delete
  to authenticated
  using (user_id = auth.uid());


-- =============================================================================
-- 11. RLS POLICIES — Global Reference Data (skills)
-- =============================================================================

-- All authenticated users can read all skills (canonical + custom).
create policy "skills_select_all"
  on public.skills for select
  to authenticated
  using (true);

-- Only custom skills: user can insert skills they own.
create policy "skills_insert_custom"
  on public.skills for insert
  to authenticated
  with check (
    is_canonical = false
    and created_by_user_id = auth.uid()
  );

-- Only custom skills: user can update their own custom skills.
create policy "skills_update_own_custom"
  on public.skills for update
  to authenticated
  using (
    is_canonical = false
    and created_by_user_id = auth.uid()
  )
  with check (
    is_canonical = false
    and created_by_user_id = auth.uid()
  );

-- Only custom skills: user can delete their own custom skills.
create policy "skills_delete_own_custom"
  on public.skills for delete
  to authenticated
  using (
    is_canonical = false
    and created_by_user_id = auth.uid()
  );


-- =============================================================================
-- 12. RLS POLICIES — Indirect Ownership (1-hop via goals)
-- =============================================================================

-- ---------- goal_time_allocations ----------
-- Ownership: goal_time_allocations → goals.user_id
create policy "goal_allocations_select_own"
  on public.goal_time_allocations for select
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_time_allocations.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_allocations_insert_own"
  on public.goal_time_allocations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.goals
      where goals.id = goal_time_allocations.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_allocations_update_own"
  on public.goal_time_allocations for update
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_time_allocations.goal_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.goals
      where goals.id = goal_time_allocations.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_allocations_delete_own"
  on public.goal_time_allocations for delete
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_time_allocations.goal_id
        and goals.user_id = auth.uid()
    )
  );

-- ---------- goal_relevant_skills ----------
-- Ownership: goal_relevant_skills → goals.user_id
create policy "goal_skills_select_own"
  on public.goal_relevant_skills for select
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_relevant_skills.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_skills_insert_own"
  on public.goal_relevant_skills for insert
  to authenticated
  with check (
    exists (
      select 1 from public.goals
      where goals.id = goal_relevant_skills.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_skills_update_own"
  on public.goal_relevant_skills for update
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_relevant_skills.goal_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.goals
      where goals.id = goal_relevant_skills.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "goal_skills_delete_own"
  on public.goal_relevant_skills for delete
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = goal_relevant_skills.goal_id
        and goals.user_id = auth.uid()
    )
  );

-- ---------- roadmaps ----------
-- Ownership: roadmaps → goals.user_id
create policy "roadmaps_select_own"
  on public.roadmaps for select
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = roadmaps.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmaps_insert_own"
  on public.roadmaps for insert
  to authenticated
  with check (
    exists (
      select 1 from public.goals
      where goals.id = roadmaps.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmaps_update_own"
  on public.roadmaps for update
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = roadmaps.goal_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmaps_delete_own"
  on public.roadmaps for delete
  to authenticated
  using (
    exists (
      select 1 from public.goals
      where goals.id = roadmaps.goal_id
        and goals.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 13. RLS POLICIES — Indirect Ownership (2-hop via roadmaps → goals)
-- =============================================================================

-- ---------- roadmap_versions ----------
-- Ownership: roadmap_versions → roadmaps → goals.user_id
create policy "roadmap_versions_select_own"
  on public.roadmap_versions for select
  to authenticated
  using (
    exists (
      select 1 from public.roadmaps
      join public.goals on goals.id = roadmaps.goal_id
      where roadmaps.id = roadmap_versions.roadmap_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmap_versions_insert_own"
  on public.roadmap_versions for insert
  to authenticated
  with check (
    exists (
      select 1 from public.roadmaps
      join public.goals on goals.id = roadmaps.goal_id
      where roadmaps.id = roadmap_versions.roadmap_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmap_versions_update_own"
  on public.roadmap_versions for update
  to authenticated
  using (
    exists (
      select 1 from public.roadmaps
      join public.goals on goals.id = roadmaps.goal_id
      where roadmaps.id = roadmap_versions.roadmap_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.roadmaps
      join public.goals on goals.id = roadmaps.goal_id
      where roadmaps.id = roadmap_versions.roadmap_id
        and goals.user_id = auth.uid()
    )
  );

create policy "roadmap_versions_delete_own"
  on public.roadmap_versions for delete
  to authenticated
  using (
    exists (
      select 1 from public.roadmaps
      join public.goals on goals.id = roadmaps.goal_id
      where roadmaps.id = roadmap_versions.roadmap_id
        and goals.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 14. RLS POLICIES — Indirect Ownership (3-hop: phases, milestones, proposals)
-- =============================================================================

-- ---------- phases ----------
-- Ownership: phases → roadmap_versions → roadmaps → goals.user_id
create policy "phases_select_own"
  on public.phases for select
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = phases.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "phases_insert_own"
  on public.phases for insert
  to authenticated
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = phases.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "phases_update_own"
  on public.phases for update
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = phases.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = phases.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "phases_delete_own"
  on public.phases for delete
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = phases.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

-- ---------- milestones ----------
-- Ownership: milestones → roadmap_versions → roadmaps → goals.user_id
create policy "milestones_select_own"
  on public.milestones for select
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = milestones.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "milestones_insert_own"
  on public.milestones for insert
  to authenticated
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = milestones.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "milestones_update_own"
  on public.milestones for update
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = milestones.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = milestones.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "milestones_delete_own"
  on public.milestones for delete
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = milestones.roadmap_version_id
        and goals.user_id = auth.uid()
    )
  );

-- ---------- adaptation_proposals ----------
-- Ownership: adaptation_proposals → roadmap_versions (source) → roadmaps → goals.user_id
create policy "proposals_select_own"
  on public.adaptation_proposals for select
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = adaptation_proposals.source_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "proposals_insert_own"
  on public.adaptation_proposals for insert
  to authenticated
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = adaptation_proposals.source_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "proposals_update_own"
  on public.adaptation_proposals for update
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = adaptation_proposals.source_version_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = adaptation_proposals.source_version_id
        and goals.user_id = auth.uid()
    )
  );

create policy "proposals_delete_own"
  on public.adaptation_proposals for delete
  to authenticated
  using (
    exists (
      select 1 from public.roadmap_versions
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where roadmap_versions.id = adaptation_proposals.source_version_id
        and goals.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 15. RLS POLICIES — Indirect Ownership (4-hop: weeks)
-- =============================================================================

-- ---------- weeks ----------
-- Ownership: weeks → phases → roadmap_versions → roadmaps → goals.user_id
create policy "weeks_select_own"
  on public.weeks for select
  to authenticated
  using (
    exists (
      select 1 from public.phases
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where phases.id = weeks.phase_id
        and goals.user_id = auth.uid()
    )
  );

create policy "weeks_insert_own"
  on public.weeks for insert
  to authenticated
  with check (
    exists (
      select 1 from public.phases
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where phases.id = weeks.phase_id
        and goals.user_id = auth.uid()
    )
  );

create policy "weeks_update_own"
  on public.weeks for update
  to authenticated
  using (
    exists (
      select 1 from public.phases
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where phases.id = weeks.phase_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.phases
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where phases.id = weeks.phase_id
        and goals.user_id = auth.uid()
    )
  );

create policy "weeks_delete_own"
  on public.weeks for delete
  to authenticated
  using (
    exists (
      select 1 from public.phases
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where phases.id = weeks.phase_id
        and goals.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 16. RLS POLICIES — Indirect Ownership (5-hop: tasks)
-- =============================================================================

-- ---------- tasks ----------
-- Ownership: tasks → weeks → phases → roadmap_versions → roadmaps → goals.user_id
create policy "tasks_select_own"
  on public.tasks for select
  to authenticated
  using (
    exists (
      select 1 from public.weeks
      join public.phases on phases.id = weeks.phase_id
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where weeks.id = tasks.week_id
        and goals.user_id = auth.uid()
    )
  );

create policy "tasks_insert_own"
  on public.tasks for insert
  to authenticated
  with check (
    exists (
      select 1 from public.weeks
      join public.phases on phases.id = weeks.phase_id
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where weeks.id = tasks.week_id
        and goals.user_id = auth.uid()
    )
  );

create policy "tasks_update_own"
  on public.tasks for update
  to authenticated
  using (
    exists (
      select 1 from public.weeks
      join public.phases on phases.id = weeks.phase_id
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where weeks.id = tasks.week_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.weeks
      join public.phases on phases.id = weeks.phase_id
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where weeks.id = tasks.week_id
        and goals.user_id = auth.uid()
    )
  );

create policy "tasks_delete_own"
  on public.tasks for delete
  to authenticated
  using (
    exists (
      select 1 from public.weeks
      join public.phases on phases.id = weeks.phase_id
      join public.roadmap_versions on roadmap_versions.id = phases.roadmap_version_id
      join public.roadmaps on roadmaps.id = roadmap_versions.roadmap_id
      join public.goals on goals.id = roadmaps.goal_id
      where weeks.id = tasks.week_id
        and goals.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 17. RLS POLICIES — Indirect Ownership (mentor_messages via conversations)
-- =============================================================================

-- ---------- mentor_messages ----------
-- Ownership: mentor_messages → mentor_conversations.user_id
create policy "mentor_messages_select_own"
  on public.mentor_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.mentor_conversations
      where mentor_conversations.id = mentor_messages.conversation_id
        and mentor_conversations.user_id = auth.uid()
    )
  );

create policy "mentor_messages_insert_own"
  on public.mentor_messages for insert
  to authenticated
  with check (
    exists (
      select 1 from public.mentor_conversations
      where mentor_conversations.id = mentor_messages.conversation_id
        and mentor_conversations.user_id = auth.uid()
    )
  );

create policy "mentor_messages_update_own"
  on public.mentor_messages for update
  to authenticated
  using (
    exists (
      select 1 from public.mentor_conversations
      where mentor_conversations.id = mentor_messages.conversation_id
        and mentor_conversations.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.mentor_conversations
      where mentor_conversations.id = mentor_messages.conversation_id
        and mentor_conversations.user_id = auth.uid()
    )
  );

create policy "mentor_messages_delete_own"
  on public.mentor_messages for delete
  to authenticated
  using (
    exists (
      select 1 from public.mentor_conversations
      where mentor_conversations.id = mentor_messages.conversation_id
        and mentor_conversations.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 18. GRANTS — API Role Access
-- =============================================================================
-- Since auto_expose_new_tables is disabled (commented out in config.toml),
-- new tables are NOT auto-exposed. We explicitly grant access to the
-- authenticated role for all application tables.

grant usage on schema public to authenticated;

grant select, insert, update, delete on public.user_profiles to authenticated;
grant select, insert, update, delete on public.learning_availability_days to authenticated;
grant select, insert, update, delete on public.goals to authenticated;
grant select, insert, update, delete on public.goal_time_allocations to authenticated;
grant select, insert, update, delete on public.skills to authenticated;
grant select, insert, update, delete on public.user_skills to authenticated;
grant select, insert, update, delete on public.goal_relevant_skills to authenticated;
grant select, insert, update, delete on public.roadmaps to authenticated;
grant select, insert, update, delete on public.roadmap_versions to authenticated;
grant select, insert, update, delete on public.phases to authenticated;
grant select, insert, update, delete on public.weeks to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.milestones to authenticated;
grant select, insert, update, delete on public.adaptation_proposals to authenticated;
grant select, insert, update, delete on public.mentor_conversations to authenticated;
grant select, insert, update, delete on public.mentor_messages to authenticated;


-- =============================================================================
-- END OF MIGRATION
-- =============================================================================
