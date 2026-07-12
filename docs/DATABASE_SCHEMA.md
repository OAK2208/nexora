# Database Schema Documentation — Nexora

**Phase:** 4 — Database Schema & Security Foundation  
**Migration:** `supabase/migrations/20260712075350_initial_nexora_schema.sql`  
**Status:** Implementation complete, pending remote deployment

---

## 1. Purpose & Scope

This document describes the physical PostgreSQL database schema for Nexora V1, managed through Supabase migrations. The schema translates the conceptual domain model defined in Phase 3 ([DOMAIN_MODEL.md](./DOMAIN_MODEL.md), [DOMAIN_LIFECYCLES.md](./DOMAIN_LIFECYCLES.md), [DOMAIN_INVARIANTS.md](./DOMAIN_INVARIANTS.md)) into production-ready tables with constraints, indexes, and Row Level Security policies.

**This schema covers:**
- 16 tables across 6 domain areas
- UUID primary keys throughout
- TEXT + CHECK constraint lifecycle representation
- Comprehensive RLS with direct and indirect ownership chains
- Database-level enforcement of structural invariants
- Historical data preservation via RESTRICT referential actions

**This schema does NOT implement:**
- Application logic, API routes, or server actions
- Authentication UI or middleware
- AI provider integration or prompt engineering
- Seed data or demo records
- TypeScript database type generation

---

## 2. Domain Entity → Physical Table Mapping

| Phase 3 Domain Entity | Physical Table | Domain Area |
|---|---|---|
| User Profile | `user_profiles` | Identity & Profile |
| Learning Availability | `learning_availability_days` | Identity & Profile |
| Goal | `goals` | Goals & Planning |
| Goal Time Allocation | `goal_time_allocations` | Goals & Planning |
| Skill (Taxonomy) | `skills` | Skills Catalog |
| User Skill | `user_skills` | Skills Catalog |
| Goal-Relevant Skill | `goal_relevant_skills` | Skills Catalog |
| Roadmap | `roadmaps` | Roadmaps |
| Roadmap Version | `roadmap_versions` | Roadmaps |
| Phase | `phases` | Roadmaps |
| Week | `weeks` | Roadmaps |
| Task | `tasks` | Roadmaps |
| Milestone | `milestones` | Roadmaps |
| Adaptation Proposal | `adaptation_proposals` | Adaptation |
| Mentor Conversation | `mentor_conversations` | AI Mentor |
| Mentor Message | `mentor_messages` | AI Mentor |

---

## 3. Table-by-Table Summary

### 3.1 Identity & Profile

#### `user_profiles`
The Nexora application identity. Linked 1:1 to `auth.users` — the profile `id` IS the Supabase Auth user UUID.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | References `auth.users(id)`, ON DELETE CASCADE |
| `display_name` | `text` | Optional display name |
| `current_status` | `text` | CHECK: student, career_pivot, self_taught, early_career, other |
| `general_experience_level` | `text` | CHECK: no_experience, beginner, intermediate, advanced |
| `onboarding_status` | `text` | CHECK: incomplete, completed. Default: incomplete |
| `created_at` | `timestamptz` | Default: now() |
| `updated_at` | `timestamptz` | Default: now() |

#### `learning_availability_days`
Per-day time budget. One row per active learning day. `total_weekly_hours` is derived via `SUM(hours_available)`.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` FK | → `user_profiles`, ON DELETE CASCADE |
| `day_of_week` | `smallint` | CHECK: 0–6. 0=Sunday through 6=Saturday |
| `hours_available` | `numeric(4,2)` | CHECK: > 0. Allows half-hour precision |

**Constraints:** UNIQUE (user_id, day_of_week)

---

### 3.2 Goals & Planning

#### `goals`
A career/learning goal the user is pursuing. Multiple active goals per user.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` FK | → `user_profiles`, ON DELETE CASCADE |
| `career_track` | `text` | Free text for V1 flexibility |
| `status` | `text` | CHECK: draft, active, paused, completed, archived |
| `user_priority` | `text` | CHECK: high, medium, low |
| `target_deadline` | `date` | Optional calendar deadline |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

#### `goal_time_allocations`
Weekly time allocation for a goal. 1:1 relationship — `goal_id` is both PK and FK.

| Column | Type | Notes |
|---|---|---|
| `goal_id` | `uuid` PK + FK | → `goals`, ON DELETE CASCADE |
| `allocated_weekly_minutes` | `integer` | CHECK: > 0 |
| `created_at` | `timestamptz` | |

---

### 3.3 Skills Catalog

#### `skills`
Global skill taxonomy with canonical (system) and custom (user-created) entries.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `skill_name` | `text` | |
| `is_canonical` | `boolean` | Default: true. System vs custom |
| `created_by_user_id` | `uuid` FK | → `user_profiles`, ON DELETE SET NULL. NULL for canonical |
| `created_at` | `timestamptz` | |

**RLS:** All authenticated users can SELECT. Only custom skills (is_canonical=false) can be inserted/updated/deleted by their creator.

#### `user_skills`
User-skill proficiency records.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` FK | → `user_profiles`, ON DELETE CASCADE |
| `skill_id` | `uuid` FK | → `skills`, ON DELETE RESTRICT |
| `proficiency_level` | `text` | CHECK: no_experience, beginner, intermediate, advanced |
| `last_assessed_at` | `timestamptz` | |

**Constraints:** UNIQUE (user_id, skill_id) — no duplicate user-skill relationships.

#### `goal_relevant_skills`
Associates skills with specific goals.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `goal_id` | `uuid` FK | → `goals`, ON DELETE CASCADE |
| `skill_id` | `uuid` FK | → `skills`, ON DELETE RESTRICT |
| `importance` | `text` | CHECK: required, nice_to_have |
| `created_at` | `timestamptz` | |

**Constraints:** UNIQUE (goal_id, skill_id)

---

### 3.4 Roadmaps

#### `roadmaps`
One logical roadmap per goal (V1 invariant).

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `goal_id` | `uuid` FK | → `goals`, ON DELETE RESTRICT |
| `created_at` | `timestamptz` | |

**Constraints:** UNIQUE (goal_id) — enforces one roadmap per goal.  
**ON DELETE RESTRICT:** Prevents accidental goal deletion when roadmap exists; archive the goal instead.

#### `roadmap_versions`
Versioned roadmap snapshot. Only one version per roadmap may be "current".

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `roadmap_id` | `uuid` FK | → `roadmaps`, ON DELETE RESTRICT |
| `version_number` | `integer` | CHECK: > 0 |
| `status` | `text` | CHECK: generating, ready, current, superseded, failed |
| `estimated_total_weeks` | `integer` | Optional |
| `personalized_rationale` | `text` | Why this structure matches the user |
| `activated_at` | `timestamptz` | When it became "current" |
| `created_at` | `timestamptz` | |

**Constraints:**
- UNIQUE (roadmap_id, version_number) — version numbers unique within a roadmap
- **Partial unique index** `uq_roadmap_current_version`: UNIQUE (roadmap_id) WHERE status = 'current' — enforces at most one current version per roadmap without triggers

#### `phases`
Logical roadmap segment ordered by position within a version.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `roadmap_version_id` | `uuid` FK | → `roadmap_versions`, ON DELETE CASCADE |
| `position` | `integer` | CHECK: > 0 |
| `title` | `text` | |
| `phase_objective` | `text` | High-level description |
| `created_at` | `timestamptz` | |

**Constraints:** UNIQUE (roadmap_version_id, position)

#### `weeks`
Chronological study unit within a phase.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `phase_id` | `uuid` FK | → `phases`, ON DELETE CASCADE |
| `position` | `integer` | CHECK: > 0 |
| `planned_start_date` | `date` | When this week's work should begin |
| `created_at` | `timestamptz` | |

**Constraints:** UNIQUE (phase_id, position)

#### `tasks`
The smallest actionable learning unit. Status is user-driven; "overdue" is derived.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `week_id` | `uuid` FK | → `weeks`, ON DELETE CASCADE |
| `position` | `integer` | CHECK: > 0 |
| `task_name` | `text` | |
| `task_type` | `text` | CHECK: conceptual_reading, video_tutorial, practice_activity, code_exercise |
| `status` | `text` | CHECK: not_started, in_progress, completed, skipped |
| `estimated_duration_minutes` | `integer` | CHECK: >= 0. Optional |
| `planned_date` | `date` | Scheduled calendar date |
| `completed_at` | `timestamptz` | Set on completion |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

**Constraints:** UNIQUE (week_id, position)

#### `milestones`
Roadmap checkpoint. `is_achieved` is derived from task completion, not stored.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `roadmap_version_id` | `uuid` FK | → `roadmap_versions`, ON DELETE CASCADE |
| `phase_id` | `uuid` FK | → `phases`, ON DELETE CASCADE. Optional |
| `milestone_name` | `text` | |
| `description` | `text` | Optional |
| `required_tasks_count` | `integer` | CHECK: >= 0 |
| `created_at` | `timestamptz` | |

---

### 3.5 Adaptation

#### `adaptation_proposals`
Proposed roadmap modifications requiring explicit user approval.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `source_version_id` | `uuid` FK | → `roadmap_versions`, ON DELETE RESTRICT |
| `resulting_version_id` | `uuid` FK | → `roadmap_versions`, ON DELETE SET NULL. Nullable |
| `trigger_reason` | `text` | E.g. schedule_constraint_update, falling_behind |
| `status` | `text` | CHECK: proposed, accepted, rejected, expired |
| `proposed_changes` | `jsonb` | Structured delta summary |
| `proposed_at` | `timestamptz` | |
| `decided_at` | `timestamptz` | Set on user decision |

---

### 3.6 AI Mentor

#### `mentor_conversations`
Conversation thread. Provider-independent.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` FK | → `user_profiles`, ON DELETE CASCADE |
| `goal_id` | `uuid` FK | → `goals`, ON DELETE SET NULL. Optional context |
| `task_id` | `uuid` FK | → `tasks`, ON DELETE SET NULL. Optional context |
| `title` | `text` | Optional thread title |
| `created_at` | `timestamptz` | |

#### `mentor_messages`
Single message in a conversation.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `conversation_id` | `uuid` FK | → `mentor_conversations`, ON DELETE CASCADE |
| `role` | `text` | CHECK: user, assistant, system |
| `content` | `text` | |
| `sent_at` | `timestamptz` | |

---

## 4. Ownership Relationships

```mermaid
graph TD
    AUTH["auth.users"] --> UP["user_profiles"]
    UP --> LAD["learning_availability_days"]
    UP --> G["goals"]
    UP --> US["user_skills"]
    UP --> MC["mentor_conversations"]
    G --> GTA["goal_time_allocations"]
    G --> GRS["goal_relevant_skills"]
    G --> R["roadmaps"]
    R --> RV["roadmap_versions"]
    RV --> PH["phases"]
    RV --> MS["milestones"]
    RV --> AP["adaptation_proposals"]
    PH --> W["weeks"]
    W --> T["tasks"]
    MC --> MM["mentor_messages"]
    
    SK["skills (global)"] -.-> US
    SK -.-> GRS
```

---

## 5. Lifecycle Representation

**Strategy: TEXT columns with CHECK constraints.**

PostgreSQL `ENUM` types are difficult to evolve — adding/removing values requires `ALTER TYPE` migrations. TEXT + CHECK provides identical data integrity with simpler evolution (just `ALTER TABLE ... DROP CONSTRAINT ... ADD CONSTRAINT ...`).

| Entity | Column | Valid Values |
|---|---|---|
| User Profile | `onboarding_status` | incomplete, completed |
| Goal | `status` | draft, active, paused, completed, archived |
| Goal | `user_priority` | high, medium, low |
| Roadmap Version | `status` | generating, ready, current, superseded, failed |
| Task | `status` | not_started, in_progress, completed, skipped |
| Task | `task_type` | conceptual_reading, video_tutorial, practice_activity, code_exercise |
| Adaptation Proposal | `status` | proposed, accepted, rejected, expired |
| Mentor Message | `role` | user, assistant, system |
| User Skill | `proficiency_level` | no_experience, beginner, intermediate, advanced |
| Goal-Relevant Skill | `importance` | required, nice_to_have |

---

## 6. Important Constraints & Invariants

### Database-Enforced

| Rule | Mechanism |
|---|---|
| One roadmap per goal | UNIQUE (goal_id) on `roadmaps` |
| At most one current version | Partial unique index on `roadmap_versions` WHERE status='current' |
| Version uniqueness | UNIQUE (roadmap_id, version_number) on `roadmap_versions` |
| Phase ordering | UNIQUE (roadmap_version_id, position) on `phases` |
| Week ordering | UNIQUE (phase_id, position) on `weeks` |
| Task ordering | UNIQUE (week_id, position) on `tasks` |
| No duplicate user-skills | UNIQUE (user_id, skill_id) on `user_skills` |
| No duplicate goal-skills | UNIQUE (goal_id, skill_id) on `goal_relevant_skills` |
| Unique day per user | UNIQUE (user_id, day_of_week) on `learning_availability_days` |
| Positive allocation | CHECK (allocated_weekly_minutes > 0) |
| Non-negative duration | CHECK (estimated_duration_minutes >= 0) |
| Positive availability | CHECK (hours_available > 0) |
| Valid day of week | CHECK (day_of_week BETWEEN 0 AND 6) |
| Positive version/position | CHECK (> 0) on version_number, position columns |

### Application-Layer Enforcement (Cross-Row)

| Rule | Reason |
|---|---|
| Sum of active goal allocations ≤ global availability | Cross-table aggregate rule; cannot be a CHECK constraint |
| Goal track uniqueness per user (no two active goals for same track) | Requires filtering by status = 'active' across multiple rows |
| Validation guard (version cannot become current without passing validation) | Application workflow logic |

---

## 7. Indexes

Beyond automatic PK and UNIQUE constraint indexes:

| Index | Columns | Purpose |
|---|---|---|
| `idx_goals_user_status` | (user_id, status) | Dashboard: "my active goals" |
| `idx_roadmap_versions_roadmap_status` | (roadmap_id, status) | Find current/all versions for a roadmap |
| `idx_tasks_planned_date_status` | (planned_date, status) | Today's tasks query |
| `idx_mentor_conversations_user` | (user_id) | User's conversation list |
| `idx_mentor_messages_conversation_sent` | (conversation_id, sent_at) | Chronological messages |
| `idx_adaptation_proposals_source_status` | (source_version_id, status) | Proposals for a version |
| `idx_milestones_version` | (roadmap_version_id) | Milestones for a version |
| `idx_milestones_phase` | (phase_id) WHERE phase_id IS NOT NULL | Phase-specific milestones |
| `uq_roadmap_current_version` | (roadmap_id) WHERE status='current' | Invariant + lookup |

---

## 8. Row Level Security Strategy

### Principles
- RLS is **enabled on all 16 application tables**
- Policies target the `authenticated` role
- Access is proven through ownership chains from `auth.uid()`
- No `USING (true)` on private data tables
- No `SECURITY DEFINER` functions

### Direct Ownership (1-hop)

| Table | Ownership Column | Policy Check |
|---|---|---|
| `user_profiles` | `id` | `id = auth.uid()` |
| `learning_availability_days` | `user_id` | `user_id = auth.uid()` |
| `goals` | `user_id` | `user_id = auth.uid()` |
| `user_skills` | `user_id` | `user_id = auth.uid()` |
| `mentor_conversations` | `user_id` | `user_id = auth.uid()` |

### Indirect Ownership (multi-hop via EXISTS subquery)

| Table | Chain | Hops |
|---|---|---|
| `goal_time_allocations` | → goals.user_id | 1 |
| `goal_relevant_skills` | → goals.user_id | 1 |
| `roadmaps` | → goals.user_id | 1 |
| `roadmap_versions` | → roadmaps → goals.user_id | 2 |
| `phases` | → roadmap_versions → roadmaps → goals.user_id | 3 |
| `milestones` | → roadmap_versions → roadmaps → goals.user_id | 3 |
| `adaptation_proposals` | → roadmap_versions → roadmaps → goals.user_id | 3 |
| `weeks` | → phases → roadmap_versions → roadmaps → goals.user_id | 4 |
| `tasks` | → weeks → phases → roadmap_versions → roadmaps → goals.user_id | 5 |
| `mentor_messages` | → mentor_conversations.user_id | 1 |

### Global Reference Data

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `skills` | All authenticated | Own custom only | Own custom only | Own custom only |

Canonical skills (is_canonical = true) are read-only to all authenticated users. Only custom skills can be modified by their creator.

---

## 9. Historical Data Preservation

1. **Roadmap versions are never casually deleted.** The `roadmap_versions → roadmaps` FK uses `ON DELETE RESTRICT`. Superseded versions retain status `superseded` with all structural data intact.

2. **Task completion is permanent.** `completed_at` timestamps in superseded versions are preserved. Archival lifecycle transitions do not destroy history.

3. **Adaptation proposals are audit trails.** The `adaptation_proposals → roadmap_versions` FK uses `ON DELETE RESTRICT` on the source side, preventing deletion of versions that have associated proposals.

4. **Goal archival over deletion.** Goals transition to `archived` status rather than being deleted. The `roadmaps → goals` FK uses `ON DELETE RESTRICT` to prevent deletion of goals with roadmaps.

5. **Profile deletion cascades.** When an auth.users record is deleted (account deletion), the profile and all owned data cascades. This is the only legitimate destruction path.

---

## 10. Stored vs. Derived Data

| Concept | Nature | Source |
|---|---|---|
| Task state | **Stored** | User interaction |
| Completion timestamp | **Stored** | Set on status → completed |
| Goal time allocation | **Stored** | User setting |
| Daily availability hours | **Stored** | User setting |
| Total weekly hours | **Derived** | SUM(hours_available) from learning_availability_days |
| Week progress % | **Derived** | (Completed + Skipped) / Total tasks in week |
| Phase progress % | **Derived** | (Completed + Skipped) / Total tasks in phase |
| Roadmap progress % | **Derived** | (Completed + Skipped) / Total tasks in active version |
| Milestone achievement | **Derived** | Evaluated from task completion counts |
| Task overdue | **Derived** | status NOT IN (completed, skipped) AND current_date > planned_date |
| Due today | **Derived** | planned_date = current_date |

---

## 11. `updated_at` Strategy

`updated_at` is included only on tables where mutation tracking is meaningful:
- `user_profiles` — profile edits, onboarding status changes
- `goals` — status transitions, priority changes
- `tasks` — status transitions

In V1, application/service code is responsible for setting `updated_at` on mutations. No database triggers are used for this purpose to avoid trigger proliferation.

---

## 12. Referential Action Summary

| Child Table | Parent Table | ON DELETE |
|---|---|---|
| `user_profiles` | `auth.users` | CASCADE |
| `learning_availability_days` | `user_profiles` | CASCADE |
| `goals` | `user_profiles` | CASCADE |
| `goal_time_allocations` | `goals` | CASCADE |
| `user_skills` | `user_profiles` | CASCADE |
| `user_skills` | `skills` | RESTRICT |
| `goal_relevant_skills` | `goals` | CASCADE |
| `goal_relevant_skills` | `skills` | RESTRICT |
| `skills` | `user_profiles` (created_by) | SET NULL |
| `roadmaps` | `goals` | RESTRICT |
| `roadmap_versions` | `roadmaps` | RESTRICT |
| `phases` | `roadmap_versions` | CASCADE |
| `weeks` | `phases` | CASCADE |
| `tasks` | `weeks` | CASCADE |
| `milestones` | `roadmap_versions` | CASCADE |
| `milestones` | `phases` | CASCADE |
| `adaptation_proposals` | `roadmap_versions` (source) | RESTRICT |
| `adaptation_proposals` | `roadmap_versions` (result) | SET NULL |
| `mentor_conversations` | `user_profiles` | CASCADE |
| `mentor_conversations` | `goals` | SET NULL |
| `mentor_conversations` | `tasks` | SET NULL |
| `mentor_messages` | `mentor_conversations` | CASCADE |

---

## 13. V1 Limitations

1. **No automatic profile creation trigger.** The schema establishes the profile → auth.users relationship, but profile creation on sign-up should be implemented in a future authentication phase.

2. **No `updated_at` triggers.** Application code must set `updated_at` explicitly. A reusable trigger function may be introduced in a future phase if justified.

3. **No goal track uniqueness enforcement.** The invariant "no two active goals for the same career track" requires a partial unique index filtered by status, but `career_track` is free text in V1, making exact-match enforcement fragile. This should be enforced at the application layer.

4. **No cross-row allocation budget constraint.** The sum-of-allocations rule requires application-layer transactional enforcement or a future database function.

5. **No RLS performance optimization.** Deep ownership chains (5-hop for tasks) may benefit from denormalized `user_id` columns in a future optimization phase if query performance requires it.

---

## 14. Future Schema Considerations

- **Denormalized `user_id` on deep tables:** If RLS policy performance becomes a concern, adding a `user_id` column to `roadmaps`, `roadmap_versions`, or `tasks` could simplify ownership checks from multi-hop JOINs to direct comparisons.
- **Database function for allocation budget:** A trigger or function validating that total active allocations ≤ total weekly availability could be added when the service layer stabilizes.
- **Full-text search on skills:** If skill matching becomes more sophisticated, a GIN index on `skill_name` could be added.
- **Composite milestone evaluation:** As milestone logic evolves, stored milestone status might be reconsidered, but for V1 it remains derived.
