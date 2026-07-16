import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
import RoadmapPreview from '@/components/RoadmapPreview'

export const dynamic = 'force-dynamic'

export default async function RoadmapPreviewPage() {
  const supabase = await createClient()
  const { destination, userId, goalId } = await resolveUserDestination(supabase)

  // Redirect if the user doesn't belong on this page
  if (destination !== '/roadmap/preview') {
    redirect(destination)
  }

  if (!userId || !goalId) {
    redirect('/generating')
  }

  // Load goal info
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .select('career_track')
    .eq('id', goalId)
    .single()

  if (goalError || !goal) {
    redirect('/generating')
  }

  // Load roadmap + ready version
  const { data: roadmap } = await supabase
    .from('roadmaps')
    .select('id')
    .eq('goal_id', goalId)
    .single()

  if (!roadmap) {
    redirect('/generating')
  }

  const { data: version, error: versionError } = await supabase
    .from('roadmap_versions')
    .select('id, estimated_total_weeks, personalized_rationale')
    .eq('roadmap_id', roadmap.id)
    .eq('status', 'ready')
    .order('version_number', { ascending: false })
    .limit(1)
    .single()

  if (versionError || !version) {
    redirect('/generating')
  }

  // Load phases with counts
  const { data: phases, error: phasesError } = await supabase
    .from('phases')
    .select('id, position, title, phase_objective')
    .eq('roadmap_version_id', version.id)
    .order('position', { ascending: true })

  if (phasesError || !phases) {
    redirect('/generating')
  }

  // For each phase, get week and task counts
  const phaseDetails = await Promise.all(
    phases.map(async (phase) => {
      const { count: weekCount } = await supabase
        .from('weeks')
        .select('id', { count: 'exact', head: true })
        .eq('phase_id', phase.id)

      // Count tasks across all weeks in this phase
      const { data: weekIds } = await supabase
        .from('weeks')
        .select('id')
        .eq('phase_id', phase.id)

      let taskCount = 0
      if (weekIds && weekIds.length > 0) {
        const { count } = await supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .in(
            'week_id',
            weekIds.map((w) => w.id),
          )
        taskCount = count ?? 0
      }

      return {
        id: phase.id,
        position: phase.position,
        title: phase.title,
        phaseObjective: phase.phase_objective,
        weekCount: weekCount ?? 0,
        taskCount,
      }
    }),
  )

  // Load availability for weekly commitment display
  const { data: availability } = await supabase
    .from('learning_availability_days')
    .select('hours_available')
    .eq('user_id', userId)

  const totalWeeklyHours = (availability || []).reduce(
    (sum, a) => sum + Number(a.hours_available),
    0,
  )

  return (
    <div className="flex-grow flex items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8">
      <RoadmapPreview
        careerTrack={goal.career_track}
        estimatedTotalWeeks={version.estimated_total_weeks ?? 0}
        personalizedRationale={version.personalized_rationale ?? ''}
        totalWeeklyHours={totalWeeklyHours}
        phases={phaseDetails}
      />
    </div>
  )
}
