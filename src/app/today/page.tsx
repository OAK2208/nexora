import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
import { logoutAction } from '@/app/actions/auth'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  const supabase = await createClient()
  const { destination, goalId } = await resolveUserDestination(supabase)

  // Redirect if the user doesn't belong on this page
  if (destination !== '/today') {
    redirect(destination)
  }

  // Load active roadmap context
  let careerTrack = ''
  let currentPhaseTitle = ''
  let totalPhases = 0

  if (goalId) {
    const { data: goal } = await supabase
      .from('goals')
      .select('career_track')
      .eq('id', goalId)
      .single()

    if (goal) {
      careerTrack = goal.career_track
    }

    const { data: roadmap } = await supabase
      .from('roadmaps')
      .select('id')
      .eq('goal_id', goalId)
      .single()

    if (roadmap) {
      const { data: currentVersion } = await supabase
        .from('roadmap_versions')
        .select('id')
        .eq('roadmap_id', roadmap.id)
        .eq('status', 'current')
        .limit(1)
        .single()

      if (currentVersion) {
        const { data: phases } = await supabase
          .from('phases')
          .select('title, position')
          .eq('roadmap_version_id', currentVersion.id)
          .order('position', { ascending: true })

        if (phases && phases.length > 0) {
          totalPhases = phases.length
          currentPhaseTitle = phases[0].title
        }
      }
    }
  }

  return (
    <div className="flex-grow flex items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-white p-8 rounded-2xl border border-zinc-200 shadow-sm dark:bg-zinc-900 dark:border-zinc-800 text-center">
        <div className="space-y-2">
          <span className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
            Nexora
          </span>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Your Roadmap is Active
          </h1>
          {careerTrack && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {careerTrack}
            </p>
          )}
        </div>

        <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-100 p-6 dark:from-indigo-950/20 dark:to-violet-950/20 dark:border-indigo-900/50 space-y-3">
          {currentPhaseTitle && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                Current Phase
              </p>
              <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                {currentPhaseTitle}
              </p>
            </div>
          )}

          {totalPhases > 0 && (
            <p className="text-xs text-indigo-700/80 dark:text-indigo-300/80">
              Phase 1 of {totalPhases}
            </p>
          )}

          <div className="border-t border-indigo-100 dark:border-indigo-900/50 pt-3 mt-3">
            <p className="text-xs text-indigo-700/90 dark:text-indigo-300/90 leading-normal">
              Your personalized learning journey is active. Full task dashboard with daily tasks, progress tracking, and task completion is coming in the next phase.
            </p>
          </div>
        </div>

        <form action={logoutAction} className="pt-2">
          <button
            type="submit"
            className="flex w-full justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
          >
            Log out
          </button>
        </form>
      </div>
    </div>
  )
}
