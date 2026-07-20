'use client'

import React from 'react'

interface PhaseCardProps {
  title: string
  objective: string | null
  position: number
  completionPercentage: number
  totalTasks: number
  completedTasks: number
}

export default function PhaseCard({
  title,
  objective,
  position,
  completionPercentage,
  totalTasks,
  completedTasks,
}: PhaseCardProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-indigo-100/80 bg-gradient-to-br from-indigo-50/70 via-indigo-50/30 to-violet-50/50 p-6 dark:border-indigo-900/50 dark:from-indigo-950/20 dark:via-indigo-950/10 dark:to-violet-950/20 shadow-sm space-y-4">
      {/* Background radial highlight */}
      <div className="absolute -right-16 -top-16 h-36 w-36 rounded-full bg-gradient-to-br from-indigo-500/10 to-violet-500/10 blur-xl dark:from-indigo-500/20 dark:to-violet-500/20 pointer-events-none" />

      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 dark:bg-indigo-400/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
          📍 Current Phase {position}
        </span>
        <h2 className="text-lg font-bold text-zinc-950 dark:text-white leading-tight">
          {title}
        </h2>
        {objective && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-medium">
            {objective}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-zinc-600 dark:text-zinc-400">
            Phase Progress
          </span>
          <span className="text-indigo-600 dark:text-indigo-400">
            {completedTasks} / {totalTasks} tasks ({completionPercentage}%)
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-zinc-200/70 dark:bg-zinc-800 overflow-hidden shadow-inner">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 transition-all duration-500 ease-out"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>
      </div>
    </div>
  )
}
