# UX Architecture — Nexora

This document defines the structured user experience (UX) and navigation architecture for Nexora. It sets out the interface structures, routing boundaries, screen inventories, and behavioral guardrails that govern the application, independent of final visual design styles.

---

## 1. UX Goals

The design of the Nexora interface is guided by four primary principles:

1. **Clarity of Action:** The platform must prevent cognitive overload. It must immediately answer the user's primary daily question: *"What should I learn next?"*
2. **Context-Aware Consistency:** The interface must keep the user grounded in their roadmap. Elements like the AI Mentor must be directly informed by the user's active node and progress.
3. **Graceful Responsiveness:** The platform must offer a native-feeling experience across both desktop and mobile form factors without losing structural data depth.
4. **Inclusive Accessibility:** The UX must design for all learners, implementing semantic structure, keyboard accessibility, and screen-reader friendliness from day one.

---

## 2. Information Architecture (IA)

The Nexora data model is exposed to the user through hierarchical relationships. The information structure is mapped below:

* **User Account Profile:** Holds core metadata (authentication status, onboarding state, active roadmap flag).
* **Onboarding Inputs:** Persists the user's constraint model (education level, goal track, existing skills, available hours, learning days, target deadlines).
* **Roadmap Node Hierarchy:**
  * **Roadmap Meta:** Target Career Track, Total Duration, Completion Progress (%).
  * **Phases:** Chronological segments with high-level phase objectives.
  * **Weeks:** Sub-divisions mapping tasks to calendars.
  * **Topics:** Core conceptual units (e.g., "Responsive CSS Layouts").
  * **Actionable Nodes:**
    * **Tasks:** Instructional articles, videos, or tutorials.
    * **Practice Activities:** Code-sandboxes, local setups, or interactive exercises.
    * **Milestones:** Review points or progress checks.
    * **Projects:** Portfolio objectives confirming phase mastery.
* **AI Mentor Dialogue:** Contextual messaging histories tied to active nodes and user goals.

---

## 3. Navigation Model

The application enforces a locked navigation layout with clear device boundaries:

```
+------------------------------------------------------------+
|                        DESKTOP VIEW                        |
| +-----------------+--------------------------------------+ |
| | PERSISTENT SIDE |          MAIN CONTENT PAGE           | |
| | (Today)         |                                      | |
| | (Roadmap)       |                                      | |
| | (Progress)      |                                      | |
| | (Mentor)        |                                      | |
| |                 |                                      | |
| | [Account Menu]  |                                      | |
| +-----------------+--------------------------------------+ |
+------------------------------------------------------------+

+------------------------------------------------------------+
|                        MOBILE VIEW                         |
| +--------------------------------------------------------+ |
| |                   MAIN CONTENT PAGE                    | |
| |                                                        | |
| +--------------------------------------------------------+ |
| |   [Today]     [Roadmap]     [Progress]     [Mentor]    | |
| +--------------------------------------------------------+ |
+------------------------------------------------------------+
```

### 3.1 Desktop Navigation
* **Structure:** Persistent Left Sidebar.
* **Primary Navigation Items:** Today, Roadmap, Progress, Mentor.
* **Secondary Navigation Items:** Profile, Settings, Log Out.
* **UX Rule:** The desktop sidebar remains anchored to the screen. It displays clear visual focus indicators on the active route.

### 3.2 Mobile Navigation
* **Structure:** Persistent Bottom Navigation Bar.
* **Primary Navigation Items:** Today, Roadmap, Progress, Mentor.
* **Secondary Navigation Items:** Accessible via a profile avatar header or dedicated drawer menu.
* **UX Rule:** The bottom nav bar remains fixed at the screen bottom, ignoring page scrolls. It prioritizes comfortable thumb tap targets.

### 3.3 Secondary Account Access
* **Structure:** User Profile Trigger.
* **Desktop:** Positioned at the bottom-left corner of the persistent sidebar, opening a popover menu.
* **Mobile:** Positioned at the top-right corner of the active page header, opening a bottom sheet drawer.
* **Items:** User Settings, Edit Profile, Support, Logout.

---

## 4. Route Classification

For organizational clarity, routes are logically classified as follows:

| Route Type | Access Permission | Conceptual Path Examples | Description |
| :--- | :--- | :--- | :--- |
| **Public** | Anyone (Unauthenticated) | `/`, `/about` | Landing page, product details, value propositions. |
| **Auth** | Unauthenticated | `/login`, `/signup` | Entry portals. Authenticated users are auto-redirected to the App. |
| **Onboarding** | Authenticated (Incomplete Profile) | `/onboarding` | Multi-step personalization wizard. Protected from un-onboarded bypass. |
| **Protected App** | Authenticated (Completed Onboarding) | `/today`, `/roadmap`, `/progress`, `/mentor` | The core four primary destinations of the Nexora learning engine. |
| **Secondary Account** | Authenticated | `/profile`, `/settings` | Profile adjustment, schedule recalculation triggers. |

---

## 5. Screen Inventory & Responsibilities

### 5.1 Landing Page (`/`)
* **Responsibility:** Introduce product vision, problem statement, V1 capabilities, and core promise ("Know what to learn next.").
* **Primary Actions:** "Get Started" (routes to `/signup`), "Sign In" (routes to `/login`).

### 5.2 Registration & Login (`/signup`, `/login`)
* **Responsibility:** Authenticate the user.
* **Primary Actions:** Submit credentials, redirect to `/onboarding` (new user) or `/today` (returning user).

### 5.3 Onboarding Wizard (`/onboarding`)
* **Responsibility:** Collect user constraints over 7 steps.
* **Primary Actions:** Step completion, back navigation, step review, and wizard submission.

### 5.4 Roadmap Generation Loading (`/generating`)
* **Responsibility:** Provide visual feedback during roadmap generation. Prevents interaction while processing.
* **Primary Actions:** Graceful display of loading states, and error retry if generation fails.

### 5.5 Roadmap Preview (`/roadmap/preview`)
* **Responsibility:** Orient the user on their newly generated roadmap (phases, weeks, milestones) before commit.
* **Primary Actions:** "Start My Journey" (writes activation flag to profile and routes to `/today`).

### 5.6 Today Dashboard (`/today`)
* **Responsibility:** Answer *"What should I do next?"* by presenting today's task priority.
* **Primary Actions:** Complete/skip today's tasks, launch AI Mentor contextually, view upcoming milestone.

### 5.7 Roadmap Exploration (`/roadmap`)
* **Responsibility:** Provide a structured chronological outline of the entire learning path.
* **Primary Actions:** Expand/collapse phases, preview upcoming weeks, inspect individual task details.

### 5.8 Progress Dashboard (`/progress`)
* **Responsibility:** Answer *"How far have I come?"* and reflect completion velocity.
* **Primary Actions:** View phase completions, check milestones reached, view task completion rates.

### 5.9 AI Mentor Chat (`/mentor`)
* **Responsibility:** Ground conversations in the user's roadmap. Answer learning-related questions.
* **Primary Actions:** Send message, select suggested contextual queries, review proposed schedule adaptations.

### 5.10 Account Settings (`/settings`)
* **Responsibility:** Allow editing profile information, modifying time constraints, or triggering schedule adjustments.
* **Primary Actions:** Update daily study time, change deadlines, trigger roadmap recalculation.

---

## 6. Navigation Rules & UX Guardrails

To maintain structural consistency, the application enforces the following navigation rules:

1. **Onboarding Route Guard:** If an authenticated user's profile indicates onboarding is incomplete, any attempt to access `/today`, `/roadmap`, `/progress`, `/mentor`, or `/settings` must redirect them back to the last incomplete step of `/onboarding`.
2. **Direct Entry Prevention:** Unauthenticated users attempting to access protected application paths must be redirected to `/login`, preserving the intended target URL for post-auth routing.
3. **Accidental Duplicate Generation Prevention:** During roadmap generation, the page must block back/forward actions, disable submit buttons, and display a processing overlay.
4. **No Destructive Silent Recalculation:** Changing user settings (e.g., daily study hours or deadlines) must never silently regenerate the active roadmap. It must trigger a confirmation step showing the user exactly what future topics will shift.
5. **Session Persistence:** Returning users with an active roadmap must default to `/today` immediately on launch.

---

## 7. Responsive UX Principles

### 7.1 Layout Adaptability
* **Content Width Restrictions:** To prevent reading exhaustion, core reading and documentation layouts must constrain maximum text content widths on desktop screens (e.g., max-width of 72ch).
* **Sidebar Transition:** The desktop left sidebar is hidden completely on viewports matching mobile and tablet sizes, replaced by the persistent bottom navigation bar.

### 7.2 Touch and Hover Interactions
* **Minimum Tap Target Size:** All buttons, interactive icons, and checklist checkboxes must maintain a minimum target area of 44x44 CSS pixels.
* **No Hover-Only Functions:** Important metadata, action buttons, or status controls must not rely on desktop mouse hover states. All hover-based details must be readable via explicit tap or toggled disclosure panels on touch screens.
* **Avoiding Layout Shifting:** Placeholders and skeleton states must match the height of target components to prevent jarring layout shifts during data transitions.

---

## 8. Accessibility UX Principles

Future implementations must adhere to the following accessibility (a11y) standards:

1. **Keyboard Operability:** All navigation elements, buttons, inputs, and checkboxes must be focusable using the standard `Tab` key and interactive using `Enter`/`Space`.
2. **Visible Focus States:** Focus rings must use a high-contrast style that is clearly distinguishable from background colors. Do not suppress default outline styles without replacing them with custom focus indicators.
3. **Semantic Hierarchy:** Pages must follow a logical heading outline (`<h1>` followed by `<h2>`, `<h3>` sequentially). Main content zones must be encapsulated in semantic tags (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`).
4. **Form Association:** All onboarding inputs, check boxes, and text fields must be accompanied by explicit `<label>` tags linked via matching `htmlFor` and `id` properties.
5. **No Color-Exclusive Communication:** Changes in task status, milestones, or errors must not be communicated solely through green/red indicators. Every color change must be paired with readable text, structural symbols, or ARIA status text.
6. **ARIA Landmarks and Labels:** Interactive UI widgets (e.g., accordion panels on the roadmap screen) must use correct ARIA roles (e.g., `aria-expanded="true/false"`, `aria-controls="panel-id"`).
