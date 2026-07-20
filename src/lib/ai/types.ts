/**
 * Provider-independent types for roadmap generation.
 *
 * These types define the contracts between the generation orchestrator,
 * AI providers, validation layer, and persistence layer. No provider-
 * specific imports should appear in this file.
 */

// ---------------------------------------------------------------------------
// Generation Input — loaded from authoritative DB state, never from client
// ---------------------------------------------------------------------------

export interface GenerationInput {
  /** Authenticated user ID (auth.uid()) */
  userId: string

  /** From user_profiles.current_status */
  currentStatus: string

  /** From user_profiles.general_experience_level */
  generalExperienceLevel: string

  /** From goals.id (authoritative draft goal) */
  goalId: string

  /** From goals.career_track */
  careerTrack: string

  /** From goals.target_deadline (ISO date string or null) */
  targetDeadline: string | null

  /** From goal_time_allocations.allocated_weekly_minutes */
  allocatedWeeklyMinutes: number

  /** From learning_availability_days */
  availabilityDays: AvailabilityDay[]

  /** From user_skills JOIN skills */
  userSkills: UserSkillInput[]
}

export interface AvailabilityDay {
  /** 0=Sunday … 6=Saturday */
  dayOfWeek: number
  /** Hours available on this day (> 0) */
  hoursAvailable: number
}

export interface UserSkillInput {
  skillName: string
  proficiencyLevel: string
}

// ---------------------------------------------------------------------------
// AI Output — the raw structure the AI provider must return
// ---------------------------------------------------------------------------

export interface AIRoadmapDraft {
  estimatedTotalWeeks: number
  personalizedRationale: string
  phases: AIPhase[]
}

export interface AIPhase {
  position: number
  title: string
  phaseObjective: string
  weeks: AIWeek[]
  milestone?: AIMilestone
}

export interface AIWeek {
  position: number
  tasks: AITask[]
}

export interface AITask {
  position: number
  taskName: string
  taskType: 'conceptual_reading' | 'video_tutorial' | 'practice_activity' | 'code_exercise'
  estimatedDurationMinutes: number
}

export interface AIMilestone {
  milestoneName: string
  description: string | null
  requiredTasksCount: number
}

// ---------------------------------------------------------------------------
// Provider interface — AI providers implement this
// ---------------------------------------------------------------------------

export interface RoadmapProvider {
  /**
   * Generate a raw roadmap structure from the given input.
   * Returns unparsed/unvalidated data — validation happens in the orchestrator.
   */
  generateRoadmap(input: GenerationInput): Promise<unknown>
}

// ---------------------------------------------------------------------------
// Generation result — returned by the orchestrator
// ---------------------------------------------------------------------------

export interface GenerationSuccess {
  ok: true
  draft: AIRoadmapDraft
}

export interface GenerationFailure {
  ok: false
  error: string
  /** Whether the caller should mark the version as failed */
  shouldFailVersion: boolean
}

export type GenerationResult = GenerationSuccess | GenerationFailure

// ---------------------------------------------------------------------------
// Adaptation Input & Output Types
// ---------------------------------------------------------------------------

export interface AdaptationInput {
  careerTrack: string
  currentStatus: string
  generalExperienceLevel: string
  allocatedWeeklyMinutes: number
  availabilityDays: AvailabilityDay[]
  targetDeadline: string | null
  pace: 'fast' | 'normal' | 'slow'
  triggerReason: string
  completedTasks: { taskName: string; taskType: string }[]
  remainingTasksToAdapt: { taskName: string; taskType: string; originalEstimatedMinutes: number }[]
}

export interface AIAdaptedDraft {
  personalizedRationale: string
  phases: AIPhase[]
}

