/**
 * Roadmap generation orchestrator.
 *
 * Provider-agnostic: loads generation input from DB, calls the provider,
 * validates the response, and returns a normalized draft. Persistence
 * is handled by the server action that calls this orchestrator.
 */

import type { GenerationInput, GenerationResult } from './types'
import { validateRoadmapDraft } from './validation'
import { GeminiProvider } from './providers/gemini'

// ---------------------------------------------------------------------------
// Provider instantiation
// ---------------------------------------------------------------------------

function getProvider() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return null
  }
  return new GeminiProvider(apiKey)
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate a validated roadmap draft from the given input.
 *
 * This function:
 * 1. Instantiates the AI provider
 * 2. Calls the provider with the generation input
 * 3. Validates the raw response against domain schemas
 * 4. Returns a normalized, validated draft or an error
 *
 * It does NOT handle database persistence — that is the server action's job.
 */
export async function generateRoadmapDraft(
  input: GenerationInput,
): Promise<GenerationResult> {
  // 1. Check provider availability
  const provider = getProvider()
  if (!provider) {
    console.error('GEMINI_API_KEY is not configured')
    return {
      ok: false,
      error: 'Roadmap generation is temporarily unavailable. Please try again later.',
      shouldFailVersion: false,
    }
  }

  // 2. Call the AI provider
  let rawResponse: unknown
  try {
    console.log(
      `[generation] Starting roadmap generation for goal=${input.goalId.substring(0, 8)}... career_track="${input.careerTrack}"`,
    )
    rawResponse = await provider.generateRoadmap(input)
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unknown provider error'

    if (message === 'PROVIDER_TIMEOUT') {
      console.error('[generation] Provider request timed out')
      return {
        ok: false,
        error: 'Generation took too long. Please try again.',
        shouldFailVersion: true,
      }
    }

    if (message === 'PROVIDER_RATE_LIMIT') {
      console.error('[generation] Provider rate limited')
      return {
        ok: false,
        error: 'Our AI service is temporarily busy. Please try again in a moment.',
        shouldFailVersion: true,
      }
    }

    if (message === 'PROVIDER_UNAVAILABLE') {
      console.error('[generation] Provider unavailable')
      return {
        ok: false,
        error: 'Roadmap generation service is temporarily unavailable.',
        shouldFailVersion: true,
      }
    }

    console.error('[generation] Provider request failed:', message)
    return {
      ok: false,
      error: 'We received an unexpected response. Retrying may help.',
      shouldFailVersion: true,
    }
  }

  // 3. Validate the response
  const validationResult = validateRoadmapDraft(rawResponse)

  if (!validationResult.ok) {
    console.warn(
      '[generation] Validation failed:',
      validationResult.errors.slice(0, 5).join('; '),
    )
    return {
      ok: false,
      error: "The generated roadmap didn't meet quality checks. Please retry.",
      shouldFailVersion: true,
    }
  }

  const { draft } = validationResult

  // 4. Log summary
  const totalTasks = draft.phases.reduce(
    (sum, p) => sum + p.weeks.reduce((ws, w) => ws + w.tasks.length, 0),
    0,
  )
  console.log(
    `[generation] Roadmap generated successfully: ${draft.phases.length} phases, ${draft.estimatedTotalWeeks} weeks, ${totalTasks} tasks`,
  )

  return { ok: true, draft }
}
