'use client'

import React from 'react'
import TaskItem, { TaskType } from './TaskItem'
import EmptyState from './EmptyState'

interface TaskListProps {
  tasks: TaskType[]
  overdueTaskIds: Set<string>
  emptyTitle: string
  emptyDescription: string
  emptyIcon?: string
  showOverdueAlert?: boolean
  onStart: (taskId: string) => Promise<void>
  onComplete: (taskId: string) => Promise<void>
  onSkip: (taskId: string) => Promise<void>
  onReset: (taskId: string) => Promise<void>
}

export default function TaskList({
  tasks,
  overdueTaskIds,
  emptyTitle,
  emptyDescription,
  emptyIcon = '📝',
  showOverdueAlert = false,
  onStart,
  onComplete,
  onSkip,
  onReset,
}: TaskListProps) {
  if (tasks.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} icon={emptyIcon} />
  }

  const overdueCount = tasks.filter((t) => overdueTaskIds.has(t.id)).length

  return (
    <div className="space-y-4">
      {/* Overdue Warning Alert Banner */}
      {showOverdueAlert && overdueCount > 0 && (
        <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/50 rounded-xl text-amber-800 dark:text-amber-300">
          <span className="text-xl">⚠️</span>
          <div className="flex-1 text-xs font-semibold">
            You have {overdueCount} task{overdueCount > 1 ? 's' : ''} overdue. Focus on catching up!
          </div>
        </div>
      )}

      {/* Task List Grid */}
      <div className="flex flex-col gap-3">
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            isOverdue={overdueTaskIds.has(task.id)}
            onStart={onStart}
            onComplete={onComplete}
            onSkip={onSkip}
            onReset={onReset}
          />
        ))}
      </div>
    </div>
  )
}
