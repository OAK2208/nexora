# Product Requirements Document (PRD) — Nexora

**Version:** 1.0  
**Status:** Approved for Phase 1 (Documentation Only)  
**Target Release:** V1 MVP  

---

## 1. Product Overview & Vision

Nexora is a production-oriented software-as-a-service (SaaS) web application designed as an **adaptive AI learning and career roadmap platform**. 

### The Core Promise
> **"Know what to learn next."**

Unlike traditional learning platforms that present static, linear, and uniform roadmaps to every user, Nexora leverages artificial intelligence to analyze a user's unique background, goals, and daily progress to generate a personalized learning roadmap. This roadmap continuously adapts to the user's progress, time availability, deadlines, and conceptual understanding.

Nexora answers the daily questions that self-directed learners face:
* *What should I learn next?*
* *What should I study today?*
* *How much should I study each day?*
* *Which topics can I skip because I already know them?*
* *Which projects should I build to demonstrate competency?*
* *Am I progressing fast enough to meet my target placement or internship deadline?*
* *How can I adjust my load if I fall behind or if my daily schedule changes?*

---

## 2. Problem Statement & Proposed Solution

### The Problem
Most online roadmap platforms (e.g., roadmap.sh) and educational curricula are static. They do not account for:
1. **Existing Knowledge & Skills:** Users are forced to manually filter out what they already know, or repeat foundational content they have already mastered.
2. **Dynamic Constraints:** Real-life schedules change. Available study hours fluctuate, and deadlines (e.g., college placement seasons or internship start dates) create high-pressure windows.
3. **Pace & Progress:** A user's actual comprehension rate and task completion rate are ignored. If a user falls behind, the static roadmap does not help them redistribute the remaining work to catch up.
4. **Lack of Clear Daily Action:** Users are often overwhelmed by a massive, multi-month tree of nodes, leading to analysis paralysis rather than a simple daily action item.

### The Solution (Nexora)
Nexora solves this by transforming the static roadmap into an active, database-driven roadmap. It builds a detailed user profile during onboarding and feeds this data into a structured system to produce a dynamic roadmap. The platform:
- Guides the user day-by-day with a prioritized task list.
- Intelligently recalibrates the timeline and future tasks when constraints change (e.g., a changed deadline or daily availability).
- Integrates an AI mentor that is fully aware of the user's specific roadmap and current task context to answer conceptual or learning-direction questions.

---

## 3. Target Audience & Personas

### 3.1 Primary V1 Target Users
* **College Students:** Preparing for upcoming campus placement drives, internships, or academic project deadlines.
* **Beginner & Self-Taught Developers:** Transitioning into tech from other fields or starting from scratch, requiring high structure and guidance.
* **Internship Seekers:** Individuals trying to build a competitive portfolio and skill set under a strict calendar deadline.
* **Early-Career Developers:** Professionals looking to pivot career tracks (e.g., from Frontend to Backend) or fill critical skill gaps.

### 3.2 Primary V1 Persona: The Internship Seeker (Alex)
* **Demographics:** 3rd-year Computer Science student.
* **Context:** Has basic Python knowledge from college, but has never built a complete full-stack web application.
* **Goal:** Wants to land a Full-Stack Developer internship in exactly 4 months.
* **Pain Points:** Overwhelmed by the number of technologies (React, Next.js, Node.js, Express, Postgres, Docker). Doesn't know how to allocate daily study hours (2 hours/day on weekdays, 5 hours/day on weekends) to be industry-ready on time.
* **Needs:** A curated weekly checklist that adapts if semester exams interrupt study time, and practical project suggestions.

### 3.3 Initial Career Tracks (Supported in Product Concept)
* Frontend Development
* Backend Development
* Full-Stack Development
* Java Development
* AI / Machine Learning
* Data Analysis

---

## 4. Core Product Loop

The Nexora user experience follows a structured, continuous loop:

```mermaid
graph TD
    A[Landing Page] --> B[Sign Up / Login]
    B --> C[Personalized Onboarding]
    C --> D[User Profile Analysis]
    D --> E[Personalized Roadmap Generation]
    E --> F[Roadmap Review]
    F --> G[Dashboard]
    G --> H[Today's Tasks]
    H --> I[User Completes, Skips, or Progresses Tasks]
    I --> J[Progress Recorded]
    J --> K{Adaptation Triggered?}
    K -- Yes --> L[Adapt Future Roadmap]
    L --> G
    K -- No --> G
    G -.-> M[AI Mentor Guidance]
```

1. **Discovery:** User arrives at the Landing Page and understands the "Know what to learn next" value proposition.
2. **Entry:** User signs up and is guided to onboarding.
3. **Profiling:** User inputs skills, constraints, schedule, deadlines, and career goals.
4. **Generation:** Nexora generates a structured, personalized roadmap.
5. **Action:** The Dashboard presents the user with a focused task list for today.
6. **Execution & Feedback:** The user acts on tasks, and the system dynamically updates state.
7. **Recalibration:** If the user falls behind or changes schedule constraints, the remaining roadmap updates while preserving completed history.
8. **Support:** The AI Mentor provides contextual help based on the active node.

---

## 5. MVP Feature Scope

### 5.1 Authentication (Planned)
* **Registration/Login/Logout:** Email/Password and social OAuth.
* **Session Management:** Secure token persistence.
* **Protected Routes:** Only authenticated users can access onboarding, roadmaps, dashboards, and AI mentors.
* *Note: The planned provider is Supabase Auth.*

### 5.2 User Onboarding
An interactive questionnaire gathering:
* **Academic/Professional Status:** Current education level and job status.
* **Technical Baseline:** Programming languages known, technical skills, and corresponding confidence levels.
* **Completed Projects:** Types of projects already completed.
* **Career Goal:** Target career track (e.g., Frontend, Backend).
* **Constraints:** Daily available study hours, preferred learning days, and the target deadline (e.g., placement or internship date).

### 5.3 Personalized Roadmap
The generated roadmap represents a strict structural hierarchy:
* **Roadmap**: Contains meta-information (goal, estimated duration).
  * **Phases**: Sequential stages of the roadmap, each with a clear phase objective and final projects.
    * **Weeks**: Chronological divisions.
      * **Topics**: Conceptual units.
        * **Tasks**: Individual units of work (readings, videos, tutorials).
        * **Practice Activities**: Hands-on coding exercises.
        * **Milestones**: Assessment points or completion checks.
  * **Final Readiness Goal**: A summary of target competencies upon completion.

### 5.4 Dashboard
The focal interface of the platform:
* **Today's Tasks:** Primary focal area listing current actionable items.
* **Current Phase & Weekly Progress:** Visual indicator of phase status.
* **Overall Progress Tracker:** Percentage metric toward the final readiness goal.
* **Upcoming Milestone:** Reminder of the next major checkpoint.
* **Continue-Learning Action:** A single-click CTA to resume the most recent active task.

### 5.5 Task System
Tracks progress using the following statuses:
* `Pending`: Not yet started or locked behind prerequisites.
* `In Progress`: Actively being worked on by the user.
* `Completed`: Finished and marked as done (persisted in database).
* `Skipped`: Bypassed because the user already possesses the skill or chose to bypass it.

### 5.6 Adaptive Roadmap Engine
An intelligent scheduler that recalculates future roadmap objects under the following conditions:
* User falls behind a milestone deadline.
* User completes tasks significantly ahead of schedule.
* User skips a topic (making adjacent prerequisites redundant).
* User updates constraints (changes daily study hours, preferred learning days, or deadlines).
* *Rule:* Completed tasks and historical progress must never be modified or deleted during adaptation.

### 5.7 AI Mentor
A context-aware assistant accessible from the dashboard and task view:
* Evaluates the user's active goal, current phase, task list, and completed work.
* Answers questions related to topics, code exercises, or career directions.
* Refers back to the roadmap structure to ground conversation in the user's actual trajectory.

---

## 6. Functional Requirements

### 6.1 Authentication & Profile
- **FR-AUTH-1:** The application must restrict access to all post-login pages (Dashboard, Onboarding, Roadmaps) to authenticated sessions.
- **FR-AUTH-2:** The application must redirect unauthenticated users accessing protected paths to the login page.

### 6.2 Onboarding Workflow
- **FR-ONB-1:** The onboarding step must be mandatory for newly registered users before accessing the dashboard.
- **FR-ONB-2:** The application must capture the user's career track selection, experience level, skill set, daily time budget, and target deadline.
- **FR-ONB-3:** The application must store user profiles in a structured schema.

### 6.3 Roadmap Generation & Representation
- **FR-RDM-1:** The roadmap must be stored as structured JSON/relational records in the database, mapping strictly to the defined schema (Phases, Weeks, Topics, Tasks, Projects).
- **FR-RDM-2:** Every roadmap task must have a unique identifier, description, resource link (where applicable), and status.
- **FR-RDM-3:** The application must validate AI-generated roadmap structures against a predefined schema validator before saving to the database.

### 6.4 Dashboard & Task Interaction
- **FR-DSH-1:** The dashboard must display a maximum of 3 prioritized tasks for the current day to avoid information overload.
- **FR-DSH-2:** The user must be able to change task states (`Completed`, `In Progress`, `Skipped`, `Pending`).
- **FR-DSH-3:** The system must immediately persist task state updates to the database.

### 6.5 Dynamic Scheduler / Adaptation
- **FR-ADP-1:** The application must monitor completion progress relative to the target deadline.
- **FR-ADP-2:** When a user modifies their profile constraints (e.g., reducing available study hours from 3 to 1 per day), the application must recalculate the remaining timeline and distribute tasks accordingly.
- **FR-ADP-3:** The adaptation algorithm must keep all tasks marked as `Completed` untouched.

### 6.6 AI Mentor Interface
- **FR-MEN-1:** The AI Mentor panel must load with context matching the user's active phase, topic, and last worked-on task.
- **FR-MEN-2:** The user must be able to ask free-text questions related to their current task.

---

## 7. Non-Functional Requirements

### 7.1 Performance
- **NFR-PERF-1:** The onboarding questionnaire and dashboard must load in under 1.5 seconds under normal network conditions.
- **NFR-PERF-2:** Roadmap adaptation updates (if involving backend processing) must complete within 3 seconds, presenting a loader or progress state to the user.

### 7.2 Usability & Responsiveness
- **NFR-USA-1:** The entire layout must be responsive, accommodating breakpoints for mobile (portrait/landscape), tablet, and desktop viewports.
- **NFR-USA-2:** The interface must use clear visual hierarchies and accessible contrast ratios following WCAG AA guidelines.

### 7.3 Security & Privacy
- **NFR-SEC-1:** User profile data, credentials, and progress history must be stored securely.
- **NFR-SEC-2:** Database operations must use proper row-level security (RLS) to ensure users can only view or modify their own roadmaps and profiles.

### 7.4 Reliability
- **NFR-REL-1:** If the AI generator fails to produce a valid roadmap schema, the application must catch the validation error, log the incident, and gracefully retry or notify the user without crashing the UI.

---

## 8. Product Rules

1. **Rule 1 — AI output is not automatically trusted:** All incoming AI payload structures must be strictly parsed and validated against application-defined schemas before database writing.
2. **Rule 2 — Completed progress must be preserved:** Any adaptation, regeneration, or reschedule operations must never erase or modify previously completed (`Completed` or `Skipped`) tasks.
3. **Rule 3 — Personalization must be meaningful:** Generative roadmap logic must produce distinct paths reflecting the user's specific skill baseline, timeline, and daily hourly availability.
4. **Rule 4 — The product prioritizes the next action:** The user experience must emphasize daily micro-goals (Today's Tasks) rather than presenting a massive, static tree structure.
5. **Rule 5 — Structured roadmap data:** Roadmaps are represented as structured database records, allowing tracking, sorting, and granular updates, rather than raw Markdown text fields.
6. **Rule 6 — Controlled adaptation:** Re-generation and timeline updates are triggered by explicit milestone breaches or direct user request to modify constraints, rather than continuously after every minor task action.
7. **Rule 7 — Scope discipline:** Features must be built phase by phase. Speculative or out-of-scope capabilities must not be scaffolded or coded ahead of schedule.

---

## 9. Assumptions & Constraints

### Assumptions
- Users have basic internet connectivity to load educational resources.
- Users possess the self-discipline to truthfully mark tasks as completed.
- Third-party learning resources referenced by the roadmap remain publicly accessible.

### Constraints
- No external packages can be installed or modified during Phase 1.
- No application code changes allowed during Phase 1.
- The project stack is constrained to Next.js, TypeScript, Tailwind CSS, and the planned integration of Supabase.
- AI APIs, databases, and authentication endpoints are conceptual for V1 and must not be implemented in code.

---

## 10. V1 Success Criteria

The V1 MVP of Nexora is considered successful if a user can:
1. Create a secure account via the authentication interface.
2. Complete the personalized onboarding questionnaire.
3. Receive a structured, highly personalized roadmap corresponding to their target career track and constraints.
4. Open a clean, responsive interface that clearly outlines what to study next.
5. View their task list for the current day.
6. Progress through, complete, and skip tasks with persistent database updates.
7. View dynamic, updated calculations of their overall completion progress.
8. Interact with an AI mentor that provides responses tailored to their active roadmap topic.
9. Modify study constraints (hours/day, deadlines) and receive an adjusted roadmap structure.
10. Navigate the application smoothly across mobile, tablet, and desktop devices.
