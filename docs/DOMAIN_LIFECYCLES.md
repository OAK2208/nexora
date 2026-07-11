# Domain Lifecycles & State Transitions — Nexora

This document defines the states, allowed transitions, prohibited triggers, and history preservation rules for all lifecycle-managed objects in the Nexora domain.

---

## 1. Goal Lifecycle

The **Goal** entity models a long-term career track target.

```mermaid
stateDiagram-v2
    [*] --> Draft : Create Goal
    Draft --> Active : Complete Onboarding / Activate
    Draft --> Archived : Delete Draft
    
    Active --> Paused : Manually Pause
    Active --> Completed : Progress reaches 100%
    Active --> Archived : Delete/Archive Goal
    
    Paused --> Active : Manually Resume
    Paused --> Archived : Delete/Archive Goal
    
    Completed --> Archived : Archive Completed Goal
    Archived --> Active : Restore Archived Goal (Optional)
```

### 1.1 States Definition
* **Draft:** The goal is initialized, but onboarding settings or initial configurations are incomplete. It is excluded from dashboard planning.
* **Active:** The goal participate in normal dashboard scheduling. Its tasks contribute to the daily "Today" list.
* **Paused:** The goal's progress is frozen. Tasks remain in history, but they are excluded from the current "Today" scheduler.
* **Completed:** All associated tasks in the active roadmap version are complete.
* **Archived:** The goal is hidden from normal active views, but its historical records (progress, chats, roadmaps) are preserved.

### 1.2 Transitions Matrix
* **Allowed Transitions:**
  * `Draft` ──> `Active`: User submits onboarding details or finishes setup.
  * `Active` <──> `Paused`: Explicit user toggle in Goal settings.
  * `Active` ──> `Completed`: System-derived. Triggered when active roadmap progress reaches 100%.
  * `Active` / `Paused` / `Completed` ──> `Archived`: Explicit user action to archive the goal.
* **Prohibited Transitions:**
  * `Draft` ──> `Completed`: A goal cannot be complete before it is active.
  * `Archived` ──> `Completed` (Directly): Must be restored to `Active` first.

---

## 2. Onboarding Lifecycle

The **Onboarding** state tracks a user profile's progress through the personalization wizard.

```mermaid
stateDiagram-v2
    [*] --> Incomplete : User Registers
    Incomplete --> Incomplete : Save step data (1-6)
    Incomplete --> Completed : Submit Step 7 (Review)
    Completed --> Incomplete : Re-trigger onboarding (Reset Profile)
```

### 2.1 States Definition
* **Incomplete:** The user has not submitted the 7-step onboarding wizard. Access to protected core routes is restricted.
* **Completed:** Onboarding is finished, triggering the first roadmap generation. Protected application routes are unlocked.

### 2.2 Transition Rules
* **Resuming Incomplete Onboarding:** If a user logs out at Step 4 and returns later, the system must read the saved onboarding state and restore them to Step 4, preventing redundant input.
* **Resetting Onboarding:** An onboarding state transitions back to `Incomplete` only if a user chooses to reset their profile from Settings, which flags their active roadmap as archived.

---

## 3. Roadmap Generation Lifecycle

Handles the transient execution flow when a roadmap is created by the system.

```mermaid
stateDiagram-v2
    [*] --> Pending : Onboarding Submitted
    Pending --> Generating : Process Starts
    Generating --> Ready : Valid Schema Parsed & Saved
    Generating --> Failed : AI Error / Schema Invalid
    Failed --> Generating : User clicks "Retry"
```

### 3.1 States Definition
* **Pending:** Generation request is queued in the system.
* **Generating:** The engine is actively parsing profiles and generating the roadmap structure.
* **Ready:** Generation finished. The output passed all validation checks and is ready to preview.
* **Failed:** The generator returned an error or the generated data violated schema invariants.

### 3.2 Transitions Matrix
* **Allowed Transitions:**
  * `Pending` ──> `Generating`: Triggered automatically by the scheduler.
  * `Generating` ──> `Ready`: AI successfully completes, and the payload matches schema.
  * `Generating` ──> `Failed`: System catches validation error or timeout.
  * `Failed` ──> `Generating`: Explicit user action clicking "Retry."
* **Prohibited Transitions:**
  * `Failed` ──> `Ready`: A failed state must be re-run; it cannot bypass generation.

---

## 4. Roadmap Version Lifecycle

Tracks individual structures generated for a roadmap. Only one version holds active authority at a time.

```mermaid
stateDiagram-v2
    [*] --> Generating : Onboarding Submit / Adaptation Proposal Accept
    Generating --> Ready : Generation & Validation Complete
    Generating --> Failed : AI Error / Invalid Schema
    Ready --> Current : User clicks "Start My Journey" / Proposal Accept
    Current --> Superseded : New Adaptation Version Activated
    Failed --> [*] : Discarded
```

### 4.1 States Definition
* **Generating:** The version is being structured.
* **Ready:** The version is successfully validated and available for preview.
* **Current:** The active version. It is the sole source of truth for the Today dashboard and progress metrics.
* **Superseded:** An archived historical record of a previously active roadmap structure.
* **Failed:** Discarded due to validation errors.

### 4.2 Transitions Matrix
* **Allowed Transitions:**
  * `Generating` ──> `Ready` / `Failed`: On calculation success or failure.
  * `Ready` ──> `Current`: Triggered by explicit user activation (e.g. clicking "Start My Journey" or accepting a proposal).
  * `Current` ──> `Superseded`: Occurs automatically when a newly accepted version becomes `Current`.
* **Prohibited Transitions:**
  * `Superseded` ──> `Current` (Directly): Superseded versions are read-only records. Returning to a past version requires generating a new roadmap version based on those parameters.
  * Only **one** version of a Roadmap can hold the state of `Current` at any time.

---

## 5. Task Lifecycle

Tasks represent granular, executable work units.

```mermaid
stateDiagram-v2
    [*] --> NotStarted : Roadmap Activated
    NotStarted --> InProgress : User starts task
    NotStarted --> Completed : User checks task done
    NotStarted --> Skipped : User bypasses task
    
    InProgress --> Completed : User checks task done
    InProgress --> Skipped : User bypasses task
    InProgress --> NotStarted : User resets task
    
    Completed --> NotStarted : User unchecks task
    Skipped --> NotStarted : User unskips task
```

### 5.1 States Definition
* **Not Started:** The task is pending.
* **In Progress:** The user has marked the task as their active focus.
* **Completed:** The task is checked done. Has a completion timestamp.
* **Skipped:** Bypassed because the user knows the content or chose to skip it.

### 5.2 Transition Rules
* **Explicit User Triggers:** All task state transitions are driven by direct user action. The system does not automate task state mutations (e.g. missing a date does not auto-skip a task).
* **Progress Impact:** Switching tasks to `Completed` or `Skipped` increments derived progress. Reopening them (`Completed` / `Skipped` ──> `Not Started`) decrements progress.

---

## 6. Adaptation Proposal Lifecycle

Manages the validation and confirmation cycle for structural roadmap changes.

```mermaid
stateDiagram-v2
    [*] --> Proposed : Trigger Condition Met
    Proposed --> Accepted : User reviews & confirms changes
    Proposed --> Rejected : User clicks "Cancel" / "Keep Current"
    Proposed --> Expired : Settings change again before decision
    Accepted --> [*] : Commit new Roadmap Version
    Rejected --> [*] : Discard delta, keep old Version
    Expired --> [*] : Discard delta
```

### 6.1 States Definition
* **Proposed:** Delta generated and presented to user.
* **Accepted:** User confirmed the proposal.
* **Rejected:** User declined the proposal.
* **Expired:** Bypassed by a newer proposal before the user could make a decision.

### 6.2 Transition Rules
* **Confirmation Guard:** An `Adaptation Proposal` cannot transition to `Accepted` without explicit user action. Acceptance is the only pathway that triggers the generation of a new `Roadmap Version` (Current).
