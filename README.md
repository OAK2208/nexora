# Nexora

### *Know what to learn next.*

---

## 1. Product Description
Nexora is a production-oriented SaaS web application designed as an **adaptive AI learning and career roadmap platform**. Most online roadmap sites present static, identical paths to every user, ignoring their background, timeline, and speed of learning. Nexora generates a personalized roadmap tailored to the user's current skills, career goals, daily time availability, and target deadlines. Using continuous progress tracking, Nexora dynamically adjusts future tasks to keep learners on track, helping them answer the most important daily question: *"What should I study next?"*

---

## 2. Problem Being Solved
Self-directed learning is often fragmented and overwhelming:
* **Static Curricula:** Existing roadmaps show the same nodes to a beginner and an intermediate developer.
* **Rigid Timelines:** Rigid schedules fail when life happens. If a user falls behind, they are left to adjust their study plan manually.
* **Cognitive Overload:** Users are presented with massive trees of skills instead of a small, actionable daily checklist.
* **Goal Pressures:** College students and career pivoters facing placement or internship deadlines need to know how to structure their daily availability to meet their goals on time.

---

## 3. High-Level V1 MVP Capabilities
* **Personalized Onboarding:** Captures education level, current skills, daily study hours, preferred learning days, and target deadlines.
* **Structured Roadmap Generation:** Generates a personalized learning roadmap with phases, weekly breakdown, topics, practice tasks, milestones, and projects.
* **Action-Oriented Dashboard:** Displays today's top tasks, current phase details, and overall completion progress.
* **Adaptive Scheduler:** Recalibrates remaining roadmap nodes if a user modifies their schedule, falls behind, or completes tasks ahead of schedule.
* **Context-Aware AI Mentor:** A chatbot grounded in the user's active goals and roadmap context to assist with learning queries.
* **Task System:** Real-time state updates (`Pending`, `In Progress`, `Completed`, `Skipped`) saved persistently.

---

## 4. Current Confirmed Core Stack
* **Framework:** Next.js 16 (App Router)
* **Language:** TypeScript
* **Styling:** Tailwind CSS
* **Database:** Supabase PostgreSQL (Schema established via migration)
* **Authentication:** Supabase Auth (Integrated with cookie-based SSR and Server Actions)
* **AI Provider:** Google Gemini (via `@google/genai` SDK)
* **Validation:** Zod (runtime schema validation for AI output)

*Note: The database schema is established and authentication is fully integrated with Next.js 16 App Router using cookie-based SSR, Server Actions, and proxy-level session refresh/redirection.*

---

## 5. Current Project Status
* **Phase 7 Complete:** AI-powered personalized roadmap generation and activation. Users can generate a structured roadmap from their onboarding data, preview it, and activate with "Start My Journey".
* **Phase 6 Complete:** Interactive 7-step onboarding wizard at `/onboarding` with progressive save state and database calibration.
* **Phase 5 Complete:** Authentication and Supabase application integration established.
* **Phase 4 Complete:** Database schema and security foundation established via Supabase migration.
* **Phase 3 Complete:** Product foundation, UX architecture, and conceptual data & domain design documents established.
* **Codebase State:** Next.js application integrated with Supabase Auth and client/server libraries. Authentication flows (sign-up, login, logout), user profile provisioning, route protection, 7-step onboarding wizard, AI roadmap generation, and roadmap activation are fully operational. App routes `/login`, `/signup`, `/onboarding`, `/generating`, `/roadmap/preview`, and `/today` are implemented.

---

## 6. Environment Variables
The following environment variables are required (see `.env.example`):

| Variable | Scope | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase anon/publishable key |
| `GEMINI_API_KEY` | Server-only | Google Gemini API key for roadmap generation |

---

## 7. Development Philosophy
* **Scope Discipline:** Strictly implement features phase by phase. Never build speculative logic or pull in packages for future features.
* **Progress Integrity:** Keep completed student records permanent. Adaptation engines should only reschedule future plans.
* **Schema Validation:** Treat AI outputs as untrusted user payloads. Validate structured AI responses before writing to the database.

---

## 8. Documentation Links
Detailed project specifications are located in the `docs/` folder:
* **[Product Requirements Document (PRD)](docs/PRD.md)** - Full feature requirements, target personas, and V1 functional/non-functional criteria.
* **[MVP Scope Guide](docs/MVP_SCOPE.md)** - Must-have features vs. explicitly out-of-scope capabilities to prevent scope creep.
* **[Product & Engineering Principles](docs/PRODUCT_PRINCIPLES.md)** - Architectural and design guidelines to steer future development.
* **[UX Architecture Specification](docs/UX_ARCHITECTURE.md)** - Locked navigation models, route classifications, and responsive view rules.
* **[User Journey & Interaction Flows](docs/USER_FLOWS.md)** - Diagrams and step-by-step walkthroughs for onboarding, task execution, and roadmap adaptations.
* **[Systematic Screen States Reference](docs/SCREEN_STATES.md)** - Detailed guide for application loading transitions, empty panels, error rollbacks, and boundary conditions.
* **[Conceptual Domain Model](docs/DOMAIN_MODEL.md)** - Object definitions, attributes, entity relationships, and Mermaid data hierarchies.
* **[Domain Lifecycles & State Transitions](docs/DOMAIN_LIFECYCLES.md)** - Visual state machines, allowed transition events, and historical preservation rules for goals, tasks, roadmaps, and proposals.
* **[Domain Invariants Specification](docs/DOMAIN_INVARIANTS.md)** - Non-negotiable structural constraints, validation rules, and progress derivation formulas.
* **[Database Schema Documentation](docs/DATABASE_SCHEMA.md)** - Physical PostgreSQL schema design, table inventory, RLS strategy, constraints, and referential action rationale.
