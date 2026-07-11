# Systematic Screen States Reference — Nexora

This document establishes the state-response guidelines across the Nexora application. For every major screen, it defines the UX requirements for loading transitions, empty conditions, error events, and edge-case behaviors, ensuring consistent system feedback.

---

## 1. Core State Matrix Guidelines

Every core interface screen must support a standard state framework. When building screens in subsequent phases, developers must account for the following definitions:

* **What the User Must Understand:** The core message or context the UI needs to convey.
* **Available Actions:** What the user can do to proceed, recover, or bypass the current state.
* **UX Behaviors to Avoid:** Unacceptable design practices, layout glitches, or dead-ends.

---

## 2. Loading States

Loading states represent temporary transitions where data is fetched or calculated.

### 2.1 Authentication Transition
* **Context:** Verifying user tokens or logging out sessions.
* **What the User Must Understand:** The system is validating credentials.
* **Available Actions:** None. The loading state blocks interaction.
* **UX to Avoid:** Displaying half-loaded dashboard skeletons, showing unauthenticated navigation sidebar items, or flashing layout containers.

### 2.2 Onboarding Restoration
* **Context:** Checking if an authenticated user has incomplete onboarding progress.
* **What the User Must Understand:** The system is retrieving progress.
* **Available Actions:** None.
* **UX to Avoid:** Flashing step 1 of onboarding when the user was actually on step 5, or loading a blank page.

### 2.3 Roadmap Generation Loading (`/generating`)
* **Context:** The system is generating a personalized roadmap.
* **What the User Must Understand:** AI analysis and task scheduling are active.
* **Available Actions:** None. Submit buttons are locked; back button actions prompt a warning.
* **UX to Avoid:** A static spinner with no text updates, fake timers promising completion at a exact millisecond, or letting the user submit the onboarding form a second time.

### 2.4 Application Data Loading (Today, Roadmap, Progress, Mentor)
* **Context:** Standard dashboard views fetching records.
* **What the User Must Understand:** The screen structure is loading content.
* **Available Actions:** None (or a cancel command for slow Mentor chat generation).
* **UX to Avoid:** Jarring layout shifts when data loads. Skeletons or placeholder states must match the height of loaded task cards.

---

## 3. Empty States

Empty states occur when a screen is functional but has no data to display.

### 3.1 Today Dashboard (No Scheduled Tasks)
* **Context:** The user has finished all scheduled tasks for today, or no tasks were scheduled on this calendar day.
* **What the User Must Understand:** All daily goals are complete.
* **Available Actions:** 
  * "Preview Tomorrow" (loads tomorrow's task items).
  * "Read Ahead" (routes to `/roadmap` to unlock future nodes).
  * "Ask Mentor" (triggers contextual review questions).
* **UX to Avoid:** Displaying a blank page or showing a confusing "No Data Found" system error.

### 3.2 Progress Destination (New User)
* **Context:** A user has just started their roadmap and completed zero tasks or milestones.
* **What the User Must Understand:** The tracking dashboard is ready and waiting for progress.
* **Available Actions:**
  * "Go to Today" (routes to the active task list).
  * "Explore Roadmap" (routes to `/roadmap`).
* **UX to Avoid:** Showing empty, broken charts with missing labels, or displaying a layout that looks like a technical failure.

### 3.3 AI Mentor (Clean Conversation)
* **Context:** Opening the Mentor page with no active chat history.
* **What the User Must Understand:** The Mentor is ready for queries.
* **Available Actions:** Click preloaded contextual prompts (e.g., *"Explain my current task,"* *"Why is this framework in my roadmap?"*).
* **UX to Avoid:** A completely blank chat feed with no instructions, suggestions, or conversational cues.

---

## 4. Error States

Error states handle network drops, failed validations, or server interruptions.

### 4.1 Global Network / Loading Failure
* **Context:** The client cannot communicate with the server database.
* **What the User Must Understand:** Connection has dropped, but their data is safe.
* **Available Actions:** Click "Retry Connection" or refresh the page.
* **UX to Avoid:** Silently failing, showing endless loading spinners without timing out, or displaying raw server stack traces.

### 4.2 Roadmap Generation Failure
* **Context:** The AI generator fails, or the payload fails validation checks.
* **What the User Must Understand:** The system failed to construct their roadmap, but their onboarding inputs are preserved.
* **Available Actions:** Click "Retry Generation" (re-submits the onboarding data payload).
* **UX to Avoid:** Redirecting users back to step 1 of onboarding to re-enter all their answers, or stranding them on a broken page.

### 4.3 Task Update Failure
* **Context:** Clicking a task checkbox fails to write to the database (e.g., client drops offline during session).
* **What the User Must Understand:** Progress could not be saved right now.
* **Available Actions:** Toast notification appears with a "Retry Saving" option. The task checkbox status rolls back visually to prevent false completion representation.
* **UX to Avoid:** Displaying a checkbox as checked in the UI when the update failed in the database, leading to inconsistent local-vs-remote state.

### 4.4 AI Mentor Response Failure
* **Context:** The AI Mentor API rate-limits or fails to return a response.
* **What the User Must Understand:** The assistant is temporarily unavailable.
* **Available Actions:** "Resend Message" button adjacent to the failed dialogue bubble.
* **UX to Avoid:** Breaking the active chat input field, blocking navigation, or deleting the user's input before they can copy or retry it.

---

## 5. Edge States

Edge states represent extreme, unusual, or boundary configurations.

### 5.1 Target Deadline Already Passed
* **Context:** During onboarding or settings modification, the user selects a target deadline date in the past.
* **What the User Must Understand:** The date must be in the future.
* **Available Actions:** The date selector restricts choice; inline validation states: *"Please select a future date."*
* **UX to Avoid:** Accepting the past date and generating a roadmap with immediate milestones that are already flagged as failed/overdue.

### 5.2 Unrealistically Short Deadline
* **Context:** User selects a goal (e.g., Full-Stack Development) and requests completion in an unrealistically short window (e.g., 2 weeks).
* **What the User Must Understand:** The selected track usually requires a longer duration given their daily time budget.
* **Available Actions:** 
  * "Proceed Anyway" (creates an accelerated, high-intensity roadmap).
  * "Extend Deadline" (adjusts target date to recommended threshold).
  * "Increase Daily Hours" (adjusts availability constraints).
* **UX to Avoid:** Hard-blocking the user or generating an impossible schedule of 18 study hours per day without warning.

### 5.3 Zero Selected Learning Days
* **Context:** User sets study availability but checks zero learning days.
* **What the User Must Understand:** At least one learning day must be selected.
* **Available Actions:** Submit button is disabled. A validation alert prompts: *"Select at least one day per week to schedule tasks."*
* **UX to Avoid:** Accepting the input and crashing the schedule calculator.

### 5.4 Extremely Limited Daily Study Time
* **Context:** User sets daily study time to a minimal duration (e.g., 10 minutes per day).
* **What the User Must Understand:** Roadmap completion will extend significantly.
* **Available Actions:** Warning displays: *"At this pace, your roadmap will take approximately X months. Consider increasing daily hours to accelerate your goal."*
* **UX to Avoid:** SILENTLY creating a 3-year long roadmap with tiny, fragmented 10-minute tasks.

### 5.5 User Reports Knowing Most Suggested Skills
* **Context:** During onboarding, a user checks off almost all core skills in a career track.
* **What the User Must Understand:** The system will focus exclusively on advanced topics, projects, or final milestones.
* **Available Actions:** Option to confirm career goal or switch to a different goal track.
* **UX to Avoid:** Generating an empty roadmap, or forcing them to go through foundational HTML/CSS tasks.

### 5.6 Roadmap Data Unavailable After Onboarding
* **Context:** The user completes onboarding, but the database fails to write the profile or roadmap record.
* **What the User Must Understand:** The account setup is incomplete.
* **Available Actions:** "Re-generate Roadmap" button pulling cached onboarding settings.
* **UX to Avoid:** Booting the user to `/today` and showing a blank dashboard or throwing a javascript runtime error due to null data objects.
