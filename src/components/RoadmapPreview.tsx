'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { activateRoadmapAction } from '@/app/actions/roadmap'

interface PhaseDetail {
  id: string
  position: number
  title: string
  phaseObjective: string | null
  weekCount: number
  taskCount: number
}

interface RoadmapPreviewProps {
  careerTrack: string
  estimatedTotalWeeks: number
  personalizedRationale: string
  totalWeeklyHours: number
  phases: PhaseDetail[]
}

export default function RoadmapPreview({
  careerTrack,
  estimatedTotalWeeks,
  personalizedRationale,
  totalWeeklyHours,
  phases,
}: RoadmapPreviewProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [expandedPhase, setExpandedPhase] = useState<string | null>(null)

  const totalTasks = phases.reduce((sum, p) => sum + p.taskCount, 0)

  const handleActivate = () => {
    setErrorMsg(null)
    startTransition(async () => {
      const res = await activateRoadmapAction(null)
      if (res.error) {
        setErrorMsg(res.error)
      } else if (res.success) {
        router.push('/today')
        router.refresh()
      }
    })
  }

  return (
    <div className="w-full max-w-2xl space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <span className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
          Nexora
        </span>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
          Your Learning Roadmap is Ready
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Review your personalized {careerTrack} roadmap below
        </p>
      </div>

      {/* Overview Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-4">
          <div className="text-center space-y-1">
            <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
              {phases.length}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              Phases
            </p>
          </div>
          <div className="text-center space-y-1">
            <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
              {estimatedTotalWeeks}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              Weeks
            </p>
          </div>
          <div className="text-center space-y-1">
            <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
              {totalTasks}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              Tasks
            </p>
          </div>
        </div>

        {/* Weekly commitment */}
        <div className="flex items-center justify-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <span>📅</span>
          <span>
            {totalWeeklyHours} hours/week commitment
          </span>
        </div>

        {/* Rationale */}
        <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-4 dark:bg-indigo-950/20 dark:border-indigo-900/50">
          <h2 className="text-sm font-bold text-indigo-900 dark:text-indigo-200 mb-2">
            Why This Roadmap?
          </h2>
          <p className="text-xs text-indigo-700/90 dark:text-indigo-300/90 leading-relaxed">
            {personalizedRationale}
          </p>
        </div>
      </div>

      {/* Phase Cards */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-zinc-700 dark:text-zinc-300 px-1">
          Roadmap Phases
        </h2>

        {phases.map((phase) => {
          const isExpanded = expandedPhase === phase.id

          return (
            <button
              key={phase.id}
              onClick={() =>
                setExpandedPhase(isExpanded ? null : phase.id)
              }
              className="w-full text-left bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm transition-all hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-950 cursor-pointer"
              aria-expanded={isExpanded}
            >
              <div className="flex items-start gap-3">
                {/* Phase number badge */}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white">
                  {phase.position}
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {phase.title}
                    </h3>
                    <span
                      className={`text-zinc-400 transition-transform duration-200 shrink-0 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    >
                      ▾
                    </span>
                  </div>

                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {phase.weekCount} {phase.weekCount === 1 ? 'week' : 'weeks'}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {phase.taskCount} {phase.taskCount === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>

                  {isExpanded && phase.phaseObjective && (
                    <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed border-t border-zinc-100 dark:border-zinc-800 pt-3">
                      {phase.phaseObjective}
                    </p>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Error */}
      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 dark:bg-red-950/20 dark:border-red-900/50">
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {errorMsg}
          </p>
        </div>
      )}

      {/* Activation CTA */}
      <div className="space-y-3">
        <button
          onClick={handleActivate}
          disabled={isPending}
          className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-lg hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-950 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isPending ? (
            <span className="flex items-center justify-center gap-2">
              <span
                className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin"
                aria-hidden="true"
              />
              Scheduling your roadmap…
            </span>
          ) : (
            'Start My Journey 🚀'
          )}
        </button>

        <p className="text-center text-xs text-zinc-400 dark:text-zinc-600">
          This will schedule your tasks starting from tomorrow based on your availability.
        </p>
      </div>
    </div>
  )
}
