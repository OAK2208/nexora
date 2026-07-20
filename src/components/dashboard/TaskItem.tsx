'use client'

import React, { useState } from 'react'

export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped'

export interface TaskType {
  id: string
  position: number
  taskName: string
  taskType: 'conceptual_reading' | 'video_tutorial' | 'practice_activity' | 'code_exercise'
  status: TaskStatus
  estimatedDurationMinutes: number | null
  plannedDate: string | null
  completedAt: string | null
  skippedAt: string | null
  startedAt: string | null
}

interface TaskItemProps {
  task: TaskType
  isOverdue: boolean
  onStart: (taskId: string) => Promise<void>
  onComplete: (taskId: string) => Promise<void>
  onSkip: (taskId: string) => Promise<void>
  onReset: (taskId: string) => Promise<void>
}

const TYPE_CONFIG = {
  conceptual_reading: { label: 'Reading', icon: '📖', color: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/20' },
  video_tutorial: { label: 'Video', icon: '🎥', color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20' },
  practice_activity: { label: 'Practice', icon: '🛠️', color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20' },
  code_exercise: { label: 'Coding', icon: '💻', color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/20' },
}

export default function TaskItem({
  task,
  isOverdue,
  onStart,
  onComplete,
  onSkip,
  onReset,
}: TaskItemProps) {
  const [isPending, setIsPending] = useState(false)
  const config = TYPE_CONFIG[task.taskType] || { label: 'Task', icon: '📝', color: 'text-zinc-600 bg-zinc-50' }

  const handleAction = async (fn: (id: string) => Promise<void>) => {
    setIsPending(true)
    try {
      await fn(task.id)
    } catch (err) {
      console.error(err)
    } finally {
      setIsPending(false)
    }
  }

  // Format planned date nicely
  const formatPlannedDate = (dateStr: string | null) => {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  }

  return (
    <div
      className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white dark:bg-zinc-900 border rounded-xl shadow-sm transition-all duration-200 ${
        task.status === 'completed'
          ? 'border-zinc-200 dark:border-zinc-800 opacity-65 hover:opacity-90'
          : task.status === 'skipped'
          ? 'border-zinc-200 dark:border-zinc-800 opacity-60 hover:opacity-90 bg-zinc-50/20'
          : task.status === 'in_progress'
          ? 'border-indigo-500 dark:border-indigo-800 shadow-md scale-[1.01] bg-indigo-50/5 dark:bg-indigo-950/5 ring-2 ring-indigo-500/20 dark:ring-indigo-500/10'
          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md'
      }`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        {/* Type Icon Badge */}
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg ${config.color} shadow-sm border border-black/5 dark:border-white/5 transition-transform duration-300 group-hover:scale-105`}
          title={config.label}
        >
          {config.icon}
        </span>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4
              className={`text-sm font-semibold truncate leading-tight ${
                task.status === 'completed' ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-white'
              }`}
            >
              {task.taskName}
            </h4>
            {task.status === 'in_progress' && (
              <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 px-1.5 py-0.5 text-[9px] font-bold text-indigo-600 dark:text-indigo-400 animate-pulse uppercase tracking-wider">
                ⚡ Focus
              </span>
            )}
            {isOverdue && task.status !== 'completed' && task.status !== 'skipped' && (
              <span className="inline-flex items-center gap-1 rounded bg-red-500/10 px-1.5 py-0.5 text-[9px] font-bold text-red-600 dark:text-red-400 uppercase tracking-wider animate-bounce">
                ⚠️ Overdue
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
            <span>{config.label}</span>
            {task.estimatedDurationMinutes !== null && (
              <>
                <span className="text-zinc-300 dark:text-zinc-700 font-bold">·</span>
                <span>⏱️ {task.estimatedDurationMinutes} mins</span>
              </>
            )}
            {task.plannedDate && (
              <>
                <span className="text-zinc-300 dark:text-zinc-700 font-bold">·</span>
                <span className={isOverdue && task.status !== 'completed' && task.status !== 'skipped' ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                  📅 {formatPlannedDate(task.plannedDate)}
                </span>
              </>
            )}
            {task.status === 'in_progress' && task.startedAt && (
              <>
                <span className="text-zinc-300 dark:text-zinc-700 font-bold">·</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-semibold animate-pulse">
                  Started at {new Date(task.startedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 self-end sm:self-center shrink-0 min-h-[36px]">
        {isPending ? (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800">
            <span className="h-4 w-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : task.status === 'not_started' ? (
          <>
            <button
              onClick={() => handleAction(onStart)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            >
              Focus
            </button>
            <button
              onClick={() => handleAction(onComplete)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white shadow-sm cursor-pointer transition-colors"
            >
              Complete
            </button>
            <button
              onClick={() => handleAction(onSkip)}
              className="text-xs font-semibold px-2 py-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
              title="Skip task"
            >
              Skip
            </button>
          </>
        ) : task.status === 'in_progress' ? (
          <>
            <button
              onClick={() => handleAction(onReset)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            >
              Stop
            </button>
            <button
              onClick={() => handleAction(onComplete)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white shadow-sm cursor-pointer transition-colors"
            >
              Complete
            </button>
            <button
              onClick={() => handleAction(onSkip)}
              className="text-xs font-semibold px-2 py-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
              title="Skip task"
            >
              Skip
            </button>
          </>
        ) : (
          <button
            onClick={() => handleAction(onReset)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
          >
            Undo
          </button>
        )}
      </div>
    </div>
  )
}
