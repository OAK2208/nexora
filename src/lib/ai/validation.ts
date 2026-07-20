/**
 * Runtime validation for AI-generated roadmap output.
 *
 * Uses Zod to define strict schemas matching the actual database columns.
 * AI output is untrusted — this layer is the sole gatekeeper before persistence.
 */

import { z } from 'zod'
import type { AIRoadmapDraft, AIPhase } from './types'

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

const VALID_TASK_TYPES = [
  'conceptual_reading',
  'video_tutorial',
  'practice_activity',
  'code_exercise',
] as const

const milestoneSchema = z.object({
  milestoneName: z.string().min(1).max(200),
  description: z.string().max(500).nullable().default(null),
  requiredTasksCount: z.number().int().nonnegative(),
})

const taskSchema = z.object({
  position: z.number().int().positive(),
  taskName: z.string().min(1).max(300),
  taskType: z.enum(VALID_TASK_TYPES),
  estimatedDurationMinutes: z.number().int().min(5).max(480),
})

const weekSchema = z.object({
  position: z.number().int().positive(),
  tasks: z.array(taskSchema).min(1),
})

const phaseSchema = z.object({
  position: z.number().int().positive(),
  title: z.string().min(1).max(200),
  phaseObjective: z.string().min(1).max(1000),
  weeks: z.array(weekSchema).min(1),
  milestone: milestoneSchema.optional(),
})

const roadmapDraftSchema = z.object({
  estimatedTotalWeeks: z.number().int().positive(),
  personalizedRationale: z.string().min(1).max(2000),
  phases: z.array(phaseSchema).min(1).max(8),
})

// ---------------------------------------------------------------------------
// Structural Validators (cross-field checks Zod cannot express alone)
// ---------------------------------------------------------------------------

export interface ValidationError {
  field: string
  message: string
}

function validateSequentialPositions(
  items: { position: number }[],
  parentLabel: string,
): ValidationError[] {
  const errors: ValidationError[] = []
  const seen = new Set<number>()

  for (let i = 0; i < items.length; i++) {
    const pos = items[i].position
    if (seen.has(pos)) {
      errors.push({
        field: `${parentLabel}[${i}].position`,
        message: `Duplicate position ${pos} in ${parentLabel}`,
      })
    }
    seen.add(pos)
  }

  // Check sequential starting from 1
  const sorted = [...items].sort((a, b) => a.position - b.position)
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].position !== i + 1) {
      errors.push({
        field: `${parentLabel}[${i}].position`,
        message: `Expected position ${i + 1} but got ${sorted[i].position} in ${parentLabel}`,
      })
      break // One positional error is enough context
    }
  }

  return errors
}

function validateStructuralIntegrity(draft: AIRoadmapDraft): ValidationError[] {
  const errors: ValidationError[] = []

  // Phase positions
  errors.push(...validateSequentialPositions(draft.phases, 'phases'))

  let totalWeeks = 0
  let totalTasks = 0

  for (let pi = 0; pi < draft.phases.length; pi++) {
    const phase = draft.phases[pi]
    let phaseTasksCount = 0

    // Week positions within phase
    errors.push(
      ...validateSequentialPositions(phase.weeks, `phases[${pi}].weeks`),
    )
    totalWeeks += phase.weeks.length

    for (let wi = 0; wi < phase.weeks.length; wi++) {
      const week = phase.weeks[wi]

      // Task positions within week
      errors.push(
        ...validateSequentialPositions(
          week.tasks,
          `phases[${pi}].weeks[${wi}].tasks`,
        ),
      )
      totalTasks += week.tasks.length
      phaseTasksCount += week.tasks.length
    }

    // Check if phase milestone has valid requiredTasksCount
    if (phase.milestone && phase.milestone.requiredTasksCount > phaseTasksCount) {
      errors.push({
        field: `phases[${pi}].milestone.requiredTasksCount`,
        message: `Milestone required tasks (${phase.milestone.requiredTasksCount}) exceeds total tasks available in phase (${phaseTasksCount})`,
      })
    }
  }

  // Estimated total weeks consistency
  if (draft.estimatedTotalWeeks !== totalWeeks) {
    errors.push({
      field: 'estimatedTotalWeeks',
      message: `estimatedTotalWeeks is ${draft.estimatedTotalWeeks} but actual week count is ${totalWeeks}`,
    })
  }

  // Safety cap on total tasks
  if (totalTasks > 500) {
    errors.push({
      field: 'tasks',
      message: `Total task count (${totalTasks}) exceeds safety limit of 500`,
    })
  }

  return errors
}

// ---------------------------------------------------------------------------
// Public Validation API
// ---------------------------------------------------------------------------

export interface ValidationSuccess {
  ok: true
  draft: AIRoadmapDraft
}

export interface ValidationFailure {
  ok: false
  errors: string[]
}

export type ValidationResult = ValidationSuccess | ValidationFailure

/**
 * Validate raw parsed JSON against the roadmap draft schema.
 *
 * Performs both Zod schema validation and structural integrity checks
 * (sequential positions, total-weeks consistency, task count limits).
 */
export function validateRoadmapDraft(raw: unknown): ValidationResult {
  // Step 1: Zod schema validation
  const zodResult = roadmapDraftSchema.safeParse(raw)

  if (!zodResult.success) {
    const errors = zodResult.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    )
    return { ok: false, errors }
  }

  const draft = zodResult.data as AIRoadmapDraft

  // Step 2: Structural integrity checks
  const structuralErrors = validateStructuralIntegrity(draft)

  if (structuralErrors.length > 0) {
    return {
      ok: false,
      errors: structuralErrors.map((e) => `${e.field}: ${e.message}`),
    }
  }

  return { ok: true, draft }
}

/**
 * Safely parse a raw JSON string and validate it as a roadmap draft.
 * Catches JSON parse errors gracefully.
 */
export function parseAndValidateRoadmapDraft(
  jsonString: string,
): ValidationResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonString)
  } catch {
    return { ok: false, errors: ['Failed to parse AI response as JSON'] }
  }
  return validateRoadmapDraft(parsed)
}

// ---------------------------------------------------------------------------
// Adapted Draft Schema & Validation
// ---------------------------------------------------------------------------

const adaptedDraftSchema = z.object({
  personalizedRationale: z.string().min(1).max(2000),
  phases: z.array(phaseSchema).min(1).max(8),
})

export interface AdaptedValidationSuccess {
  ok: true
  adaptedDraft: {
    personalizedRationale: string
    phases: AIPhase[]
  }
}

export interface AdaptedValidationFailure {
  ok: false
  errors: string[]
}

export type AdaptedValidationResult = AdaptedValidationSuccess | AdaptedValidationFailure

/**
 * Validate raw parsed JSON against the adapted roadmap draft schema.
 */
export function validateAdaptedDraft(raw: unknown): AdaptedValidationResult {
  const zodResult = adaptedDraftSchema.safeParse(raw)

  if (!zodResult.success) {
    const errors = zodResult.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    )
    return { ok: false, errors }
  }

  const adaptedDraft = zodResult.data

  // Structural integrity checks
  const structuralErrors = validateStructuralIntegrity({
    estimatedTotalWeeks: adaptedDraft.phases.reduce((sum, p) => sum + p.weeks.length, 0),
    personalizedRationale: adaptedDraft.personalizedRationale,
    phases: adaptedDraft.phases,
  })

  if (structuralErrors.length > 0) {
    return {
      ok: false,
      errors: structuralErrors.map((e) => `${e.field}: ${e.message}`),
    }
  }

  return { ok: true, adaptedDraft }
}

