import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
import TodayDashboard, { PhaseData, WeekData } from '@/components/TodayDashboard'
import { TaskType, TaskStatus } from '@/components/dashboard/TaskItem'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  const supabase = await createClient()
  const { destination, goalId, userId } = await resolveUserDestination(supabase)

  // Redirect if the user doesn't belong on this page
  if (destination !== '/today' || !goalId || !userId) {
    redirect(destination || '/login')
  }

  // 1. Fetch active goal info
  const { data: goal } = await supabase
    .from('goals')
    .select('career_track')
    .eq('id', goalId)
    .single()

  if (!goal) {
    redirect('/onboarding')
  }

  // 2. Fetch active roadmap
  const { data: roadmap } = await supabase
    .from('roadmaps')
    .select('id')
    .eq('goal_id', goalId)
    .single()

  if (!roadmap) {
    redirect('/generating')
  }

  // 3. Fetch current roadmap version
  const { data: currentVersion } = await supabase
    .from('roadmap_versions')
    .select('id, estimated_total_weeks, personalized_rationale')
    .eq('roadmap_id', roadmap.id)
    .eq('status', 'current')
    .limit(1)
    .single()

  if (!currentVersion) {
    redirect('/generating')
  }

  // 4. Fetch availability to calculate weekly committed hours
  const { data: availability } = await supabase
    .from('learning_availability_days')
    .select('hours_available')
    .eq('user_id', userId)

  const totalWeeklyHours = (availability || []).reduce(
    (sum, a) => sum + Number(a.hours_available),
    0,
  )

  // 5. Fetch phases, weeks, and tasks hierarchy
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
          planned_date,
          completed_at,
          skipped_at,
          started_at
        )
      )
    `)
    .eq('roadmap_version_id', currentVersion.id)

  if (phasesError || !phasesRaw) {
    throw new Error('Failed to retrieve active roadmap phases. Please try again.')
  }

  interface DbTask {
    id: string
    position: number
    task_name: string
    task_type: string
    status: string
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

  // 6. Map and sort database structure to client-friendly data types
  const phases: PhaseData[] = (phasesRaw as unknown as DbPhase[])
    .map((phase) => {
      const weeks: WeekData[] = (phase.weeks || [])
        .map((week) => {
          const tasks: TaskType[] = (week.tasks || [])
            .map((task) => ({
              id: task.id,
              position: task.position,
              taskName: task.task_name,
              taskType: task.task_type as TaskType['taskType'], // Typecast task_type safely
              status: task.status as TaskStatus,
              estimatedDurationMinutes: task.estimated_duration_minutes,
              plannedDate: task.planned_date,
              completedAt: task.completed_at,
              skippedAt: task.skipped_at,
              startedAt: task.started_at,
            }))
            // Sort tasks by position ascending
            .sort((a: TaskType, b: TaskType) => a.position - b.position)

          return {
            id: week.id,
            position: week.position,
            plannedStartDate: week.planned_start_date,
            tasks,
          }
        })
        // Sort weeks by position ascending
        .sort((a: WeekData, b: WeekData) => a.position - b.position)

      return {
        id: phase.id,
        position: phase.position,
        title: phase.title,
        phaseObjective: phase.phase_objective,
        weeks,
      }
    })
    // Sort phases by position ascending
    .sort((a: PhaseData, b: PhaseData) => a.position - b.position)

  return (
    <div className="flex-grow flex items-start justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8 overflow-y-auto">
      <TodayDashboard
        careerTrack={goal.career_track}
        estimatedTotalWeeks={currentVersion.estimated_total_weeks ?? 0}
        personalizedRationale={currentVersion.personalized_rationale ?? ''}
        weeklyHours={totalWeeklyHours}
        phases={phases}
      />
    </div>
  )
}
