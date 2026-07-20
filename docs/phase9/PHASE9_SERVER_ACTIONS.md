# Phase 9 Server Actions Reference: adaptation.ts

This document outlines the API specifications, database interaction, security boundaries, and validation steps for each server action exposed in `src/app/actions/adaptation.ts`.

---

## 1. `analyzeProgressAction`

### Purpose
Calculates the user's progress metrics, Consistency score, Pace (Slow, Fast, Normal), Target Deadline Pressure, and recommendations.

### Inputs
None (resolves context from active session).

### Outputs
```typescript
interface ActionResponse {
  success: boolean
  error?: string
  analysis?: {
    completedCount: number
    skippedCount: number
    overdueCount: number
    totalCount: number
    pace: 'fast' | 'normal' | 'slow'
    consistency: number
    deadlinePressure: 'none' | 'low' | 'high'
    recommendations: string[]
    adaptationRecommended: boolean
    activeWeekPosition: number
    activePhasePosition: number
  }
}
```

### Authorization
- Resolves authenticated user via `supabase.auth.getUser()`. If missing or invalid, throws `UNAUTHORIZED` error.
- Goal and roadmap queries are protected by Row Level Security (RLS) policies checking `user_id = auth.uid()`.

### Database Operations
- **Read:** Queries `goals` table for active/draft target deadline.
- **Read:** Queries `roadmap_versions` for status = `current`.
- **Read:** Queries `phases`, `weeks`, and `tasks` in a nested select to compile the active roadmap.

### Error Handling
- Catch-all block handles database connection drops, returning `Failed to analyze progress`.
- If no active roadmap version is found, returns `No active roadmap version found to analyze`.

---

## 2. `adaptRoadmapAction`

### Purpose
Splits the roadmap into a preserved history and a future block, requests Gemini to adapt the future block, and saves the proposal.

### Inputs
- `triggerReason` (string): e.g. `falling_behind`, `ahead_of_schedule`, `schedule_constraint_update`.

### Outputs
```typescript
interface ActionResponse {
  success: boolean
  error?: string
  proposalId?: string
}
```

### Validation
- Validates that the AI's returned JSON matches the Zod `adaptedDraftSchema` structure.
- Checks if the user is on the final week of their roadmap. If so, aborts to prevent empty adaptations.

### Database Operations
- **Read:** Queries user profile status and goal relevancies.
- **Update:** Sets status = `expired` on any existing proposals with status `proposed` for the version.
- **Insert:** Creates a row in `adaptation_proposals` table containing trigger reason, source version ID, status = `proposed`, and the JSONB `proposed_changes` (preserving analysis metrics and AI changes).

### Error Handling
- Returns `The AI adapted roadmap didn't pass quality checks. Please retry.` on validation failure.
- Returns `Roadmap adaptation provider is currently unavailable.` if the Gemini API key is missing.

---

## 3. `previewAdaptationAction`

### Purpose
Loads a proposed adaptation proposal details to be presented side-by-side to the user.

### Inputs
- `proposalId` (string): The UUID of the proposal.

### Outputs
```typescript
interface ActionResponse {
  success: boolean
  error?: string
  preview?: {
    id: string
    triggerReason: string
    proposedChanges: {
      adaptedPhases: AIPhase[]
      personalizedRationale: string
      preservedWeeksCount: number
      analysis: ProgressAnalysis
    }
    proposedAt: string
  }
}
```

### Database Operations
- **Read:** Queries `adaptation_proposals` table by `id`. RLS rules restrict access to the goal owner.

### Error Handling
- Verifies that proposal status is `proposed`. If `accepted` or `rejected`, returns `This adaptation proposal is no longer valid`.

---

## 4. `acceptAdaptationAction`

### Purpose
Clones the preserved curriculum, appends the AI adapted phases, schedules calendar dates, deactivates the old version, and sets the new version active.

### Inputs
- `proposalId` (string): The UUID of the proposal to accept.

### Outputs
```typescript
interface ActionResponse {
  success: boolean
  error?: string
}
```

### Database Operations
- **Read:** Queries proposal, source version details, and availability parameters.
- **Insert:** Creates a new `roadmap_versions` record with `parent_version_id` and `adaptation_reason`.
- **Insert:** Inserts copy of preserved phases, weeks, and tasks under the new version.
- **Insert:** Inserts adapted phases, weeks, tasks, and milestones.
- **Update:** Saves calculated `planned_start_date` and `planned_date` parameters for adapted components.
- **Update:** Sets old version status to `superseded`.
- **Update:** Sets new version status to `current` and stores `activated_at`.
- **Update:** Sets proposal status to `accepted` and stores `resulting_version_id` and `decided_at`.

### Cache Revalidation
- Triggers `revalidatePath('/today')` to clear server caches.

---

## 5. `rejectAdaptationAction`

### Purpose
Declines the proposal, marking the proposal rejected to keep the current active version unchanged.

### Inputs
- `proposalId` (string).

### Outputs
```typescript
interface ActionResponse {
  success: boolean
  error?: string
}
```

### Database Operations
- **Update:** Sets `status = rejected` and `decided_at = now()` on the `adaptation_proposals` table.

### Cache Revalidation
- Triggers `revalidatePath('/today')` to refresh components.
