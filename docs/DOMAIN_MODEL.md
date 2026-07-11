# Conceptual Domain Model — Nexora

This document defines the conceptual domain model for Nexora. It serves as an implementation-independent blueprint mapping the core entities, attributes, responsibilities, relationships, and business boundaries. It focuses strictly on logical concepts rather than physical database table layouts or code interfaces.

---

## 1. Bounded Conceptual Areas

The Nexora domain is organized into seven core conceptual sub-domains:

1. **Identity & Profile:** Separates the authentication layer from the application profile, housing core user settings and onboarding status.
2. **Goals & Planning:** Handles career track targets, time budgets, chronological deadlines, and time allocation across active pursuits.
3. **Skills Catalog:** Models user competencies using a hybrid taxonomy (canonical skill sets mixed with custom user-entered skills) mapped to global proficiencies.
4. **Roadmaps:** Structures the learning curricula into static hierarchical versions containing phases, weeks, tasks, and achievements.
5. **Progress & History:** Tracks daily check-ins, task states, completion timestamps, and computes dynamic completions.
6. **Roadmap Adaptation:** Proposes schedule or structural adjustments based on deadline changes or milestone delays, preserving historical progress.
7. **AI Mentor Dialogues:** Models contextual message streams anchored to active goals and tasks.

---

## 2. Mermaid Relationship Diagram

The diagram below represents the logical relationships and cardinality among the entities in the domain model.

```mermaid
erDiagram
    AuthIdentity ||--o| UserProfile : "corresponds to"
    UserProfile ||--o| LearningAvailability : "defines"
    UserProfile ||--o| UserSkill : "possesses"
    UserProfile ||--o{ Goal : "pursues"
    UserProfile ||--o{ MentorConversation : "conducts"
    
    Skill ||--o{ UserSkill : "categorizes"
    Skill ||--o{ GoalRelevantSkill : "classifies"
    
    Goal ||--o{ GoalRelevantSkill : "requires"
    Goal ||--o| GoalTimeAllocation : "allocates"
    Goal ||--o{ Roadmap : "structures"
    Goal ||--o{ MentorConversation : "contextualizes"
    
    Roadmap ||--o{ RoadmapVersion : "contains"
    
    RoadmapVersion ||--o{ Phase : "organizes"
    RoadmapVersion ||--o{ AdaptationProposal : "triggers"
    RoadmapVersion ||--o{ Milestone : "evaluates"
    
    Phase ||--o{ Week : "groups"
    Phase ||--o{ Milestone : "triggers"
    
    Week ||--o{ Task : "schedules"
    
    AdaptationProposal ||--o| RoadmapVersion : "proposes new version"
    
    MentorConversation ||--o{ MentorMessage : "contains"
    MentorConversation ||--o| Task : "references current context"
```

---

## 3. Core Entity Definitions

### 3.1 Identity & Profile Area

#### User Profile
* **Responsibility:** Represents the user within the Nexora application. Extends authentication details with operational learning settings.
* **Important Attributes:**
  * `display_name` (Text)
  * `current_status` (e.g., Student, Career Pivot, Self-taught)
  * `general_experience_level` (No Experience, Beginner, Intermediate, Advanced)
  * `onboarding_completed` (Boolean flag)
  * `created_at` (Timestamp)
* **Ownership / Boundaries:** Owned 1-to-1 by an external `Auth Identity`. Owns `Learning Availability`, `Goals`, `User Skills`, and `Mentor Conversations`.

#### Learning Availability
* **Responsibility:** Defines the user's global time budget for learning activities.
* **Important Attributes:**
  * `total_weekly_hours` (Derived from day allocations)
  * `daily_allocations` (Array of key-value pairs mapping Days of Week to hours, e.g., `[Monday: 2 hours, Saturday: 5 hours]`)
* **Ownership / Boundaries:** Owned 1-to-1 by a `User Profile`. Serves as the global limit for goal-specific time allocations.

---

### 3.2 Goals & Planning Area

#### Goal
* **Responsibility:** Defines a target state or professional career track the user is actively working toward.
* **Important Attributes:**
  * `career_track` (e.g., Frontend, Backend, Java Backend, Data Analysis, AI/ML)
  * `target_deadline` (Optional Date)
  * `user_priority` (High, Medium, Low - user-defined input)
  * `lifecycle_state` (Draft, Active, Paused, Completed, Archived)
* **Ownership / Boundaries:** Owned by a `User Profile` (1-to-many relationship; a user can pursue multiple goals simultaneously). Owns a single logical `Roadmap`.

#### Goal Time Allocation
* **Responsibility:** Designates a portion of the user's global `Learning Availability` to a specific `Goal`.
* **Important Attributes:**
  * `allocated_weekly_hours` (Duration)
* **Ownership / Boundaries:** Linked 1-to-1 with a `Goal`. Subject to the global constraint validation: the sum of all goal allocations must not exceed the user's global weekly available hours.

---

### 3.3 Skills Area

#### Skill (Taxonomy)
* **Responsibility:** Acts as a canonical classification of a concept (e.g., "Java Core", "REST API Design").
* **Important Attributes:**
  * `skill_name` (Text)
  * `is_canonical` (Boolean - distinguishes system-defined skills from custom user-entered skills)
* **Ownership / Boundaries:** Exists as a global entity. Referenced by `User Skills` (to build user profiles) and `Goal Relevant Skills` (to connect tasks/roadmaps to conceptual goals).

#### User Skill
* **Responsibility:** Represents a skill possessed by the user, captured during onboarding or updated through progress.
* **Important Attributes:**
  * `proficiency_level` (No Experience, Beginner, Intermediate, Advanced)
  * `last_assessed_at` (Timestamp)
* **Ownership / Boundaries:** Owned by `UserProfile` (1-to-many). References a single `Skill`.

#### Goal-Relevant Skill
* **Responsibility:** Associates a `Skill` with a specific learning `Goal`.
* **Important Attributes:**
  * `importance_weight` (Required, Nice-to-have)
* **Ownership / Boundaries:** Resolves the many-to-many relationship between `Goal` and `Skill`.

---

### 3.4 Roadmaps Area

#### Roadmap
* **Responsibility:** Represents the overall learning blueprint generated to achieve a specific `Goal`.
* **Important Attributes:**
  * `created_at` (Timestamp)
  * `active_version_number` (Integer)
* **Ownership / Boundaries:** Owned 1-to-1 by a `Goal`. Owns multiple sequential `Roadmap Versions` (version history).

#### Roadmap Version
* **Responsibility:** A static snapshot of a roadmap's structure at a specific point in time or after a confirmed adaptation.
* **Important Attributes:**
  * `version_number` (Integer)
  * `version_lifecycle_state` (Generating, Ready, Current, Superseded, Failed)
  * `estimated_total_weeks` (Integer)
  * `personalized_rationale` (Text explaining why this structure matches the profile)
  * `activated_at` (Timestamp - when it became the Current version)
* **Ownership / Boundaries:** Owned by a `Roadmap` (1-to-many). Owns `Phases` and `Milestones`. Only one version per Roadmap can hold the state of `Current` at any time.

#### Phase
* **Responsibility:** A logical segment of the roadmap focusing on a high-level educational target (e.g., "Phase 1: Web Foundations").
* **Important Attributes:**
  * `phase_sequence` (Integer)
  * `phase_objective` (Text summary)
* **Ownership / Boundaries:** Owned by a `Roadmap Version` (1-to-many). Owns `Weeks`.

#### Week
* **Responsibility:** A chronological division representing a single unit of study time.
* **Important Attributes:**
  * `week_number` (Integer relative to the Phase)
  * `planned_start_date` (Date - dynamically calculated based on schedule)
* **Ownership / Boundaries:** Owned by a `Phase` (1-to-many). Owns `Tasks`.

#### Task
* **Responsibility:** The smallest actionable learning unit representing actual work.
* **Important Attributes:**
  * `task_name` (Text)
  * `task_type` (Conceptual Reading, Video Tutorial, Practice Activity, Code Exercise)
  * `task_state` (Not Started, In Progress, Completed, Skipped)
  * `estimated_duration_minutes` (Integer)
  * `planned_date` (Date)
  * `completed_at` (Optional Timestamp)
* **Ownership / Boundaries:** Owned by a `Week` (1-to-many). Owns state updates directly.

#### Milestone
* **Responsibility:** A critical checkpoint representing phase validation or major skill acquisition. Milestones are achievements, not tasks.
* **Important Attributes:**
  * `milestone_name` (Text)
  * `required_tasks_count` (Integer - number of tasks that must be completed to unlock)
  * `is_achieved` (Derived Boolean)
* **Ownership / Boundaries:** Owned by `Roadmap Version` or linked to a `Phase`. Checked when evaluating progress.

---

### 3.5 Adaptation Area

#### Adaptation Proposal
* **Responsibility:** Models a proposed modification to the active roadmap, triggered by constraint updates or milestone slip, requiring user confirmation.
* **Important Attributes:**
  * `trigger_reason` (e.g., Schedule Constraint Update, Falling Behind, Ahead of Schedule)
  * `proposal_lifecycle_state` (Proposed, Accepted, Rejected, Expired)
  * `proposed_schema_delta` (Structured description of target phase/week task moves)
  * `proposed_at` (Timestamp)
  * `decided_at` (Optional Timestamp)
* **Ownership / Boundaries:** Created in relation to an active `Roadmap Version`. If accepted, results in a new `Roadmap Version` with the lifecycle state `Current`, while the old version becomes `Superseded`.

---

### 3.6 AI Mentor Area

#### Mentor Conversation
* **Responsibility:** Represents an isolated conversation thread between the user and the AI assistant.
* **Important Attributes:**
  * `thread_title` (Text)
  * `created_at` (Timestamp)
* **Ownership / Boundaries:** Owned by `UserProfile` (1-to-many). Can optionally reference a `Goal` or `Task` for contextual boundary grounding.

#### Mentor Message
* **Responsibility:** A single dialogue exchange within a conversation thread.
* **Important Attributes:**
  * `role` (User, Assistant, System)
  * `content` (Text payload)
  * `sent_at` (Timestamp)
* **Ownership / Boundaries:** Owned by a `Mentor Conversation` (1-to-many).

---

## 4. Stored vs. Derived Data Rules

To keep the database lean and prevent sync anomalies, Nexora prioritizes derived progress calculations over hardcoded values:

| Concept | Nature | Source of Truth / Derivation Logic |
| :--- | :--- | :--- |
| **Task State** | **Stored** | Set explicitly by user interactions (`Not Started`, `In Progress`, `Completed`, `Skipped`). |
| **Completion Timestamp** | **Stored** | Recorded the moment a task state switches to `Completed`. |
| **Goal Time Allocation** | **Stored** | Set by user during onboarding/settings. |
| **Total Weekly Hours** | **Derived** | Sum of daily values in `Learning Availability`. |
| **Week Progress (%)** | **Derived** | `(Completed Tasks + Skipped Tasks) / (Total Tasks in Week)` |
| **Phase Progress (%)** | **Derived** | `(Completed Tasks + Skipped Tasks) / (Total Tasks in Phase)` |
| **Roadmap Progress (%)** | **Derived** | `(Completed Tasks + Skipped Tasks) / (Total Tasks in Active Version)` |
| **Milestone Achievement** | **Derived** | Evaluated by checking if all prerequisite tasks or phase projects have been marked `Completed` or `Skipped`. |
| **Task Overdue State** | **Derived** | True if `task_state` is NOT (`Completed` or `Skipped`) AND current system date is greater than `planned_date`. |

---

## 5. Historical Data Preservation Rules

1. **Progress Permanent Retention:** When a roadmap is adapted (generating a new `Roadmap Version`), the system must copy the completed/skipped tasks' historical records to ensure progress is not lost. Completed tasks must never reappear as uncompleted tasks in a new version.
2. **Version Archival (Supersession):** Old versions of a roadmap must not be deleted. They are updated to `Superseded` and archived, allowing users to view historical study trends and analyze past velocities.
3. **No Silent Mutations:** An AI response or advice cannot write changes to the roadmap directly. It can only spawn an `Adaptation Proposal` object. Roadmap mutations occur only when the user accepts a proposal, writing a new `Roadmap Version`.
4. **Archival over Hard Deletes:** Deactivating a goal updates its lifecycle state to `Archived` rather than deleting records, maintaining integrity. Incomplete draft data (e.g. `Draft` goals or `Expired` proposals) can be garbage-collected or deleted after expiration.
