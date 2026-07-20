# Phase 9 Code Review Checklist

This checklist is designed for senior engineers auditing the Phase 9 implementation of Nexora.

---

## 1. System Architecture
- [ ] Decoupling: Verify that the adaptation logic is isolated inside `adaptation.ts` and `gemini.ts`, keeping the core dashboard layout clean.
- [ ] Versioning Node Ancestry: Verify that every newly adapted roadmap version correctly maps `parent_version_id` to its ancestor version.
- [ ] Scheduling Boundary Separation: Ensure that `acceptAdaptationAction` splits the roadmap correctly, copying historical weeks while regenerating future ones.

---

## 2. Database Schema & Integrity
- [ ] Primary References: Validate constraints on `parent_version_id` referencing `roadmap_versions(id)` with `ON DELETE SET NULL`.
- [ ] Database Indexing: Confirm the presence of index `idx_roadmap_versions_parent_id`.
- [ ] Immutable Completed History: Verify that no SQL writes or updates are executed on completed task rows during version replication.

---

## 3. Security & Row Level Security
- [ ] User Identity Context: Ensure all query entry points in `adaptation.ts` verify user context via `auth.getUser()`.
- [ ] RLS Policy Compliance: Confirm that goals, roadmaps, and proposals are checked using Supabase's user mapping to prevent horizontal privilege escalation.

---

## 4. Performance & Caching
- [ ] Non-blocking Pull: Confirm that the progress analysis inside `TodayDashboard.tsx` is fetched asynchronously rather than blocking initial page rendering.
- [ ] Batch inserts: Verify that replicated boundary history rows are batch inserted to optimize connection pool performance.

---

## 5. Code Quality & Type Safety
- [ ] Explicit Any Rule: Verify that there are 0 warnings/errors for `no-explicit-any` across the modified files.
- [ ] Compiler Check: Confirm that `npx tsc --noEmit` returns no type errors.
- [ ] ESLint Compliance: Check that `npm run lint` completes successfully with no warnings.

---

## 6. AI & Prompts
- [ ] Grounding Exclusions: Ensure that completed task details are supplied to Gemini to prevent hallucinated repetitions.
- [ ] Response Structure: Verify that the GenAI SDK config defines a strict mime-type structure using `ADAPTED_ROADMAP_RESPONSE_SCHEMA`.
- [ ] Pacing Instructions: Confirm that slow, fast, and normal study instructions alter prompt details appropriately.

---

## 7. User Experience
- [ ] Side-by-side Preview: Confirm that the modal details comparisons (durations, week segments, rationale text) match the values in the proposal payload.
- [ ] Success Alerts and Transitions: Ensure accepting modifications refreshes the dashboard interface smoothly.
- [ ] Loading States: Verify that CTA buttons enter a disabled, spinning loading state during network transit.
