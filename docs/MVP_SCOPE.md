# MVP Scope — Nexora V1

To ensure rapid development, maintain strict focus, and prevent scope creep, this document outlines what is **in-scope** for the V1 Minimum Viable Product (MVP), what is **explicitly out-of-scope**, and what is deferred to **future phases**.

---

## 1. Must-Have V1 Features (In-Scope)

These features constitute the core product loop and are the only application features planned for implementation during the V1 release.

### 1.1 Authentication & Session Management
* **Description:** Secure user registration, sign-in, and sign-out capabilities to isolate user roadmaps and profile data.
* **MVP Scope details:**
  * Support for Email & Password credentials.
  * Secure route guards protecting the Dashboard, Roadmap, and Profile/Onboarding flows.
  * Planned Provider: **Supabase Auth**.

### 1.2 Interactive User Onboarding
* **Description:** A step-by-step user profiling form to gather baseline inputs for roadmap personalization.
* **MVP Scope details:**
  * Collection of education/professional status, current technical skills, confidence/proficiency levels, and previous projects.
  * Selection of a single target career goal (e.g., Frontend, Backend, AI/ML).
  * Collection of time availability parameters (hours per day, target study days).
  * Collection of chronological constraints (target placement date, internship start date, or overall study deadline).

### 1.3 Personalized Structured Roadmap
* **Description:** The core roadmap generated based on user onboarding parameters.
* **MVP Scope details:**
  * Schema-based representation: Roadmaps must not be single Markdown chunks. They are stored as structured database entities (Phases, Weeks, Topics, Tasks, Practice Activities, Milestones, and Projects).
  * Input-driven structure: Variations in user skills, goals, available time, and deadlines will yield meaningfully different paths.

### 1.4 Dashboard Interface
* **Description:** An action-oriented hub designed to prevent cognitive overload.
* **MVP Scope details:**
  * Focuses primarily on **Today's Tasks** (displays the next 1–3 immediate actions).
  * Displays the current phase objective, overall progress metrics, and upcoming milestone.
  * Single-click CTA to immediately resume the last active task.

### 1.5 Task Tracking System
* **Description:** A persistent tracking mechanism for individual roadmap nodes.
* **MVP Scope details:**
  * Granular task states: `Pending`, `In Progress`, `Completed`, `Skipped`.
  * Real-time persistence: State updates immediately update the database to track actual progress.

### 1.6 Adaptive Scheduler Engine
* **Description:** Real-time adjustments to remaining roadmap phases based on progress patterns or user updates.
* **MVP Scope details:**
  * Dynamic timeline adjustment if a user updates their daily availability, adds/removes study days, or changes their target deadline.
  * Task redistribution if a user falls behind milestones or finishes significantly ahead of schedule.
  * **Strict Rule:** Historical completed and skipped tasks must never be modified or erased during recalculation.

### 1.7 Context-Aware AI Mentor
* **Description:** A contextual chatbot providing learning guidance.
* **MVP Scope details:**
  * Grounded assistant that references the user's career goal, active phase, current task, and history.
  * Capability to answer conceptual queries, explain tasks, or recommend study strategies.

---

## 2. Explicitly Out-of-Scope (V1)

The following features are **not** part of the V1 MVP. To prevent code churn and maintain a lean footprint, no codebase architecture, placeholder folders, or database tables should be created for these items in Phase 1.

* **Resume Analysis:** Automatic parsing of user resumes (PDF/DOCX) to pre-fill onboarding skills.
* **GitHub Profile Analysis:** Automatic reading of a user's GitHub repositories, commits, and languages to calibrate onboarding or verify completed projects.
* **LeetCode Synchronization:** Automatic retrieval of a user's solved LeetCode problems to auto-complete coding tasks or milestones.
* **Calendar Integration:** Synchronizing task deadlines with external calendars (e.g., Google Calendar, Outlook) or blocking out study time.
* **Native Mobile Application:** Native iOS or Android wrappers or custom mobile builds. (Responsive web design is the exclusive mobile target).
* **Community Roadmap Sharing:** Public sharing of personalized roadmaps, social comments, or public profile pages.
* **Team Learning Plans:** Multi-user shared roadmaps, organization dashboards, or peer collaboration tools.
* **Leaderboards & Gamification:** Experience points (XP), streak counters, badges, and user comparison leaderboards.
* **Placement Readiness Scoring:** Complex predictive models scoring a user's exact probability of passing a specific company's interview process.
* **Multiple Simultaneous Roadmaps:** Users can only have **one** active career roadmap at any given time. Creating a new roadmap will archive or replace the active one.

---

## 3. Future Possibilities (Phase 2 & Beyond)

While out-of-scope for the MVP, these capabilities are anticipated for future phases and influence our high-level architecture decisions:

1. **Integration Frameworks (GitHub, LeetCode, Resume APIs):** 
   * *Architecture impact:* The onboarding schema and task system must be extensible, allowing external progress verifiers (like a webhook from GitHub or LeetCode API) to change a task's state from `In Progress` to `Completed`.
2. **Social and Multi-Tenant Schemas:** 
   * *Architecture impact:* The database design should structure users, profiles, and roadmaps independently, allowing future relations such as Teams or public sharing links without refactoring core roadmap schemas.
3. **Calendar Synchronizers:** 
   * *Architecture impact:* The scheduler engine must expose clean endpoints or events when tasks are recalculated, allowing external sync engines to pull schedule updates.
