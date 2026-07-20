'use server'

import { createClient } from '@/lib/supabase/server'
import { computeSchedule } from '@/lib/ai/scheduling'
import { GeminiProvider } from '@/lib/ai/providers/gemini'
import { validateAdaptedDraft } from '@/lib/ai/validation'
import type { AdaptationInput, AvailabilityDay, AIPhase, AITask } from '@/lib/ai/types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'

export interface ProgressAnalysis {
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

interface ActionResponse {
  error?: string
  success?: boolean
  analysis?: ProgressAnalysis
  proposalId?: string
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

interface Goal {
  id: string
  career_track: string
  target_deadline: string | null
  status: string
}

interface Roadmap {
  id: string
}

interface DbTask {
  id: string
  position: number
  task_name: string
  task_type: 'conceptual_reading' | 'video_tutorial' | 'practice_activity' | 'code_exercise'
  status: 'not_started' | 'in_progress' | 'completed' | 'skipped'
  estimated_duration_minutes: number | null
  planned_date: string | null
  completed_at: string | null
  skipped_at: string | null
  started_at: string | null
}

interface DbWeek {
  id: string
  position: number
  planned_start_date: string | null
  tasks: DbTask[]
}

interface DbPhase {
  id: string
  position: number
  title: string
  phase_objective: string | null
  weeks: DbWeek[]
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

function handleActionError(err: unknown, defaultMessage: string): ActionResponse {
  console.error('Adaptation action error:', err)
  if (err instanceof Error && err.message === 'UNAUTHORIZED') {
    return { error: 'Your session has expired. Please sign in again.' }
  }
  return { error: err instanceof Error ? err.message : defaultMessage }
}

async function resolveActiveGoalAndRoadmap(supabase: SupabaseClient, userId: string) {
  const { data: goals, error: goalError } = await supabase
    .from('goals')
    .select('id, career_track, target_deadline, status')
    .eq('user_id', userId)
    .in('status', ['active', 'draft'])
    .order('updated_at', { ascending: false })

  if (goalError || !goals || goals.length === 0) {
    throw new Error('No active goals found. Please complete onboarding.')
  }

  const activeGoal = (goals as Goal[]).find((g) => g.status === 'active') || goals[0]

  const { data: roadmap, error: roadmapError } = await supabase
    .from('roadmaps')
    .select('id')
    .eq('goal_id', activeGoal.id)
    .single()

  if (roadmapError || !roadmap) {
    throw new Error('No roadmap found for the active goal.')
  }

  return { goal: activeGoal as Goal, roadmap: roadmap as Roadmap }
}

// ---------------------------------------------------------------------------
// Action: Analyze Progress
// ---------------------------------------------------------------------------

export async function analyzeProgressAction(): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { goal, roadmap } = await resolveActiveGoalAndRoadmap(supabase, user.id)

    // Fetch current roadmap version
    const { data: currentVersion, error: versionError } = await supabase
      .from('roadmap_versions')
      .select('id, version_number')
      .eq('roadmap_id', roadmap.id)
      .eq('status', 'current')
      .maybeSingle()

    if (versionError || !currentVersion) {
      return { error: 'No active roadmap version found to analyze.' }
    }

    // Fetch phases
    const { data: phasesRaw, error: phasesError } = await supabase
      .from('phases')
      .select(`
        id,
        position,
        weeks (
          id,
          position,
          planned_start_date,
          tasks (
            id,
            task_name,
            task_type,
            status,
            estimated_duration_minutes,
            planned_date,
            completed_at,
            skipped_at
          )
        )
      `)
      .eq('roadmap_version_id', currentVersion.id)

    if (phasesError || !phasesRaw) {
      return { error: 'Failed to fetch roadmap tasks for analysis.' }
    }

    const phases = phasesRaw as unknown as DbPhase[]

    // Flatten tasks
    const allTasks: (DbTask & { weekPosition: number; phasePosition: number; plannedStartDate: string | null })[] = []
    phases.forEach((p) => {
      p.weeks.forEach((w) => {
        w.tasks.forEach((t) => {
          allTasks.push({
            ...t,
            weekPosition: w.position,
            phasePosition: p.position,
            plannedStartDate: w.planned_start_date,
          })
        })
      })
    })

    const todayStr = new Date().toISOString().split('T')[0]

    // Calculate metrics
    const totalCount = allTasks.length
    const completedTasks = allTasks.filter(t => t.status === 'completed')
    const skippedTasks = allTasks.filter(t => t.status === 'skipped')
    const completedCount = completedTasks.length
    const skippedCount = skippedTasks.length
    const completedOrSkippedCount = completedCount + skippedCount

    const overdueTasks = allTasks.filter(t => 
      t.planned_date && 
      t.planned_date < todayStr && 
      t.status !== 'completed' && 
      t.status !== 'skipped'
    )
    const overdueCount = overdueTasks.length

    const scheduledTasks = allTasks.filter(t => t.planned_date && t.planned_date <= todayStr)

    // Pace calculation
    let pace: 'slow' | 'normal' | 'fast' = 'normal'
    if (scheduledTasks.length > 0) {
      const ratio = completedOrSkippedCount / scheduledTasks.length
      if (ratio >= 1.15 && overdueCount === 0) {
        pace = 'fast'
      } else if (overdueCount > 2 || ratio < 0.8) {
        pace = 'slow'
      }
    }

    // Consistency calculation
    const consistency = scheduledTasks.length > 0
      ? Math.min(100, Math.round((completedOrSkippedCount / scheduledTasks.length) * 100))
      : 100

    // Deadline pressure
    let deadlinePressure: 'none' | 'low' | 'high' = 'none'
    if (goal.target_deadline) {
      const today = new Date()
      const deadline = new Date(goal.target_deadline)
      const diffTime = deadline.getTime() - today.getTime()
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

      // Estimate remaining weeks
      const maxWeekPosition = allTasks.reduce((max, t) => Math.max(max, t.weekPosition), 0)
      const activeWeek = allTasks.find(t => t.plannedStartDate && t.plannedStartDate <= todayStr)
      const currentWeekPos = activeWeek ? activeWeek.weekPosition : 1
      const remainingWeeks = Math.max(0, maxWeekPosition - currentWeekPos + 1)

      if (diffDays / 7 < remainingWeeks) {
        deadlinePressure = 'high'
      } else if (diffDays / 7 < remainingWeeks + 2) {
        deadlinePressure = 'low'
      }
    }

    // AI recommendations
    const recommendations: string[] = []
    if (pace === 'fast') {
      recommendations.push('You are ahead of schedule. Excellent work!')
      recommendations.push('AI recommends adapting your roadmap to add advanced topics or compress the timeline.')
    } else if (pace === 'slow') {
      recommendations.push('You are behind schedule. Don\'t worry, learning takes time.')
      recommendations.push('AI recommends adapting your roadmap workload to make it more sustainable.')
    } else {
      recommendations.push('You are on track and making steady progress. Keep it up!')
    }

    if (overdueCount > 0) {
      const topics = Array.from(new Set(overdueTasks.slice(0, 2).map(t => t.task_name)))
      recommendations.push(`Focus on completing overdue concepts: ${topics.join(', ')}.`);
    }

    // Adaptation recommended if overdue tasks are high, or user is significantly ahead
    const adaptationRecommended = overdueCount > 3 || pace === 'fast'

    // Find active week and phase positions for baseline comparison
    let activeWeekPosition = 1
    let activePhasePosition = 1
    const sortedWeeks = allTasks
      .map(t => ({ weekPosition: t.weekPosition, phasePosition: t.phasePosition, plannedStartDate: t.plannedStartDate }))
      .filter((v, i, self) => self.findIndex(t => t.plannedStartDate === v.plannedStartDate) === i)
      .sort((a, b) => (a.plannedStartDate || '').localeCompare(b.plannedStartDate || ''))

    const matchedWeek = sortedWeeks.reverse().find(w => w.plannedStartDate && w.plannedStartDate <= todayStr)
    if (matchedWeek) {
      activeWeekPosition = matchedWeek.weekPosition
      activePhasePosition = matchedWeek.phasePosition
    }

    return {
      success: true,
      analysis: {
        completedCount,
        skippedCount,
        overdueCount,
        totalCount,
        pace,
        consistency,
        deadlinePressure,
        recommendations,
        adaptationRecommended,
        activeWeekPosition,
        activePhasePosition,
      }
    }
  } catch (err) {
    return handleActionError(err, 'Failed to analyze progress.')
  }
}

// ---------------------------------------------------------------------------
// Action: Adapt Roadmap
// ---------------------------------------------------------------------------

export async function adaptRoadmapAction(triggerReason: string): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { goal, roadmap } = await resolveActiveGoalAndRoadmap(supabase, user.id)

    // Run analysis
    const analysisRes = await analyzeProgressAction()
    if (analysisRes.error || !analysisRes.analysis) {
      return { error: analysisRes.error || 'Failed to complete progress analysis.' }
    }
    const analysis = analysisRes.analysis

    // Fetch current roadmap version
    const { data: currentVersion, error: versionError } = await supabase
      .from('roadmap_versions')
      .select('id, version_number')
      .eq('roadmap_id', roadmap.id)
      .eq('status', 'current')
      .single()

    if (versionError || !currentVersion) {
      return { error: 'No active roadmap version found to adapt.' }
    }

    // Fetch phases, weeks, and tasks
    const { data: phasesRaw, error: phasesError } = await supabase
      .from('phases')
      .select(`
        id,
        position,
        title,
        phase_objective,
        weeks (
          id,
          position,
          planned_start_date,
          tasks (
            id,
            position,
            task_name,
            task_type,
            status,
            estimated_duration_minutes,
            planned_date
          )
        )
      `)
      .eq('roadmap_version_id', currentVersion.id)
      .order('position', { ascending: true })

    if (phasesError || !phasesRaw) {
      return { error: 'Failed to fetch roadmap data.' }
    }

    const phases = phasesRaw as unknown as DbPhase[]

    // Separate preserved vs future weeks
    const todayStr = new Date().toISOString().split('T')[0]

    // Find boundary active week planned start date
    let activeWeekStartDate = ''
    const flatWeeks = phases.flatMap((p) => p.weeks.map((w) => ({ ...w, phasePosition: p.position })))
      .sort((a, b) => (a.planned_start_date || '').localeCompare(b.planned_start_date || ''))

    const currentWeekMatch = flatWeeks.reverse().find((w) => w.planned_start_date && w.planned_start_date <= todayStr)
    if (currentWeekMatch) {
      activeWeekStartDate = currentWeekMatch.planned_start_date || ''
    }

    const preservedWeeks: (DbWeek & { phaseId: string; phasePosition: number })[] = []
    const futureWeeks: (DbWeek & { phaseId: string; phasePosition: number })[] = []

    phases.forEach((phase) => {
      phase.weeks.forEach((week) => {
        const hasCompletedTasks = week.tasks.some((t) => t.status === 'completed' || t.status === 'skipped')
        const isPastOrCurrent = !!(week.planned_start_date && activeWeekStartDate && week.planned_start_date <= activeWeekStartDate)

        if (hasCompletedTasks || isPastOrCurrent) {
          preservedWeeks.push({ ...week, phaseId: phase.id, phasePosition: phase.position })
        } else {
          futureWeeks.push({ ...week, phaseId: phase.id, phasePosition: phase.position })
        }
      })
    })

    if (futureWeeks.length === 0) {
      return { error: 'You are on the final week of your roadmap! No adaptation needed.' }
    }

    // Completed topics
    const completedTasks: { taskName: string; taskType: string }[] = []
    preservedWeeks.forEach((w) => {
      w.tasks.forEach((t) => {
        if (t.status === 'completed' || t.status === 'skipped') {
          completedTasks.push({ taskName: t.task_name, taskType: t.task_type })
        }
      })
    })

    // Remaining topics to adapt
    const remainingTasksToAdapt: { taskName: string; taskType: string; originalEstimatedMinutes: number }[] = []
    futureWeeks.forEach((w) => {
      w.tasks.forEach((t) => {
        remainingTasksToAdapt.push({
          taskName: t.task_name,
          taskType: t.task_type,
          originalEstimatedMinutes: t.estimated_duration_minutes ?? 30,
        })
      })
    })

    // Availability days
    const { data: availabilityRows } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, hours_available')
      .eq('user_id', user.id)

    if (!availabilityRows || availabilityRows.length === 0) {
      return { error: 'Your study availability is missing.' }
    }

    const availabilityDays = (availabilityRows as { day_of_week: number; hours_available: number }[]).map((r) => ({
      dayOfWeek: Number(r.day_of_week),
      hoursAvailable: Number(r.hours_available),
    }))

    // Time allocation
    const { data: allocation } = await supabase
      .from('goal_time_allocations')
      .select('allocated_weekly_minutes')
      .eq('goal_id', goal.id)
      .single()

    const allocatedWeeklyMinutes = allocation?.allocated_weekly_minutes || 600

    // Load user profile properties
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('current_status, general_experience_level')
      .eq('id', user.id)
      .single()

    const adaptationInput: AdaptationInput = {
      careerTrack: goal.career_track,
      currentStatus: profile?.current_status || 'student',
      generalExperienceLevel: profile?.general_experience_level || 'beginner',
      allocatedWeeklyMinutes,
      availabilityDays,
      targetDeadline: goal.target_deadline,
      pace: analysis.pace,
      triggerReason,
      completedTasks,
      remainingTasksToAdapt,
    }

    // Call Gemini
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return { error: 'Roadmap adaptation provider is currently unavailable.' }
    }

    const provider = new GeminiProvider(apiKey)
    const rawResult = await provider.adaptRoadmap(adaptationInput)

    // Validate
    const validation = validateAdaptedDraft(rawResult)
    if (!validation.ok) {
      console.error('Adaptation validation errors:', validation.errors)
      return { error: 'The AI adapted roadmap didn\'t pass quality checks. Please retry.' }
    }

    const adaptedDraft = validation.adaptedDraft

    // Expire old proposals
    await supabase
      .from('adaptation_proposals')
      .update({ status: 'expired' })
      .eq('source_version_id', currentVersion.id)
      .eq('status', 'proposed')

    // Create proposal
    const { data: proposal, error: proposalError } = await supabase
      .from('adaptation_proposals')
      .insert({
        source_version_id: currentVersion.id,
        trigger_reason: triggerReason,
        status: 'proposed',
        proposed_changes: {
          adaptedPhases: adaptedDraft.phases,
          personalizedRationale: adaptedDraft.personalizedRationale,
          preservedWeeksCount: preservedWeeks.length,
          analysis,
        },
      })
      .select('id')
      .single()

    if (proposalError || !proposal) {
      console.error('Failed to create adaptation proposal:', proposalError)
      return { error: 'Failed to save roadmap adaptation proposal. Please try again.' }
    }

    return { success: true, proposalId: proposal.id }
  } catch (err) {
    return handleActionError(err, 'Failed to adapt roadmap.')
  }
}

// ---------------------------------------------------------------------------
// Action: Preview Adaptation
// ---------------------------------------------------------------------------

export async function previewAdaptationAction(proposalId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthUser()

    const { data: proposal, error: proposalError } = await supabase
      .from('adaptation_proposals')
      .select('*')
      .eq('id', proposalId)
      .single()

    if (proposalError || !proposal) {
      return { error: 'Adaptation proposal not found.' }
    }

    if (proposal.status !== 'proposed') {
      return { error: `This adaptation proposal is no longer valid (status: ${proposal.status}).` }
    }

    const typedChanges = proposal.proposed_changes as {
      adaptedPhases: AIPhase[]
      personalizedRationale: string
      preservedWeeksCount: number
      analysis: ProgressAnalysis
    }

    return {
      success: true,
      preview: {
        id: proposal.id,
        triggerReason: proposal.trigger_reason,
        proposedChanges: typedChanges,
        proposedAt: proposal.proposed_at,
      }
    }
  } catch (err) {
    return handleActionError(err, 'Failed to load adaptation preview.')
  }
}

// ---------------------------------------------------------------------------
// Action: Accept / Apply Adaptation
// ---------------------------------------------------------------------------

export async function acceptAdaptationAction(proposalId: string): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()

    // 1. Fetch proposal
    const { data: proposal, error: proposalError } = await supabase
      .from('adaptation_proposals')
      .select('*')
      .eq('id', proposalId)
      .single()

    if (proposalError || !proposal) {
      return { error: 'Adaptation proposal not found.' }
    }

    if (proposal.status !== 'proposed') {
      return { error: `This adaptation proposal has already been decided (status: ${proposal.status}).` }
    }

    const proposedChanges = proposal.proposed_changes as {
      adaptedPhases: AIPhase[]
      personalizedRationale: string
      preservedWeeksCount: number
      analysis: ProgressAnalysis
    }

    // 2. Fetch source version and roadmap
    const { data: sourceVersion, error: sourceError } = await supabase
      .from('roadmap_versions')
      .select('id, roadmap_id, version_number')
      .eq('id', proposal.source_version_id)
      .single()

    if (sourceError || !sourceVersion) {
      return { error: 'Source roadmap version not found.' }
    }

    const roadmapId = sourceVersion.roadmap_id

    // 3. Fetch all original phases, weeks, and tasks
    const { data: originalPhasesRaw, error: origError } = await supabase
      .from('phases')
      .select(`
        id,
        position,
        title,
        phase_objective,
        weeks (
          id,
          position,
          planned_start_date,
          tasks (
            id,
            position,
            task_name,
            task_type,
            status,
            estimated_duration_minutes,
            planned_date,
            completed_at,
            skipped_at,
            started_at
          )
        )
      `)
      .eq('roadmap_version_id', sourceVersion.id)
      .order('position', { ascending: true })

    if (origError || !originalPhasesRaw) {
      return { error: 'Failed to fetch source roadmap structure.' }
    }

    const originalPhases = originalPhasesRaw as unknown as DbPhase[]

    // Determine boundary week & separate preserved elements
    const todayStr = new Date().toISOString().split('T')[0]

    let activeWeekStartDate = ''
    const flatWeeks = originalPhases.flatMap((p) => p.weeks.map((w) => ({ ...w, phasePosition: p.position })))
      .sort((a, b) => (a.planned_start_date || '').localeCompare(b.planned_start_date || ''))

    const currentWeekMatch = flatWeeks.reverse().find((w) => w.planned_start_date && w.planned_start_date <= todayStr)
    if (currentWeekMatch) {
      activeWeekStartDate = currentWeekMatch.planned_start_date || ''
    }

    const preservedPhases: DbPhase[] = []
    let lastPreservedWeekRecord: DbWeek | null = null

    originalPhases.forEach((phase) => {
      const preservedWeeksInPhase: DbWeek[] = []

      phase.weeks.forEach((week) => {
        const hasCompletedTasks = week.tasks.some((t) => t.status === 'completed' || t.status === 'skipped')
        const isPastOrCurrent = !!(week.planned_start_date && activeWeekStartDate && week.planned_start_date <= activeWeekStartDate)

        if (hasCompletedTasks || isPastOrCurrent) {
          preservedWeeksInPhase.push(week)
          if (!lastPreservedWeekRecord || (week.planned_start_date && week.planned_start_date > (lastPreservedWeekRecord.planned_start_date || ''))) {
            lastPreservedWeekRecord = week
          }
        }
      })

      if (preservedWeeksInPhase.length > 0) {
        preservedPhases.push({
          ...phase,
          weeks: preservedWeeksInPhase.sort((a, b) => a.position - b.position),
        })
      }
    })

    // 4. Create new version record
    const { data: newVersion, error: versionInsertError } = await supabase
      .from('roadmap_versions')
      .insert({
        roadmap_id: roadmapId,
        version_number: sourceVersion.version_number + 1,
        status: 'generating',
        parent_version_id: sourceVersion.id,
        adaptation_reason: proposal.trigger_reason,
      })
      .select('id')
      .single()

    if (versionInsertError || !newVersion) {
      console.error('Failed to create new version:', versionInsertError)
      return { error: 'Failed to create new roadmap version.' }
    }

    const newVersionId = newVersion.id

    // 5. Insert preserved hierarchy
    for (const phase of preservedPhases) {
      const { data: newPhase, error: phaseErr } = await supabase
        .from('phases')
        .insert({
          roadmap_version_id: newVersionId,
          position: phase.position,
          title: phase.title,
          phase_objective: phase.phase_objective,
        })
        .select('id')
        .single()

      if (phaseErr || !newPhase) throw new Error(`Phase save failed: ${phaseErr?.message}`)

      for (const week of phase.weeks) {
        const { data: newWeek, error: weekErr } = await supabase
          .from('weeks')
          .insert({
            phase_id: newPhase.id,
            position: week.position,
            planned_start_date: week.planned_start_date,
          })
          .select('id')
          .single()

        if (weekErr || !newWeek) throw new Error(`Week save failed: ${weekErr?.message}`)

        const taskRows = week.tasks.map((task) => ({
          week_id: newWeek.id,
          position: task.position,
          task_name: task.task_name,
          task_type: task.task_type,
          status: task.status,
          estimated_duration_minutes: task.estimated_duration_minutes,
          planned_date: task.planned_date,
          completed_at: task.completed_at,
          skipped_at: task.skipped_at,
          started_at: task.started_at,
        }))

        const { error: tasksErr } = await supabase
          .from('tasks')
          .insert(taskRows)

        if (tasksErr) throw new Error(`Tasks save failed: ${tasksErr?.message}`)
      }
    }

    // 6. Insert adapted future hierarchy
    const adaptedPhases = proposedChanges.adaptedPhases
    const phaseOffset = preservedPhases.length > 0 ? Math.max(...preservedPhases.map(p => p.position)) : 0

    const newlyInsertedFutureWeeks: { weekId: string; tasks: { taskId: string; estimatedDurationMinutes: number | null }[] }[] = []

    for (const phase of adaptedPhases) {
      const { data: newPhase, error: phaseErr } = await supabase
        .from('phases')
        .insert({
          roadmap_version_id: newVersionId,
          position: phase.position + phaseOffset,
          title: phase.title,
          phase_objective: phase.phaseObjective,
        })
        .select('id')
        .single()

      if (phaseErr || !newPhase) throw new Error(`Adapted phase save failed: ${phaseErr?.message}`)

      for (const week of phase.weeks) {
        const { data: newWeek, error: weekErr } = await supabase
          .from('weeks')
          .insert({
            phase_id: newPhase.id,
            position: week.position,
          })
          .select('id')
          .single()

        if (weekErr || !newWeek) throw new Error(`Adapted week save failed: ${weekErr?.message}`)

        const taskRows = week.tasks.map((task: AITask) => ({
          week_id: newWeek.id,
          position: task.position,
          task_name: task.taskName,
          task_type: task.taskType,
          status: 'not_started',
          estimated_duration_minutes: task.estimatedDurationMinutes,
        }))

        const { data: insertedTasks, error: tasksErr } = await supabase
          .from('tasks')
          .insert(taskRows)
          .select('id, estimated_duration_minutes')

        if (tasksErr) throw new Error(`Adapted tasks save failed: ${tasksErr?.message}`)

        newlyInsertedFutureWeeks.push({
          weekId: newWeek.id,
          tasks: (insertedTasks || []).map((t: { id: string; estimated_duration_minutes: number | null }) => ({
            taskId: t.id,
            estimatedDurationMinutes: t.estimated_duration_minutes,
          })),
        })
      }

      if (phase.milestone) {
        const { error: msErr } = await supabase
          .from('milestones')
          .insert({
            roadmap_version_id: newVersionId,
            phase_id: newPhase.id,
            milestone_name: phase.milestone.milestoneName,
            description: phase.milestone.description,
            required_tasks_count: phase.milestone.requiredTasksCount,
          })

        if (msErr) throw new Error(`Milestone save failed: ${msErr?.message}`)
      }
    }

    // 7. Reschedule adapted future weeks
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(0, 0, 0, 0)

    let futureStartDate = tomorrow
    if (lastPreservedWeekRecord && (lastPreservedWeekRecord as DbWeek).planned_start_date) {
      const lastPreservedStart = new Date((lastPreservedWeekRecord as DbWeek).planned_start_date || '')
      const weekEndDate = new Date(lastPreservedStart.getTime() + 7 * 24 * 60 * 60 * 1000)
      if (weekEndDate > tomorrow) {
        futureStartDate = weekEndDate
      }
    }

    // Fetch user availability for scheduling
    const { data: availabilityRows } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, hours_available')
      .eq('user_id', user.id)

    const availabilityDays = ((availabilityRows as { day_of_week: number; hours_available: number }[]) || []).map((r) => ({
      dayOfWeek: Number(r.day_of_week),
      hoursAvailable: Number(r.hours_available),
    }))

    const { weekSchedules, taskSchedules } = computeSchedule(
      newlyInsertedFutureWeeks,
      availabilityDays as AvailabilityDay[],
      futureStartDate,
    )

    // Apply scheduled dates to DB
    for (const ws of weekSchedules) {
      await supabase
        .from('weeks')
        .update({ planned_start_date: ws.plannedStartDate })
        .eq('id', ws.weekId)
    }

    for (const ts of taskSchedules) {
      await supabase
        .from('tasks')
        .update({ planned_date: ts.plannedDate })
        .eq('id', ts.taskId)
    }

    // Count total weeks for new version meta by joining phases
    const { data: allWeeksInNewVersion } = await supabase
      .from('phases')
      .select(`
        weeks ( id )
      `)
      .eq('roadmap_version_id', newVersionId)

    const totalWeeks = (allWeeksInNewVersion as unknown as { weeks: { id: string }[] | null }[])?.reduce(
      (sum: number, p) => sum + (p.weeks?.length || 0),
      0
    ) || 12

    // 8. Transition version state
    await supabase
      .from('roadmap_versions')
      .update({
        status: 'ready',
        estimated_total_weeks: totalWeeks,
        personalized_rationale: proposedChanges.personalizedRationale,
      })
      .eq('id', newVersionId)

    // Supersede old active versions
    await supabase
      .from('roadmap_versions')
      .update({ status: 'superseded' })
      .eq('roadmap_id', roadmapId)
      .eq('status', 'current')

    // Activate the new version
    await supabase
      .from('roadmap_versions')
      .update({
        status: 'current',
        activated_at: new Date().toISOString(),
      })
      .eq('id', newVersionId)

    // Complete proposal status
    await supabase
      .from('adaptation_proposals')
      .update({
        status: 'accepted',
        resulting_version_id: newVersionId,
        decided_at: new Date().toISOString(),
      })
      .eq('id', proposalId)

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to apply adaptation.')
  }
}

// Alias applyAdaptationAction to acceptAdaptationAction for client calls compatibility
export async function applyAdaptationAction(proposalId: string): Promise<ActionResponse> {
  return acceptAdaptationAction(proposalId)
}

// ---------------------------------------------------------------------------
// Action: Reject Adaptation
// ---------------------------------------------------------------------------

export async function rejectAdaptationAction(proposalId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthUser()

    const { error } = await supabase
      .from('adaptation_proposals')
      .update({
        status: 'rejected',
        decided_at: new Date().toISOString(),
      })
      .eq('id', proposalId)

    if (error) {
      console.error('Failed to reject adaptation proposal:', error)
      return { error: 'Failed to update adaptation proposal status.' }
    }

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to reject adaptation proposal.')
  }
}
