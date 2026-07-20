# Phase 9 UI/UX Guide: Interactive Pacing & Adaptation

This document details the interface components, visual aesthetics, states, responsive behaviors, and interactive flows introduced in Phase 9.

---

## Today Dashboard Overview

We have integrated a responsive, glassmorphic **AI Co-Pilot Insights** card and an **Adaptation Preview Modal** directly into the primary dashboard layout of Nexora.

```
+-------------------------------------------------------------+
| Nexora Header  [Beta]                           [Log Out]   |
+-------------------------------------------------------------+
|                                                             |
|  💡 AI Co-Pilot Insights     Pace: SLOW     Consistency: 70% |
|  - You are behind schedule.                                 |
|  - AI recommends adapting workload to match availability.   |
|                                     [ Optimize Study Plan ] |
+-------------------------------------------------------------+
|  Progress Grid [Today: 0/4] [Roadmap: 12%] [Week 1: 50%]    |
+-------------------------------------------------------------+
|  Calendar Strip [ M ] [ T ] [ W ] [ T ] [ F ] [ S ] [ S ]   |
+-------------------------------------------------------------+
|  Tabs [ Today (2) ] [ Upcoming ] [ Overdue (4) ]            |
+-------------------------------------------------------------+
```

---

## Component Specifications

### 1. AI Co-Pilot Insights Card
- **Pulsing Badge Status:**
  - **Emerald Badge (Fast):** Users who are ahead of their planned schedule.
  - **Amber Badge (Slow):** Users who have overdue tasks or are behind.
  - **Zinc Badge (Normal):** Users who are on track.
- **Glassmorphic Styling:** Uses gradient border tints (`from-indigo-50/40 via-white to-violet-50/20` and dark mode equivalents) combined with smooth drop shadows.
- **Pulsing Indicator:** A decorative background radial glow overlays the panel to emphasize the AI agent's presence.

### 2. Adaptation Preview Modal
- **Progress Reassurance Banner:** A solid green notification box: `✓ Perfect Progress Integrity: Your X completed tasks remain 100% untouched.` This mitigates user anxiety about losing historical data.
- **Side-by-Side Durations:** Renders a clean visual block comparing original week length vs the newly adapted week length side-by-side.
- **Collapsible Syllabus Preview:** Allows the user to inspect every adapted week, topic count, and estimated study duration before deciding to apply it.

---

## Interactive User Flows

### 1. Generating Adaptation Proposal
1. The user lands on the Today Dashboard.
2. The client pulls the progress analysis asynchronously.
3. If pacing issues are detected, the Insights card displays the "Optimize Study Plan" button.
4. Clicking the button initiates an active loading skeleton.
5. Once the server returns a proposal, the preview overlay is rendered automatically.

### 2. Reviewing & Confirming Preview
1. The modal displays the AI rationale explaining why changes are recommended.
2. The user reviews the side-by-side metrics.
3. If the user clicks **Accept & Apply Adaptation**:
   - The button enters a spinning loading state.
   - The system inserts the changes in the database and updates status keys.
   - The page forces a hard reload, refreshing the dashboard layout with the optimized tasks and calendar start dates.
4. If the user clicks **Discard Adaptation**:
   - The proposal is rejected in the database.
   - The preview modal closes instantly, returning the user to their active dashboard.

---

## Screen States

### 1. Loading Skeleton
- Displays pulsing loading boxes for the insights bar and dashboard cards during state transitions.
- Disables CTA buttons to prevent duplicate network calls.

### 2. Empty States
- When there are no tasks scheduled for a day, renders an alert card: `"All caught up! 🎉 No tasks scheduled for today."`

---

## Responsive Layout Rules
- **Insights Card:** Wraps from side-by-side columns to vertical stacked blocks on screen sizes smaller than `md` (768px).
- **Preview Modal:** Occupies full-screen mobile dimensions with standard vertical padding, scaling to a maximum width of `2xl` (42rem) on desktop monitors. It includes a scrollable container for syllabus details to prevent screen clipping on small displays.
- **Typography sizes:** Adapts text sizes using fluid Tailwind classes (e.g., `text-xs` on mobile, scaling to `text-sm` on desktop) to optimize readability.
