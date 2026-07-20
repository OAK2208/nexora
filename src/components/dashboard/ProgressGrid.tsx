'use client'

import React from 'react'

interface ProgressGridProps {
  todayCompleted: number
  todayTotal: number
  todayPercentage: number
  roadmapCompleted: number
  roadmapTotal: number
  roadmapPercentage: number
  weekCompleted: number
  weekTotal: number
  weekPercentage: number
  weekStartDate: string | null
  weeklyHours: number
}

export default function ProgressGrid({
  todayCompleted,
  todayTotal,
  todayPercentage,
  roadmapCompleted,
  roadmapTotal,
  roadmapPercentage,
  weekCompleted,
  weekTotal,
  weekPercentage,
  weekStartDate,
  weeklyHours,
}: ProgressGridProps) {
  // Format Date range for week
  const formatWeekRange = (startStr: string | null) => {
    if (!startStr) return 'Not scheduled'
    const start = new Date(startStr)
    const end = new Date(start)
    end.setDate(end.getDate() + 6) // 7-day window

    const opt: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
    return `${start.toLocaleDateString('en-US', opt)} – ${end.toLocaleDateString('en-US', opt)}`
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Today's Progress Card */}
      <div className="group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between hover:shadow-md transition-all duration-200">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              Today&apos;s Progress
            </span>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded">
              Daily Goal
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold text-zinc-900 dark:text-white leading-none">
              {todayPercentage}%
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              {todayCompleted} / {todayTotal} tasks
            </span>
          </div>
        </div>
        <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-500 ease-out group-hover:scale-[1.01]"
            style={{ width: `${todayPercentage}%` }}
          />
        </div>
      </div>

      {/* Week Progress Card */}
      <div className="group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between hover:shadow-md transition-all duration-200">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              Current Week
            </span>
            {weekStartDate && (
              <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded">
                {formatWeekRange(weekStartDate)}
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold text-zinc-900 dark:text-white leading-none">
              {weekPercentage}%
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              {weekCompleted} / {weekTotal} tasks
            </span>
          </div>
        </div>
        <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 transition-all duration-500 ease-out group-hover:scale-[1.01]"
            style={{ width: `${weekPercentage}%` }}
          />
        </div>
      </div>

      {/* Roadmap Progress Card */}
      <div className="group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between hover:shadow-md transition-all duration-200">
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
            Overall Roadmap
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold text-zinc-900 dark:text-white leading-none">
              {roadmapPercentage}%
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              {roadmapCompleted} / {roadmapTotal} tasks
            </span>
          </div>
        </div>
        <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 transition-all duration-500 ease-out group-hover:scale-[1.01]"
            style={{ width: `${roadmapPercentage}%` }}
          />
        </div>
      </div>

      {/* Commitment Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-4 hover:shadow-md transition-all duration-200">
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block">
            Commitment
          </span>
          <span className="text-2xl font-bold text-zinc-900 dark:text-white block leading-none">
            {weeklyHours} hrs
          </span>
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium leading-none">
            study hours/week
          </span>
        </div>
        <div className="h-11 w-11 rounded-full bg-indigo-50 dark:bg-indigo-950/20 flex items-center justify-center shrink-0">
          <span className="text-xl">📅</span>
        </div>
      </div>
    </div>
  )
}
