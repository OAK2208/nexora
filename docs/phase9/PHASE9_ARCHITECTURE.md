# Phase 9 Architecture Guide: Adaptive Roadmap Intelligence

## System Architecture Overview
Phase 9 introduces the dynamic Adaptation Engine to Nexora's core modular architecture. The layout comprises five decoupled layers that communicate via typed inputs and outputs:

```mermaid
graph TD
    Client["Today Dashboard (UI)"] <--> Actions["Server Actions (adaptation.ts)"]
    Actions <--> Database[("Supabase (PostgreSQL)")]
    Actions <--> Engine["Adaptation Engine"]
    Engine <--> Provider["Gemini AI Provider (gemini.ts)"]
    Engine <--> Validation["Validation Layer (validation.ts)"]
```

---

## The Adaptation Engine
The Adaptation Engine is responsible for analyzing user performance and generating schedule/workload modifications.

### 1. Progress & Pacing Analysis
Pacing is calculated by comparing completed tasks against the expected schedule.
- **Expected Completed Tasks ($E$):** Tasks planned up to today (`planned_date <= today`).
- **Actual Completed/Skipped Tasks ($A$):** Tasks marked `completed` or `skipped`.
- **Overdue Tasks ($O$):** Tasks where `planned_date < today` and status is `not_started` or `in_progress`.
- **Consistency Score ($C$):** $\frac{A}{\max(1, E)} \times 100$.

#### Pace Rules
- **Fast:** $A / E \ge 1.15$ and $O = 0$.
- **Slow:** $O > 2$ or $A / E < 0.8$.
- **Normal:** Otherwise.

---

## Roadmap Lifecycle & Versioning Flow
A user always has exactly one `current` active roadmap version. The lifecycle diagram below illustrates how adaptations relate:

```mermaid
stateDiagram-v2
    [*] --> Generating : Initial Generation
    Generating --> Ready : Validated Draft
    Ready --> Current : Activate (Start Journey)
    Current --> Proposed : triggerReason met (Analyze & Adapt)
    Proposed --> Accepted : User Accepts & Applies
    Proposed --> Rejected : User Discards
    Accepted --> GeneratingNewVersion : Reconstruct Hierarchy
    GeneratingNewVersion --> Current : Activate New Version & Supersede Parent
```

### Version Relationships
- Every new roadmap version created via adaptation stores `parent_version_id` pointing to its predecessor.
- The `adaptation_reason` text stores the trigger (e.g. `falling_behind`, `ahead_of_schedule`, `schedule_constraint_update`).
- Old versions are marked `superseded`, maintaining an audit tree of the curriculum's evolution.

---

## Data Flow
The sequence diagram below demonstrates the detailed data flow during the adaptation cycle:

```mermaid
sequenceDiagram
    autonumber
    actor User as Learner
    participant Dashboard as Dashboard UI
    participant Actions as Server Actions
    participant DB as Supabase DB
    participant Gemini as Gemini AI API

    User->>Dashboard: Click "Optimize Study Plan"
    Dashboard->>Actions: adaptRoadmapAction(triggerReason)
    Actions->>DB: Fetch Active Version, Goal, Availability, Tasks
    DB-->>Actions: Return DB rows
    Actions->>Actions: Split into Preserved vs Future Weeks
    Actions->>Gemini: adaptRoadmap(AdaptationInput)
    Gemini-->>Actions: Return raw adapted future phases
    Actions->>Actions: validateAdaptedDraft(rawJSON)
    Actions->>DB: Create proposal in adaptation_proposals (status=proposed)
    Actions-->>Dashboard: Return proposalId
    Dashboard->>Actions: previewAdaptationAction(proposalId)
    Actions->>DB: Fetch Proposal
    DB-->>Actions: Return proposal record
    Actions-->>Dashboard: Return Preview comparison
    User->>Dashboard: Click "Accept & Apply"
    Dashboard->>Actions: acceptAdaptationAction(proposalId)
    Actions->>DB: Copy Preserved weeks/tasks, insert Adapted future weeks/tasks
    Actions->>Actions: Compute schedule dates for future weeks
    Actions->>DB: Update dates, mark old version as superseded, new version as current
    Actions->>DB: Mark proposal as accepted
    Actions-->>Dashboard: Return success
    Dashboard->>Dashboard: Force window reload (load fresh current version)
```

---

## Structural Preservation: Immutability vs Re-generation

### How Completed Work is Protected
Completed tasks represent the user's locked progress. The engine protects this history using a **Boundary Week Split**:
1. Find the `activeWeek` (the latest week where `planned_start_date <= today`).
2. Any week with a position $\le$ the active week, or containing completed/skipped tasks, is added to the `preservedWeeks` list.
3. When creating the new roadmap version:
   - The engine iterates through the preserved phases, weeks, and tasks.
   - It inserts them under the new version *exactly* as they are, including original IDs, completion statuses, starting times, skipped indicators, and planned dates.
   - These completed topics are passed to the AI as a exclusion list (`completedTasks`) so they are never duplicated.

### How Future Tasks are Regenerated
1. Weeks after the preserved boundary are considered `futureWeeks`.
2. The tasks inside these future weeks are compiled into `remainingTasksToAdapt` containing task names, types, and original durations.
3. The AI receives these tasks and adapts them into new future phases/weeks/tasks according to the calculated pace and availability.
4. The system offsets the positions of these new phases to start sequentially after the preserved boundary.
5. Future weeks and tasks are scheduled starting from:
   $$\text{futureStartDate} = \max(\text{tomorrow}, \text{lastPreservedWeek.plannedStartDate} + 7\text{ days})$$

---

## Rollback Strategy
Because the database never deletes or overrides previous roadmap versions (they are only marked as `superseded`), rollback is trivial:
1. To restore a previous version, we run a server action that updates the target version's status to `current` and the active one to `superseded`.
2. This reactivates the previous schedule and tasks instantly.
3. Since adaptation proposal logs (`adaptation_proposals`) are also preserved, we maintain a complete historical auditing trail.

---

## Edge Cases & Mitigation
- **No Completed Tasks:** If the user has not started learning, the preserved boundary is 0. The entire roadmap is rebuilt from scratch starting tomorrow.
- **Goal Availability Changes:** If the user edits available study hours in onboarding, they can click "Recalculate Roadmap" to trigger adaptation with `schedule_constraint_update` reason. The future weeks are rescheduled to match their new weekly commitment hours.
- **No Future Weeks:** If the user is on the final week and attempts to adapt, the server action blocks it: "You are on the final week! No adaptation needed."
