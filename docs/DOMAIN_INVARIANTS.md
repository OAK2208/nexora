# Domain Invariants — Nexora

This document defines the non-negotiable business rules and constraints (domain invariants) that must remain true across the Nexora application, regardless of database engine, validation libraries, or interface implementations.

---

## 1. Profile & Goal Invariants

1. **User Profile Cardinality:** A User Profile must belong to exactly one external Auth Identity. An Auth Identity cannot be associated with multiple User Profiles.
2. **Goal Ownership:** A Goal must belong to exactly one User Profile. It cannot exist as an unowned entity or be shared between different users.
3. **Goal Track Uniqueness:** A user cannot have multiple active Goals for the exact same career track (e.g., they cannot have two separate active "Frontend Development" goals). They must merge or archive duplicate goal records.

---

## 2. Planning & Time Allocation Invariants

1. **Time Allocation Budget Constraint:** The sum of weekly hours allocated across all of a user's active Goals must not exceed their global weekly learning availability.
   $$\sum_{g \in \text{Active Goals}} g.\text{allocated\_weekly\_hours} \le \text{UserProfile}.\text{LearningAvailability}.\text{total\_weekly\_hours}$$
2. **Time Allocation Positivity:** Goal Time Allocations and Learning Availability hours must be strictly positive values. Zero or negative available study hours are invalid.
3. **Draft Exclusion:** A Goal in the `Draft` state is excluded from time-sharing calculations and does not contribute tasks to the Today dashboard.

---

## 3. Roadmap & Versioning Invariants

1. **Goal-Roadmap Association:** A Roadmap must belong to exactly one Goal. A Goal has at most one logical Roadmap.
2. **Roadmap-Version Association:** A Roadmap Version must belong to exactly one parent Roadmap.
3. **Active Version Lock:** A Roadmap has at most one `Current` Roadmap Version active at any time. Previous versions must hold the state `Superseded` or `Failed`.
4. **Validation Guard:** A Roadmap Version cannot transition to the `Current` state unless it has successfully passed all structural schema validation checks.
5. **Structural Integrity:**
   - A Task must belong to exactly one Week.
   - A Week must belong to exactly one Phase.
   - A Phase must belong to exactly one Roadmap Version.

---

## 4. Task & Progress Invariants

1. **Progress Derivation Rule:** Overall roadmap, phase, and weekly progress percentages must be derived directly from task completion states. They must never be manually overwritable.
   $$\text{Progress \%} = \frac{\text{Count of Tasks in state (Completed or Skipped)}}{\text{Total Tasks in target entity (Roadmap Version / Phase / Week)}} \times 100$$
2. **Overdue Condition Derivation:** The "Overdue" task state must be derived from scheduling dates and active state flags, rather than being stored. A task is overdue if and only if:
   - `task_state` is NOT `Completed` AND NOT `Skipped`.
   - The current system calendar date is strictly greater than the task's `planned_date`.
3. **Permanent Progress Integrity:** When a new `Roadmap Version` is activated following an adaptation:
   - All tasks marked `Completed` or `Skipped` in the previous version must be preserved.
   - Their completed states and completion timestamps must remain unaltered.
   - Completed history cannot be recalculated or deleted.

---

## 5. Adaptation & AI Guardrail Invariants

1. **Explicit Adaptation Approval:** An `Adaptation Proposal` can only be committed to the active roadmap structure via explicit user approval. AI Mentor advice, suggestions, or chat messages cannot mutate the database state of a `Roadmap Version` or `Task` directly.
2. **Proposal Dependency:** An `Adaptation Proposal` must reference a valid parent `Roadmap Version` (the version it proposes to adapt) and must lead to the generation of a new, separate `Roadmap Version` if accepted.
3. **Preservation of Proposal History:** Once accepted or rejected, the `Adaptation Proposal` record must remain immutable, serving as an audit trail of user decisions.
