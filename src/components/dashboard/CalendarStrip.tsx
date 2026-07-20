'use client'

import React, { useMemo } from 'react'
import { TaskType } from './TaskItem'

interface CalendarStripProps {
  tasks: TaskType[]
}

export default function CalendarStrip({ tasks }: CalendarStripProps) {
  // Format today as YYYY-MM-DD
  const todayStr = useMemo(() => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const date = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${date}`
  }, [])

  // Calculate Monday through Sunday of the current week
  const weekDays = useMemo(() => {
    const today = new Date()
    const currentDay = today.getDay() // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    // Adjust Sunday to be index 7 if we want a Mon-Sun layout
    const distanceToMonday = currentDay === 0 ? -6 : 1 - currentDay
    const monday = new Date(today)
    monday.setDate(today.getDate() + distanceToMonday)

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      const yr = d.getFullYear()
      const mo = String(d.getMonth() + 1).padStart(2, '0')
      const dt = String(d.getDate()).padStart(2, '0')
      const isoStr = `${yr}-${mo}-${dt}`
      return {
        date: d,
        isoStr,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
      }
    })
  }, [])

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider">
          Weekly Study Calendar
        </h3>
        <span className="text-[10px] text-zinc-400 font-semibold">
          Mon – Sun
        </span>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {weekDays.map((day) => {
          const isToday = day.isoStr === todayStr
          const dayTasks = tasks.filter((t) => t.plannedDate === day.isoStr)
          const hasTasks = dayTasks.length > 0
          const allDone = hasTasks && dayTasks.every((t) => t.status === 'completed' || t.status === 'skipped')
          const someDone = hasTasks && !allDone && dayTasks.some((t) => t.status === 'completed' || t.status === 'skipped')

          return (
            <div
              key={day.isoStr}
              className={`flex flex-col items-center justify-center py-2.5 rounded-xl border transition-all ${
                isToday
                  ? 'bg-indigo-50/50 border-indigo-500 dark:bg-indigo-950/20 dark:border-indigo-500 shadow-sm scale-105'
                  : 'bg-zinc-50/30 border-zinc-200 hover:border-zinc-300 dark:bg-zinc-900/30 dark:border-zinc-800/80 dark:hover:border-zinc-700'
              }`}
            >
              <span className={`text-[10px] font-bold ${isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'}`}>
                {day.dayName}
              </span>
              <span className={`text-sm font-extrabold mt-1 ${isToday ? 'text-indigo-700 dark:text-indigo-300' : 'text-zinc-800 dark:text-zinc-200'}`}>
                {day.dayNum}
              </span>

              {/* Task Dot Indicator */}
              <div className="flex items-center justify-center h-2.5 mt-1.5">
                {hasTasks ? (
                  allDone ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" title="All tasks completed" />
                  ) : someDone ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50" title="Tasks in progress" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shadow-sm shadow-indigo-500/50" title="Tasks scheduled" />
                  )
                ) : (
                  <span className="h-1 w-1 rounded-full bg-zinc-200 dark:bg-zinc-800" title="No tasks scheduled" />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
