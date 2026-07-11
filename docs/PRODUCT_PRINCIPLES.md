# Nexora — Product & Engineering Principles

This document serves as the guide for all design, product, and engineering decisions throughout the lifecycle of the Nexora platform. These principles ensure that as the application scales, it remains stable, user-centric, secure, and architecturally sound.

---

## 1. Meaningful Personalization
* **Core Idea:** Personalization must be functional, not superficial.
* **Guideline:** Different inputs (skills, target deadlines, career goals, available study hours) must result in structurally distinct learning paths. Two users with different constraints should not receive identical roadmaps with minor text adjustments. Personalization should directly affect task order, phase duration, and resource types.

## 2. Graceful Adaptability
* **Core Idea:** Life changes, and the platform must adapt without causing disruption.
* **Guideline:** Roadmaps must dynamically adapt when constraints change (e.g., a user reduces their study hours or falls behind on a milestone). The recalibration engine must smoothly redistribute remaining tasks across the new timeline, avoiding sudden changes that could cause user confusion.

## 3. Sovereign User Control
* **Core Idea:** AI proposes, but the user disposes.
* **Guideline:** The system's recommendations are suggestions, not strict enforcements. Users must always retain the final authority to manually override any state, change deadlines, modify study schedules, mark tasks as complete/incomplete, or skip topics entirely. The AI should serve as an advisor, not a supervisor.

## 4. Preservation of Progress (Historical Integrity)
* **Core Idea:** A user's historical effort is sacrosanct.
* **Guideline:** Under no circumstances should a roadmap recalculation, timeline adjustment, or AI regeneration modify or delete a user's completed, in-progress, or skipped task history. Completed milestones and achievements must remain permanent records to maintain user trust and ensure accurate analytics.

## 5. Zero-Trust AI Reliability
* **Core Idea:** AI-generated payloads must be verified before they enter the application logic.
* **Guideline:** The application must never trust AI outputs implicitly. Every generative AI output must be treated as untrusted user input and validated against strict schemas (e.g., Zod schemas or JSON Schema validators) before database persistence. The system must support graceful fallback states (e.g., loading cached structures or friendly error interfaces) if an AI payload fails validation.

## 6. Structured Data Over Unstructured Text
* **Core Idea:** Roadmaps are relational database entities, not text files.
* **Guideline:** The roadmap must never be stored, rendered, or managed as a single large Markdown or text response. It must be composed of structured database entities (Phases, Weeks, Topics, Tasks, and Milestones). This allows the application to query, track, update, and slice roadmap data at a granular level.

## 7. Simplicity and Focus
* **Core Idea:** Prevent analysis paralysis by hiding unnecessary details.
* **Guideline:** A user should not be confronted with a massive, overwhelming chart of hundreds of topics every day. The UI must focus the user's attention on the current day's work. Information density must be managed carefully, showing high-level structures only when explicitly requested.

## 8. Action-Oriented UX ("What Next?")
* **Core Idea:** Every session must lead to immediate action.
* **Guideline:** The core value proposition of Nexora is to answer: *"What should I do next?"* The dashboard design must prioritize immediate, actionable tasks. Secondary actions, stats, and configurations should support, not distract from, the primary task completion flow.

## 9. Security & Privacy by Default
* **Core Idea:** User learning goals, personal details, and progress are private.
* **Guideline:** Implement modern security practices, including Row-Level Security (RLS) at the database layer, to ensure users can only access their own profiles and roadmap data. Personalization data must be handled transparently and securely, complying with modern privacy standards.

## 10. Universal Accessibility
* **Core Idea:** Education and learning tools must be accessible to everyone.
* **Guideline:** All user interfaces must be developed with responsiveness and accessibility in mind. HTML must be semantic, colors must meet WCAG AA contrast requirements, layouts must be optimized for assistive technologies (screen readers), and interactive elements must support keyboard navigation.

## 11. Strict Scope Discipline
* **Core Idea:** Build phase-by-phase without speculative engineering.
* **Guideline:** Do not write code, declare database tables, create folders, or install packages for features belonging to future development phases. Speculative engineering increases complexity and technical debt. Focus entirely on verifying and completing the active phase's goals.
