/**
 * Gemini AI provider implementation for roadmap generation.
 *
 * All Gemini-specific SDK details are isolated in this file.
 * The rest of the application interacts only through the RoadmapProvider interface.
 */

import { GoogleGenAI, type Schema, Type } from '@google/genai'
import type { GenerationInput, RoadmapProvider, AdaptationInput } from '../types'

// ---------------------------------------------------------------------------
// JSON Schema for structured output mode
// ---------------------------------------------------------------------------

const ROADMAP_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    estimatedTotalWeeks: { type: Type.INTEGER },
    personalizedRationale: { type: Type.STRING },
    phases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          position: { type: Type.INTEGER },
          title: { type: Type.STRING },
          phaseObjective: { type: Type.STRING },
          weeks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                position: { type: Type.INTEGER },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      position: { type: Type.INTEGER },
                      taskName: { type: Type.STRING },
                      taskType: {
                        type: Type.STRING,
                        enum: [
                          'conceptual_reading',
                          'video_tutorial',
                          'practice_activity',
                          'code_exercise',
                        ],
                      },
                      estimatedDurationMinutes: { type: Type.INTEGER },
                    },
                    required: [
                      'position',
                      'taskName',
                      'taskType',
                      'estimatedDurationMinutes',
                    ],
                  },
                },
              },
              required: ['position', 'tasks'],
            },
          },
          milestone: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              milestoneName: { type: Type.STRING },
              description: { type: Type.STRING, nullable: true },
              requiredTasksCount: { type: Type.INTEGER },
            },
            required: ['milestoneName', 'requiredTasksCount'],
          },
        },
        required: ['position', 'title', 'phaseObjective', 'weeks'],
      },
    },
  },
  required: ['estimatedTotalWeeks', 'personalizedRationale', 'phases'],
}

const ADAPTED_ROADMAP_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    personalizedRationale: { type: Type.STRING },
    phases: ROADMAP_RESPONSE_SCHEMA.properties!.phases,
  },
  required: ['personalizedRationale', 'phases'],
}

// ---------------------------------------------------------------------------
// Prompt Construction
// ---------------------------------------------------------------------------

function buildPrompt(input: GenerationInput): string {
  const skillsSummary =
    input.userSkills.length > 0
      ? input.userSkills
        .map((s) => `- ${s.skillName} (${s.proficiencyLevel})`)
        .join('\n')
      : 'No existing skills reported.'

  const availabilitySummary = input.availabilityDays
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((d) => {
      const dayNames = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ]
      return `- ${dayNames[d.dayOfWeek]}: ${d.hoursAvailable} hours`
    })
    .join('\n')

  const totalWeeklyHours = input.availabilityDays.reduce(
    (sum, d) => sum + d.hoursAvailable,
    0,
  )

  const deadlineContext = input.targetDeadline
    ? `The user has a target deadline of ${input.targetDeadline}. Structure the roadmap to fit within this timeline if reasonably possible given their availability. If the deadline is very tight, prioritize the most critical skills and compress less essential content.`
    : 'The user has no specific deadline. Structure the roadmap at a sustainable, thorough pace.'

  return `You are an expert educational curriculum designer specializing in technology career development. Generate a personalized, structured learning roadmap for the following user.

## User Profile
- **Current Status:** ${input.currentStatus.replace(/_/g, ' ')}
- **General Experience Level:** ${input.generalExperienceLevel.replace(/_/g, ' ')}
- **Career Goal:** ${input.careerTrack}

## Existing Skills
${skillsSummary}

## Learning Availability
${availabilitySummary}
- **Total weekly study time:** ${totalWeeklyHours} hours/week (~${input.allocatedWeeklyMinutes} minutes/week)

## Timeline
${deadlineContext}

## Critical Personalization Rules
1. If the user already has skills at "intermediate" or "advanced" level, DO NOT include introductory content for those skills. Skip or significantly compress foundational material they already know.
2. If the user is at "no_experience" level, start from absolute fundamentals appropriate to their career track.
3. Adjust the weekly task load to match the user's available hours. A user with 5 hours/week should have far fewer tasks per week than a user with 20 hours/week.
4. Each task's estimatedDurationMinutes should be realistic (typically 15-120 minutes per task).
5. Mix task types for variety: conceptual_reading for theory, video_tutorial for demonstrations, practice_activity for hands-on exercises, code_exercise for coding challenges.
6. Phase objectives should clearly communicate what the user will be able to do after completing that phase.
7. The personalizedRationale should explain WHY this specific structure was chosen for THIS user, referencing their specific profile, skills, and constraints.

## Output Structure Rules
1. Each phase must have a sequential position starting from 1.
2. Each week within a phase must have a sequential position starting from 1.
3. Each task within a week must have a sequential position starting from 1.
4. estimatedTotalWeeks must equal the total count of all weeks across all phases.
5. Task durations must be between 5 and 480 minutes.
6. Generate between 2 and 8 phases.
7. Each phase should optionally include a milestone marking a significant checkpoint.
8. All tasks should represent NEW learning — do not mark any tasks as already completed.

Generate the roadmap now.`
}

// ---------------------------------------------------------------------------
// Provider Implementation
// ---------------------------------------------------------------------------

const GEMINI_MODEL = 'gemini-3.5-flash'
const REQUEST_TIMEOUT_MS = 55_000 // 55 seconds, under typical serverless limits

export class GeminiProvider implements RoadmapProvider {
  private client: GoogleGenAI

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey })
  }

  async generateRoadmap(input: GenerationInput): Promise<unknown> {
    const prompt = buildPrompt(input)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await this.client.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: ROADMAP_RESPONSE_SCHEMA,
          temperature: 0.7,

        },
      })

      const text = response.text

      if (!text) {
        throw new Error('Gemini returned an empty response')
      }

      // Parse the JSON response
      return JSON.parse(text)
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('PROVIDER_TIMEOUT')
      }

      // Re-throw with normalized error types
      if (err instanceof Error) {
        const message = err.message || ''
        if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
          throw new Error('PROVIDER_RATE_LIMIT')
        }
        if (
          message.includes('500') ||
          message.includes('503') ||
          message.includes('UNAVAILABLE')
        ) {
          throw new Error('PROVIDER_UNAVAILABLE')
        }
      }

      throw err
    } finally {
      clearTimeout(timeoutId)
    }
  }

  async adaptRoadmap(input: AdaptationInput): Promise<unknown> {
    const prompt = buildAdaptationPrompt(input)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await this.client.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: ADAPTED_ROADMAP_RESPONSE_SCHEMA,
          temperature: 0.7,
        },
      })

      const text = response.text

      if (!text) {
        throw new Error('Gemini returned an empty response during adaptation')
      }

      return JSON.parse(text)
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('PROVIDER_TIMEOUT')
      }

      if (err instanceof Error) {
        const message = err.message || ''
        if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
          throw new Error('PROVIDER_RATE_LIMIT')
        }
        if (
          message.includes('500') ||
          message.includes('503') ||
          message.includes('UNAVAILABLE')
        ) {
          throw new Error('PROVIDER_UNAVAILABLE')
        }
      }

      throw err
    } finally {
      clearTimeout(timeoutId)
    }
  }
}

// ---------------------------------------------------------------------------
// Prompt Construction for Adaptation
// ---------------------------------------------------------------------------

function buildAdaptationPrompt(input: AdaptationInput): string {
  const completedTasksSummary = input.completedTasks
    .map((t) => `- ${t.taskName} (${t.taskType.replace(/_/g, ' ')})`)
    .join('\n') || 'None'

  const remainingTasksSummary = input.remainingTasksToAdapt
    .map((t) => `- ${t.taskName} (${t.taskType.replace(/_/g, ' ')}, original estimated time: ${t.originalEstimatedMinutes} mins)`)
    .join('\n') || 'None'

  const availabilitySummary = input.availabilityDays
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((d) => {
      const dayNames = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ]
      return `- ${dayNames[d.dayOfWeek]}: ${d.hoursAvailable} hours`
    })
    .join('\n')

  const totalWeeklyHours = input.availabilityDays.reduce(
    (sum, d) => sum + d.hoursAvailable,
    0,
  )

  const deadlineContext = input.targetDeadline
    ? `The user has a target deadline of ${input.targetDeadline}. Adapt the future schedule to complete the remaining tasks before this deadline if possible. If the deadline is tight and their learning pace is Slow, compress/prioritize topics or suggest essential tasks first.`
    : 'The user has no specific deadline.'

  const paceInstructions = {
    slow: `The user has a SLOW learning pace or is falling behind. Please:
- Reduce the weekly workload by spacing out tasks.
- Keep weekly task durations well within their availability of ${totalWeeklyHours} hours/week.
- Split complex remaining tasks into smaller, more manageable sub-tasks if needed.
- If there is a strict deadline, prioritize key topics and compress less critical ones.`,
    fast: `The user has a FAST learning pace or is ahead of schedule. Please:
- Increase weekly workload or make tasks slightly more challenging/thorough.
- Compress the schedule (fewer weeks) so they can finish earlier.
- Optionally add slightly more advanced topics related to the career track to enrich their learning.`,
    normal: `The user has a NORMAL learning pace. Please:
- Redistribute the remaining tasks evenly across future weeks.
- Ensure the workload strictly matches their weekly study availability of ${totalWeeklyHours} hours/week.`
  }[input.pace]

  return `You are an expert curriculum designer. You are adapting the future portion of an existing learning roadmap for a user.
You must preserve their completed history and only regenerate/adapt the remaining future tasks.

## User Profile
- **Career Track:** ${input.careerTrack}
- **Experience Level:** ${input.generalExperienceLevel.replace(/_/g, ' ')}
- **Study Availability:** ${totalWeeklyHours} hours/week (~${input.allocatedWeeklyMinutes} minutes/week)
${availabilitySummary}

## Current Status
- **Current Date:** ${new Date().toISOString().split('T')[0]}
- **Adaptation Reason:** ${input.triggerReason.replace(/_/g, ' ')}
- **Learner Pace:** ${input.pace.toUpperCase()}
${paceInstructions}
- **Deadline context:** ${deadlineContext}

## Completed History (IMMUTABLE - DO NOT RE-GENERATE THESE TOPICS)
The user has already successfully learned these topics. Do not include introductory tasks covering these same concepts:
${completedTasksSummary}

## Remaining Topics to Adapt/Cover
You must design future weeks and phases to cover these remaining concepts, adjusted for the learner's pace:
${remainingTasksSummary}

## Critical Output Rules
1. Generate the future phases and weeks starting from position 1. (These will be merged with the preserved history by the system).
2. Ensure the total workload in each week does not exceed ${totalWeeklyHours} hours (~${input.allocatedWeeklyMinutes} minutes).
3. Rationale must explain the workload adjustments, referencing the learner's pace (${input.pace}) and reasons.
4. Each task must have a type from: conceptual_reading, video_tutorial, practice_activity, code_exercise.
5. Provide a realistic estimated duration (15-120 minutes) for each task.

Generate the adapted future roadmap phases now.`
}
