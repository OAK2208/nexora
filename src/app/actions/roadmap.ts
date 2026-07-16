'use server'

import { createClient } from '@/lib/supabase/server'
import { generateRoadmapDraft } from '@/lib/ai/generator'
import { computeSchedule } from '@/lib/ai/scheduling'
import type { GenerationInput, AIRoadmapDraft } from '@/lib/ai/types'

interface ActionResponse {
  error?: string
  success?: boolean
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getAuthUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error('UNAUTHORIZED')
  }
  return { supabase, user }
}

function handleActionError(err: unknown, defaultMessage: string): { error: string } {
  console.error('Roadmap action error:', err)
  if (err instanceof Error && err.message === 'UNAUTHORIZED') {
    return { error: 'Your session has expired. Please sign in again.' }
  }
  return { error: defaultMessage }
}

/**
 * Deterministic authoritative goal selection — reuses Phase 6 pattern.
 * Queries draft OR active goals, preferring active over draft.
 */
async function resolveAuthoritativeGoal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
) {
  const { data: goals, error } = await supabase
    .from('goals')
    .select('id, career_track, target_deadline, status')
    .eq('user_id', userId)
    .in('status', ['active', 'draft'])
    .order('updated_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (error) {
    console.error('Failed to query goals:', error)
    return null
  }

  if (!goals || goals.length === 0) return null

  // Prefer active goals over draft
  const activeGoal = goals.find((g) => g.status === 'active')
  return activeGoal || goals[0]
}

// ---------------------------------------------------------------------------
// Generate Roadmap Action
// ---------------------------------------------------------------------------

export async function generateRoadmapAction(
  _prevState: ActionResponse | null,
): Promise<ActionResponse> {
  void _prevState
  try {
    const { supabase, user } = await getAuthUser()

    // 1. Verify onboarding is complete
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('current_status, general_experience_level, onboarding_status')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return { error: 'Failed to load your profile. Please try again.' }
    }

    if (profile.onboarding_status !== 'completed') {
      return { error: 'Please complete onboarding first.' }
    }

    if (!profile.current_status || !profile.general_experience_level) {
      return { error: 'Your profile is incomplete. Please complete onboarding.' }
    }

    // 2. Resolve authoritative goal
    const goal = await resolveAuthoritativeGoal(supabase, user.id)
    if (!goal) {
      return { error: 'No career goal found. Please complete onboarding.' }
    }

    // 3. Check for existing roadmap + non-terminal version (idempotency)
    const { data: existingRoadmap } = await supabase
      .from('roadmaps')
      .select('id')
      .eq('goal_id', goal.id)
      .single()

    if (existingRoadmap) {
      // Check for existing versions
      const { data: existingVersions } = await supabase
        .from('roadmap_versions')
        .select('id, status, created_at')
        .eq('roadmap_id', existingRoadmap.id)
        .in('status', ['generating', 'ready', 'current'])
        .order('version_number', { ascending: false })
        .limit(1)

      if (existingVersions && existingVersions.length > 0) {
        const v = existingVersions[0]

        if (v.status === 'current') {
          return { success: true } // Already activated
        }
        if (v.status === 'ready') {
          return { success: true } // Ready for preview
        }
        if (v.status === 'generating') {
          // Check if stale (> 2 minutes old)
          const createdAt = new Date(v.created_at).getTime()
          const twoMinutesAgo = Date.now() - 2 * 60 * 1000

          if (createdAt > twoMinutesAgo) {
            return { error: 'Your roadmap is being generated. Please wait.' }
          }

          // Stale generating version — mark as failed
          await supabase
            .from('roadmap_versions')
            .update({ status: 'failed' })
            .eq('id', v.id)
        }
      }
    }

    // 4. Load generation inputs
    const { data: allocation, error: allocError } = await supabase
      .from('goal_time_allocations')
      .select('allocated_weekly_minutes')
      .eq('goal_id', goal.id)
      .single()

    if (allocError || !allocation || allocation.allocated_weekly_minutes <= 0) {
      return { error: 'Your time allocation is missing. Please re-save your schedule in onboarding.' }
    }

    const { data: availabilityRows, error: availError } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, hours_available')
      .eq('user_id', user.id)

    if (availError || !availabilityRows || availabilityRows.length === 0) {
      return { error: 'Your learning schedule is missing. Please complete onboarding.' }
    }

    const { data: userSkillsRaw } = await supabase
      .from('user_skills')
      .select('proficiency_level, skills(skill_name)')
      .eq('user_id', user.id)

    const userSkills = ((userSkillsRaw || []) as unknown as {
      proficiency_level: string
      skills: { skill_name: string } | null
    }[])
      .filter((us) => us.skills?.skill_name)
      .map((us) => ({
        skillName: us.skills!.skill_name,
        proficiencyLevel: us.proficiency_level,
      }))

    // 5. Build generation input
    const generationInput: GenerationInput = {
      userId: user.id,
      currentStatus: profile.current_status,
      generalExperienceLevel: profile.general_experience_level,
      goalId: goal.id,
      careerTrack: goal.career_track,
      targetDeadline: goal.target_deadline,
      allocatedWeeklyMinutes: allocation.allocated_weekly_minutes,
      availabilityDays: availabilityRows.map((r) => ({
        dayOfWeek: Number(r.day_of_week),
        hoursAvailable: Number(r.hours_available),
      })),
      userSkills,
    }

    // 6. Create or reuse roadmap row
    let roadmapId: string

    if (existingRoadmap) {
      roadmapId = existingRoadmap.id
    } else {
      const { data: newRoadmap, error: roadmapInsertError } = await supabase
        .from('roadmaps')
        .insert({ goal_id: goal.id })
        .select('id')
        .single()

      if (roadmapInsertError || !newRoadmap) {
        console.error('Failed to create roadmap:', roadmapInsertError)
        return { error: 'An error occurred while setting up your roadmap. Please try again.' }
      }
      roadmapId = newRoadmap.id
    }

    // 7. Determine next version number
    const { data: maxVersionRow } = await supabase
      .from('roadmap_versions')
      .select('version_number')
      .eq('roadmap_id', roadmapId)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle()

    const nextVersionNumber = maxVersionRow ? maxVersionRow.version_number + 1 : 1


    // 8. Create version row with status = 'generating'
    const { data: newVersion, error: versionInsertError } = await supabase
      .from('roadmap_versions')
      .insert({
        roadmap_id: roadmapId,
        version_number: nextVersionNumber,
        status: 'generating',
      })
      .select('id')
      .single()

    if (versionInsertError || !newVersion) {
      console.error('Failed to create roadmap version:', versionInsertError)
      return { error: 'An error occurred while setting up your roadmap. Please try again.' }
    }

    const versionId = newVersion.id

    // 9. Call AI provider
    const result = await generateRoadmapDraft(generationInput)

    if (!result.ok) {
      if (result.shouldFailVersion) {
        await supabase
          .from('roadmap_versions')
          .update({ status: 'failed' })
          .eq('id', versionId)
      }
      return { error: result.error }
    }

    // 10. Persist validated hierarchy
    const persistError = await persistRoadmapHierarchy(
      supabase,
      versionId,
      result.draft,
    )

    if (persistError) {
      await supabase
        .from('roadmap_versions')
        .update({ status: 'failed' })
        .eq('id', versionId)
      return { error: persistError }
    }

    // 11. Update version to 'ready'
    const { error: readyError } = await supabase
      .from('roadmap_versions')
      .update({
        status: 'ready',
        estimated_total_weeks: result.draft.estimatedTotalWeeks,
        personalized_rationale: result.draft.personalizedRationale,
      })
      .eq('id', versionId)

    if (readyError) {
      console.error('Failed to mark version as ready:', readyError)
      await supabase
        .from('roadmap_versions')
        .update({ status: 'failed' })
        .eq('id', versionId)
      return { error: 'An error occurred while finalizing your roadmap. Please retry.' }
    }

    console.log(`[generation] Version ${versionId.substring(0, 8)}... is now ready`)
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred during roadmap generation. Please try again.')
  }
}

// ---------------------------------------------------------------------------
// Persist Roadmap Hierarchy
// ---------------------------------------------------------------------------

async function persistRoadmapHierarchy(
  supabase: Awaited<ReturnType<typeof createClient>>,
  versionId: string,
  draft: AIRoadmapDraft,
): Promise<string | null> {
  try {
    // Insert phases
    for (const phase of draft.phases) {
      const { data: insertedPhase, error: phaseError } = await supabase
        .from('phases')
        .insert({
          roadmap_version_id: versionId,
          position: phase.position,
          title: phase.title,
          phase_objective: phase.phaseObjective,
        })
        .select('id')
        .single()

      if (phaseError || !insertedPhase) {
        console.error('Failed to insert phase:', phaseError)
        return 'An error occurred while saving your roadmap. Please retry.'
      }

      const phaseId = insertedPhase.id

      // Insert weeks for this phase
      for (const week of phase.weeks) {
        const { data: insertedWeek, error: weekError } = await supabase
          .from('weeks')
          .insert({
            phase_id: phaseId,
            position: week.position,
            // planned_start_date is set at activation time, not generation time
          })
          .select('id')
          .single()

        if (weekError || !insertedWeek) {
          console.error('Failed to insert week:', weekError)
          return 'An error occurred while saving your roadmap. Please retry.'
        }

        const weekId = insertedWeek.id

        // Batch insert tasks for this week
        const taskRows = week.tasks.map((task) => ({
          week_id: weekId,
          position: task.position,
          task_name: task.taskName,
          task_type: task.taskType,
          status: 'not_started' as const,
          estimated_duration_minutes: task.estimatedDurationMinutes,
          // planned_date is set at activation time
        }))

        const { error: tasksError } = await supabase
          .from('tasks')
          .insert(taskRows)

        if (tasksError) {
          console.error('Failed to insert tasks:', tasksError)
          return 'An error occurred while saving your roadmap. Please retry.'
        }
      }

      // Insert milestone for this phase (if present)
      if (phase.milestone) {
        const { error: milestoneError } = await supabase
          .from('milestones')
          .insert({
            roadmap_version_id: versionId,
            phase_id: phaseId,
            milestone_name: phase.milestone.milestoneName,
            description: phase.milestone.description,
            required_tasks_count: phase.milestone.requiredTasksCount,
          })

        if (milestoneError) {
          console.error('Failed to insert milestone:', milestoneError)
          return 'An error occurred while saving your roadmap. Please retry.'
        }
      }
    }

    return null // Success
  } catch (err) {
    console.error('Unexpected error during hierarchy persistence:', err)
    return 'An error occurred while saving your roadmap. Please retry.'
  }
}

// ---------------------------------------------------------------------------
// Activate Roadmap Action
// ---------------------------------------------------------------------------

export async function activateRoadmapAction(
  _prevState: ActionResponse | null,
): Promise<ActionResponse> {
  void _prevState
  try {
    const { supabase, user } = await getAuthUser()

    // 1. Resolve authoritative goal
    const goal = await resolveAuthoritativeGoal(supabase, user.id)
    if (!goal) {
      return { error: 'No career goal found.' }
    }

    // 2. Find roadmap
    const { data: roadmap, error: roadmapError } = await supabase
      .from('roadmaps')
      .select('id')
      .eq('goal_id', goal.id)
      .single()

    if (roadmapError || !roadmap) {
      return { error: 'No roadmap found. Please generate your roadmap first.' }
    }

    // 3. Find ready version
    const { data: readyVersion, error: versionError } = await supabase
      .from('roadmap_versions')
      .select('id, status')
      .eq('roadmap_id', roadmap.id)
      .eq('status', 'ready')
      .order('version_number', { ascending: false })
      .limit(1)
      .single()

    if (versionError || !readyVersion) {
      // Check if already current (double-submit safety)
      const { data: currentVersion } = await supabase
        .from('roadmap_versions')
        .select('id')
        .eq('roadmap_id', roadmap.id)
        .eq('status', 'current')
        .limit(1)
        .single()

      if (currentVersion) {
        return { success: true } // Already activated — idempotent
      }

      return { error: 'No roadmap ready for activation. Please generate your roadmap first.' }
    }

    const versionId = readyVersion.id

    // 4. Load all weeks + tasks for scheduling
    const { data: phases } = await supabase
      .from('phases')
      .select('id, position')
      .eq('roadmap_version_id', versionId)
      .order('position', { ascending: true })

    if (!phases || phases.length === 0) {
      return { error: 'Roadmap structure is incomplete. Please regenerate.' }
    }

    // Build ordered week list with tasks
    const weeksForScheduling: { weekId: string; tasks: { taskId: string; estimatedDurationMinutes: number | null }[] }[] = []

    for (const phase of phases) {
      const { data: weeks } = await supabase
        .from('weeks')
        .select('id, position')
        .eq('phase_id', phase.id)
        .order('position', { ascending: true })

      if (!weeks) continue

      for (const week of weeks) {
        const { data: tasks } = await supabase
          .from('tasks')
          .select('id, position, estimated_duration_minutes')
          .eq('week_id', week.id)
          .order('position', { ascending: true })

        weeksForScheduling.push({
          weekId: week.id,
          tasks: (tasks || []).map((t) => ({
            taskId: t.id,
            estimatedDurationMinutes: t.estimated_duration_minutes,
          })),
        })
      }
    }

    // 5. Load availability for scheduling
    const { data: availabilityRows } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, hours_available')
      .eq('user_id', user.id)

    if (!availabilityRows || availabilityRows.length === 0) {
      return { error: 'Your learning schedule is missing. Please update your profile.' }
    }

    const availabilityDays = availabilityRows.map((r) => ({
      dayOfWeek: Number(r.day_of_week),
      hoursAvailable: Number(r.hours_available),
    }))

    // 6. Compute calendar dates (starting from tomorrow)
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(0, 0, 0, 0)

    const { weekSchedules, taskSchedules } = computeSchedule(
      weeksForScheduling,
      availabilityDays,
      tomorrow,
    )

    // 7. Apply week dates
    for (const ws of weekSchedules) {
      const { error: weekUpdateError } = await supabase
        .from('weeks')
        .update({ planned_start_date: ws.plannedStartDate })
        .eq('id', ws.weekId)

      if (weekUpdateError) {
        console.error('Failed to update week date:', weekUpdateError)
        return { error: 'An error occurred while scheduling your roadmap. Please retry.' }
      }
    }

    // 8. Apply task dates
    for (const ts of taskSchedules) {
      const { error: taskUpdateError } = await supabase
        .from('tasks')
        .update({ planned_date: ts.plannedDate })
        .eq('id', ts.taskId)

      if (taskUpdateError) {
        console.error('Failed to update task date:', taskUpdateError)
        return { error: 'An error occurred while scheduling your roadmap. Please retry.' }
      }
    }

    // 9. Supersede any existing active version for this roadmap first (to avoid UNIQUE constraint violation)
    const { error: supersedeError } = await supabase
      .from('roadmap_versions')
      .update({ status: 'superseded' })
      .eq('roadmap_id', roadmap.id)
      .eq('status', 'current')

    if (supersedeError) {
      console.error('Failed to supersede old versions:', supersedeError)
      return { error: 'An error occurred while preparing your roadmap activation. Please retry.' }
    }

    // 10. Activate the version
    const { error: activateError } = await supabase
      .from('roadmap_versions')
      .update({
        status: 'current',
        activated_at: new Date().toISOString(),
      })
      .eq('id', versionId)


    if (activateError) {
      console.error('Failed to activate version:', activateError)
      return { error: 'An error occurred while activating your roadmap. Please retry.' }
    }

    // 10. Transition goal from draft to active
    if (goal.status === 'draft') {
      const { error: goalUpdateError } = await supabase
        .from('goals')
        .update({
          status: 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', goal.id)

      if (goalUpdateError) {
        console.error('Failed to activate goal:', goalUpdateError)
        // Non-fatal: roadmap is already active. Goal status can be corrected later.
      }
    }

    console.log(`[activation] Version ${versionId.substring(0, 8)}... activated, goal ${goal.id.substring(0, 8)}... is now active`)
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while activating your roadmap. Please try again.')
  }
}
