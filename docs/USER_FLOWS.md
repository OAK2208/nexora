# User Flows — Nexora

This document outlines the primary user journeys and dynamic flow sequences within Nexora. It details how users move between public areas, complete onboarding, view generated roadmaps, track daily study tasks, and confirm AI-guided roadmap adjustments.

---

## 1. New Visitor & Sign-Up Flow

This flow maps the transition from an unauthenticated visitor to an active user entering the onboarding sequence.

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant AuthSystem as Supabase Auth (Planned)
    participant Database as Database (Planned)
    
    User->>Browser: Visit Landing Page (/)
    Browser-->>User: Render Landing Page & CTA
    User->>Browser: Click "Get Started"
    Browser->>Browser: Redirect to Sign-Up Screen (/signup)
    User->>Browser: Input Email, Password & Submit
    Browser->>AuthSystem: Request Registration
    AuthSystem-->>Browser: Success Token + Set Session Cookie
    Browser->>Database: Query User Profile Status
    Database-->>Browser: User profile does not exist (New User)
    Browser->>Browser: Route User to `/onboarding`
```

1. **Discovery:** The user visits `/`. They are presented with the primary core promise: *"Know what to learn next."*
2. **Access:** The user clicks the primary "Get Started" call to action.
3. **Registration:** The user inputs credentials on the `/signup` route and submits.
4. **Initial Session:** The system logs in the user, registers the session, and checks onboarding status.
5. **Onboarding Force:** Since onboarding is incomplete, the system automatically redirects the user to step 1 of `/onboarding`.

---

## 2. New-User Onboarding Flow (7-Step Wizard)

The onboarding flow is designed as a focused, step-by-step wizard. It collects critical personalization data without overwhelming the user.

### Onboarding Steps
* **Step 1 — About You:** User details their educational/professional status (e.g., College Student, Career Pivot) and general experience level.
* **Step 2 — Your Goal:** User selects their target career track from the initial support options (e.g., Frontend, Backend, Full-Stack, Java, AI/ML, Data Analysis).
* **Step 3 — Current Skills:** User specifies technologies they already know (e.g., Python, CSS) to skip matching foundation nodes.
* **Step 4 — Experience:** User selects the complexity level of practical projects they have already completed.
* **Step 5 — Your Schedule:** User defines daily available hours and preferred learning days (e.g., Weekdays: 2h, Weekends: 4h).
* **Step 6 — Your Deadline:** User inputs their target completion deadline or key milestone dates (e.g., Placement season starting in 3 months). If they have no deadline, the step provides a bypass toggle.
* **Step 7 — Review:** A summary card displays all selections. The user can click any step name to navigate back and modify selections.

```mermaid
graph TD
    S1[Step 1: About You] -->|Continue| S2[Step 2: Goal]
    S2 -->|Continue| S3[Step 3: Skills]
    S3 -->|Continue| S4[Step 4: Experience]
    S4 -->|Continue| S5[Step 5: Schedule]
    S5 -->|Continue| S6[Step 6: Deadline]
    S6 -->|Continue| S7[Step 7: Review]
    
    S7 -->|Modify| S1
    S7 -->|Submit| GenPage[Roadmap Gen Screen]
    
    style S7 fill:#f9f,stroke:#333,stroke-width:2px
```

---

## 3. Roadmap Generation & Preview Flow

Following onboarding submission, the user enters the roadmap generation experience.

```
[Onboarding Submitted]
       │
       ▼
[Generation Screen (/generating)]
   - Display: Active status message ("Analyzing Profile...")
   - Action: Disable browser navigation alerts
   - Transition: AI generates structured roadmap data
       │
       ▼
[Roadmap Validation Check]
   - Passes schema validation?
      ├── Yes ──> Write to DB & Redirect to /roadmap/preview
      └── No  ──> Catch error, prompt retry without losing onboarding progress
```

### 3.1 The Generation Experience (`/generating`)
* The interface displays a clean processing screen with active state descriptions (e.g., *"Analyzing profile baseline..."*, *"Structuring weeks and topics..."*).
* A progress bar indicates status updates but avoids false absolute countdowns.

### 3.2 The Preview Page (`/roadmap/preview`)
Before the roadmap is activated on the primary dashboard, the user is presented with a summary view containing:
* **The High-Level Plan:** Visual summary of phases and objectives.
* **Timeline Commitment:** Total estimated duration based on available hours and learning tracks.
* **Personalized Rationale:** A short description explaining *why* this path was generated for them (e.g., *"Because you already know Python, we bypassed foundational programming concepts and started directly with backend frameworks."*).
* **Primary Trigger:** The user clicks the **"Start My Journey"** button to activate the roadmap, redirecting them to the `/today` dashboard.

---

## 4. Returning-User Flows

When a user logs back into Nexora, a router middleware logic determines their destination to prevent broken states:

```mermaid
graph TD
    A[User Authenticated] --> B{Profile Check}
    B -->|Onboarding Incomplete| C[Resume last Onboarding step]
    B -->|Onboarding Done, Roadmap Missing| D[Redirect to /generating or /onboarding]
    B -->|Active Gen In Progress| E[Redirect to /generating]
    B -->|Roadmap Active| F[Load Today Dashboard /today]
    B -->|Application Error| G[Load Recovery Error Page]
```

---

## 5. Today / Task Flow

The primary interactive hub of Nexora. The user visits this screen daily to complete tasks.

```
       [Today Dashboard (/today)]
                   │
                   ▼
       [Review Today's Prioritized Tasks] (Max 3 Tasks)
                   │
       ┌───────────┴───────────┐
       ▼                       ▼
 [Mark Task Complete]     [Skip Task]
       │                       │
       ▼                       ▼
[Record Progress DB]     [Mark skipped, adjust baseline]
       │                       │
       └───────────┬───────────┘
                   ▼
    [Check Phase/Milestone Progress]
                   │
  ┌────────────────┴────────────────┐
  ▼                                 ▼
[Tasks Remaining]       [Milestone Achieved]
  - Refresh dashboard     - Trigger milestone modal
                          - Propose next phase unlock
```

1. **Dashboard Entry:** The user lands on `/today`, displaying today's focus and tasks.
2. **Task Actions:**
   * **In-Progress:** User marks a task as `In Progress` to track focus.
   * **Completion:** User clicks the check checkbox. The task moves to `Completed` state and slides down to a collapsible "Completed Tasks" panel.
   * **Skipping:** User clicks a secondary "Skip" option. The system prompts: *"Are you sure you want to skip this topic? We will assume you already know this material."* On confirmation, status updates to `Skipped`.
3. **Reopening Completed Tasks:** Users can expand the "Completed Tasks" panel and uncheck any item, returning it to a `Pending` or `In Progress` state.

---

## 6. Roadmap Exploration Flow

Users can explore their wider learning journey on the `/roadmap` route.

* **Structural Hierarchy:** The screen displays vertical phase cards containing collapsible weekly lists.
* **Navigation Action:**
  * **Current Phase:** Highlighted and expanded by default.
  * **Future Phases:** Displayed collapsed by default to prevent visual fatigue. Users can click any phase card header to expand its weeks, topics, and tasks.
  * **Interactive Nodes:** Clicking a task inside a future week opens a side-drawer preview detailing task resources and objectives. The user can read details but cannot mark future tasks complete until prerequisites are resolved.

---

## 7. Progress & Milestones Flow

Provides the visual record of accomplishments.

* **Entry:** The user navigates to `/progress`.
* **State Check:**
  * **New User:** Displays an empty state card encouraging completion of their first task.
  * **Partial Data:** Displays overall completion percentage, current phase tracking bar, and count of milestones achieved.
  * **Activity Graph:** Shows task completions grouped by week.

---

## 8. Mentor & Contextual Help Flow

The AI Mentor answers questions while respecting active roadmap boundaries.

```
[User on Today/Roadmap Task Node]
           │
           ▼
[Click "Ask Mentor" on Task Card]
           │
           ▼
[Open Mentor Panel / Chat Overlay]
   - Preloaded Context: Goal, Current Phase, Active Task Topic
   - Display: Custom suggestions (e.g., "Why am I learning this?")
           │
           ▼
[User Submits Message]
           │
           ▼
[AI Responds within Task context]
           │
           ▼
[Prompt Roadmaprec-check if user asks to change goals/time]
```

* **Core Rule:** Ordinary chat responses cannot modify the database. If the user asks to change goals or available hours during a chat, the AI Mentor must not make direct changes. Instead, it must guide the user to the Profile Settings page or trigger the **Roadmap Adaptation Proposal Flow**.

---

## 9. Roadmap Adaptation Proposal Flow

If a user falls behind, changes schedule constraints, or skips an entire core section, this flow guides them through schedule adjustments without destructive changes.

```mermaid
sequenceDiagram
    actor User
    participant Browser as Client UI
    participant Mentor as AI Mentor / System Scheduler
    
    User->>Browser: Update Profile Schedule Constraints
    Browser->>Mentor: Query reschedule impact
    Mentor-->>Browser: Generate proposed roadmap delta
    Browser->>User: Display adaptation proposal (Before vs After)
    Note over User,Browser: Shows shifted weeks & preserved history
    Alt User Confirms
        User->>Browser: Click "Apply Changes"
        Browser->>Browser: Commit new schema & refresh /today
    Else User Cancels
        User->>Browser: Click "Keep Current Roadmap"
        Browser->>Browser: Discard delta, keep settings unchanged
    End
```

1. **Trigger:** The user changes settings (e.g., daily study hours decreased) or falls behind a major phase deadline.
2. **Analysis:** The system calculates a roadmap delta.
3. **Presentation:** The UI displays a comparison panel:
   * **Preserved:** Unaltered list of completed/skipped items.
   * **Before:** Old target completion date and topic weeks.
   * **After:** New target completion date and adjusted weekly distribution of remaining topics.
4. **Resolution:** The user must explicitly click "Apply Changes" or "Discard Changes."
