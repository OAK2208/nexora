'use client'

import React, { useState, useMemo, useCallback } from 'react'
import PhaseCard from './dashboard/PhaseCard'
import ProgressGrid from './dashboard/ProgressGrid'
import TaskList from './dashboard/TaskList'
import TaskItem, { TaskType, TaskStatus } from './dashboard/TaskItem'
import DashboardHeader from './dashboard/DashboardHeader'
import CalendarStrip from './dashboard/CalendarStrip'
import {
  startTaskAction,
  completeTaskAction,
  skipTaskAction,
  resetTaskAction,
} from '@/app/actions/task'

export interface WeekData {
  id: string
  position: number
  plannedStartDate: string | null
  tasks: TaskType[]
}

export interface PhaseData {
  id: string
  position: number
  title: string
  phaseObjective: string | null
  weeks: WeekData[]
}

interface TodayDashboardProps {
  careerTrack: string
  estimatedTotalWeeks: number
  personalizedRationale: string
  weeklyHours: number
  phases: PhaseData[]
}

export default function TodayDashboard({
  careerTrack,
  estimatedTotalWeeks,
  personalizedRationale,
  weeklyHours,
  phases: initialPhases,
}: TodayDashboardProps) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'today' | 'upcoming' | 'overdue' | 'completed' | 'skipped' | 'overview'>('today')
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({})

  // Flat list of tasks in client state to support snappy optimistic updates
  const [tasks, setTasks] = useState<TaskType[]>(() => {
    const list: TaskType[] = []
    initialPhases.forEach((p) => {
      p.weeks.forEach((w) => {
        w.tasks.forEach((t) => {
          list.push(t)
        })
      })
    })
    return list
  })

  // Get local YYYY-MM-DD date string
  const todayStr = useMemo(() => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const date = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${date}`
  }, [])

  // Flat lists of metadata
  const flatWeeks = useMemo(() => {
    const list: { id: string; phaseId: string; position: number; plannedStartDate: string | null; taskIds: string[] }[] = []
    initialPhases.forEach((p) => {
      p.weeks.forEach((w) => {
        list.push({
          id: w.id,
          phaseId: p.id,
          position: w.position,
          plannedStartDate: w.plannedStartDate,
          taskIds: w.tasks.map((t) => t.id),
        })
      })
    })
    return list
  }, [initialPhases])

  const flatPhases = useMemo(() => {
    return initialPhases.map((p) => ({
      id: p.id,
      position: p.position,
      title: p.title,
      phaseObjective: p.phaseObjective,
      weekIds: p.weeks.map((w) => w.id),
    }))
  }, [initialPhases])

  // Determine active week based on current calendar date
  const activeWeek = useMemo(() => {
    if (flatWeeks.length === 0) return null

    // Sort weeks by plannedStartDate
    const sortedWeeks = [...flatWeeks].sort((a, b) => {
      if (!a.plannedStartDate) return 1
      if (!b.plannedStartDate) return -1
      return a.plannedStartDate.localeCompare(b.plannedStartDate)
    })

    // Active week is the latest week that has plannedStartDate <= today
    let matched = sortedWeeks[0]
    for (const week of sortedWeeks) {
      if (week.plannedStartDate && week.plannedStartDate <= todayStr) {
        matched = week
      }
    }
    return matched
  }, [flatWeeks, todayStr])

  // Determine active phase
  const activePhase = useMemo(() => {
    if (!activeWeek) return null
    return flatPhases.find((p) => p.id === activeWeek.phaseId) || null
  }, [activeWeek, flatPhases])

  // Optimistic UI updates helper
  const updateTaskStateOptimistically = (taskId: string, status: TaskStatus) => {
    const nowISO = new Date().toISOString()
    setTasks((prevTasks) =>
      prevTasks.map((t) => {
        if (t.id === taskId) {
          return {
            ...t,
            status,
            completedAt: status === 'completed' ? nowISO : null,
            skippedAt: status === 'skipped' ? nowISO : null,
            startedAt: status === 'in_progress' ? nowISO : status === 'not_started' ? null : t.startedAt,
          }
        }
        return t
      })
    )
  }

  // Task Actions Wrapper
  const handleStartTask = async (taskId: string) => {
    const previousTasks = [...tasks]
    updateTaskStateOptimistically(taskId, 'in_progress')
    setErrorMsg(null)

    const res = await startTaskAction(taskId)
    if (res.error) {
      setTasks(previousTasks)
      setErrorMsg(res.error)
    }
  }

  const handleCompleteTask = async (taskId: string) => {
    const previousTasks = [...tasks]
    updateTaskStateOptimistically(taskId, 'completed')
    setErrorMsg(null)

    const res = await completeTaskAction(taskId)
    if (res.error) {
      setTasks(previousTasks)
      setErrorMsg(res.error)
    }
  }

  const handleSkipTask = async (taskId: string) => {
    const previousTasks = [...tasks]
    updateTaskStateOptimistically(taskId, 'skipped')
    setErrorMsg(null)

    const res = await skipTaskAction(taskId)
    if (res.error) {
      setTasks(previousTasks)
      setErrorMsg(res.error)
    }
  }

  const handleResetTask = async (taskId: string) => {
    const previousTasks = [...tasks]
    updateTaskStateOptimistically(taskId, 'not_started')
    setErrorMsg(null)

    const res = await resetTaskAction(taskId)
    if (res.error) {
      setTasks(previousTasks)
      setErrorMsg(res.error)
    }
  }

  // Derive Progress percentages
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  const calculateProgress = useCallback((taskIds: string[]) => {
    if (taskIds.length === 0) return { completedCount: 0, percentage: 0 }
    const completedOrSkipped = taskIds.filter((id) => {
      const t = taskMap.get(id)
      return t ? t.status === 'completed' || t.status === 'skipped' : false
    }).length

    return {
      completedCount: completedOrSkipped,
      percentage: Math.round((completedOrSkipped / taskIds.length) * 100),
    }
  }, [taskMap])

  // Overall Roadmap Progress
  const roadmapProgress = useMemo(() => {
    const ids = tasks.map((t) => t.id)
    return calculateProgress(ids)
  }, [tasks, calculateProgress])

  // Current Phase Progress
  const currentPhaseProgress = useMemo(() => {
    if (!activePhase) return { completedCount: 0, percentage: 0, totalCount: 0 }
    const phaseTaskIds: string[] = []
    initialPhases
      .find((p) => p.id === activePhase.id)
      ?.weeks.forEach((w) => w.tasks.forEach((t) => phaseTaskIds.push(t.id)))

    return {
      ...calculateProgress(phaseTaskIds),
      totalCount: phaseTaskIds.length,
    }
  }, [activePhase, initialPhases, calculateProgress])

  // Current Week Progress
  const currentWeekProgress = useMemo(() => {
    if (!activeWeek) return { completedCount: 0, percentage: 0, totalCount: 0 }
    return {
      ...calculateProgress(activeWeek.taskIds),
      totalCount: activeWeek.taskIds.length,
    }
  }, [activeWeek, calculateProgress])

  // Today's Progress
  const todayProgress = useMemo(() => {
    const todayPlannedTasks = tasks.filter((t) => t.plannedDate === todayStr)
    const totalCount = todayPlannedTasks.length
    if (totalCount === 0) {
      return { completedCount: 0, percentage: 100, totalCount: 0 }
    }
    const completedOrSkipped = todayPlannedTasks.filter(
      (t) => t.status === 'completed' || t.status === 'skipped'
    ).length
    return {
      completedCount: completedOrSkipped,
      percentage: Math.round((completedOrSkipped / totalCount) * 100),
      totalCount,
    }
  }, [tasks, todayStr])

  // Filter Tasks lists
  const taskCategories = useMemo(() => {
    const overdue: TaskType[] = []
    const todayTasks: TaskType[] = []
    const upcoming: TaskType[] = []
    const completed: TaskType[] = []
    const skipped: TaskType[] = []
    const overdueIds = new Set<string>()

    tasks.forEach((task) => {
      const isDoneOrSkipped = task.status === 'completed' || task.status === 'skipped'

      // Check Overdue: planned_date < today AND status is not_started or in_progress
      const isTaskOverdue =
        task.plannedDate &&
        task.plannedDate < todayStr &&
        (task.status === 'not_started' || task.status === 'in_progress')

      if (isTaskOverdue) {
        overdue.push(task)
        overdueIds.add(task.id)
      }

      if (task.status === 'completed') {
        completed.push(task)
      } else if (task.status === 'skipped') {
        skipped.push(task)
      }

      // Check Today's list:
      // - planned_date matches todayStr
      // - OR task was completed/skipped today (so it doesn't vanish instantly)
      const isActionedToday =
        (task.completedAt && task.completedAt.startsWith(todayStr)) ||
        (task.skippedAt && task.skippedAt.startsWith(todayStr))

      const isPlannedToday = task.plannedDate === todayStr

      if (isPlannedToday || isActionedToday) {
        todayTasks.push(task)
      } else if (task.plannedDate && task.plannedDate > todayStr && !isDoneOrSkipped) {
        upcoming.push(task)
      }
    })

    // Sort lists chronologically and by position
    const sortTasks = (list: TaskType[]) =>
      [...list].sort((a, b) => {
        if (a.plannedDate !== b.plannedDate) {
          return (a.plannedDate || '').localeCompare(b.plannedDate || '')
        }
        return a.position - b.position
      })

    return {
      overdue: sortTasks(overdue),
      todayTasks: sortTasks(todayTasks),
      upcoming: sortTasks(upcoming),
      completed: sortTasks(completed),
      skipped: sortTasks(skipped),
      overdueIds,
    }
  }, [tasks, todayStr])

  const togglePhaseExpand = (phaseId: string) => {
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: !prev[phaseId] }))
  }

  return (
    <div className="w-full max-w-4xl space-y-6">
      {/* Dashboard Top Header */}
      <DashboardHeader careerTrack={careerTrack} estimatedTotalWeeks={estimatedTotalWeeks} />

      {/* Errors Banner */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 dark:bg-red-950/20 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold">
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Phase Info Card */}
      {activePhase && (
        <PhaseCard
          title={activePhase.title}
          objective={activePhase.phaseObjective}
          position={activePhase.position}
          completionPercentage={currentPhaseProgress.percentage}
          totalTasks={currentPhaseProgress.totalCount}
          completedTasks={currentPhaseProgress.completedCount}
        />
      )}

      {/* 4-Progress Cards Grid */}
      <ProgressGrid
        todayCompleted={todayProgress.completedCount}
        todayTotal={todayProgress.totalCount}
        todayPercentage={todayProgress.percentage}
        roadmapCompleted={roadmapProgress.completedCount}
        roadmapTotal={tasks.length}
        roadmapPercentage={roadmapProgress.percentage}
        weekCompleted={currentWeekProgress.completedCount}
        weekTotal={currentWeekProgress.totalCount}
        weekPercentage={currentWeekProgress.percentage}
        weekStartDate={activeWeek?.plannedStartDate || null}
        weeklyHours={weeklyHours}
      />

      {/* Visual Weekly Calendar Strip */}
      <CalendarStrip tasks={tasks} />

      {/* Main Tabs Panel */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        {/* Navigation Tabs */}
        <div className="flex border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto scrollbar-none shrink-0">
          {(
            [
              { id: 'today', label: 'Today', icon: '⚡' },
              { id: 'upcoming', label: 'Upcoming', icon: '📅' },
              { id: 'overdue', label: 'Overdue', icon: '⚠️' },
              { id: 'completed', label: 'Completed', icon: '✅' },
              { id: 'skipped', label: 'Skipped', icon: '↩️' },
              { id: 'overview', label: 'Overview', icon: '🗺️' },
            ] as const
          ).map((tab) => {
            const countMap = {
              today: taskCategories.todayTasks.length,
              upcoming: taskCategories.upcoming.length,
              overdue: taskCategories.overdue.length,
              completed: taskCategories.completed.length,
              skipped: taskCategories.skipped.length,
              overview: tasks.length,
            }

            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-5 py-3.5 text-xs font-bold transition-all border-b-2 shrink-0 cursor-pointer ${
                  active
                    ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/5'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-50/55'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    active
                      ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {countMap[tab.id]}
                </span>
              </button>
            )
          })}
        </div>

        {/* Tab Contents */}
        <div className="p-5 flex-1 min-w-0">
          {activeTab === 'today' && (
            <div className="space-y-4">
              {taskCategories.overdue.length > 0 && (
                <div className="flex items-center justify-between gap-3 p-4 bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/50 rounded-xl text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="text-sm">⚠️</span>
                    <span>You have {taskCategories.overdue.length} task{taskCategories.overdue.length > 1 ? 's' : ''} overdue from previous days.</span>
                  </div>
                  <button
                    onClick={() => setActiveTab('overdue')}
                    className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Catch Up &rarr;
                  </button>
                </div>
              )}

              <TaskList
                tasks={taskCategories.todayTasks}
                overdueTaskIds={taskCategories.overdueIds}
                emptyTitle="All caught up!"
                emptyDescription="No tasks scheduled for today. Take a rest or preview upcoming days in the 'Upcoming' or 'Overview' tabs."
                emptyIcon="🎉"
                onStart={handleStartTask}
                onComplete={handleCompleteTask}
                onSkip={handleSkipTask}
                onReset={handleResetTask}
              />
            </div>
          )}

          {activeTab === 'upcoming' && (
            <TaskList
              tasks={taskCategories.upcoming}
              overdueTaskIds={taskCategories.overdueIds}
              emptyTitle="No upcoming tasks"
              emptyDescription="There are no future tasks scheduled. If you are catching up, complete today's tasks first."
              emptyIcon="📅"
              onStart={handleStartTask}
              onComplete={handleCompleteTask}
              onSkip={handleSkipTask}
              onReset={handleResetTask}
            />
          )}

          {activeTab === 'overdue' && (
            <TaskList
              tasks={taskCategories.overdue}
              overdueTaskIds={taskCategories.overdueIds}
              emptyTitle="No overdue tasks"
              emptyDescription="Fantastic job! You have no pending tasks from previous days."
              emptyIcon="🎉"
              onStart={handleStartTask}
              onComplete={handleCompleteTask}
              onSkip={handleSkipTask}
              onReset={handleResetTask}
            />
          )}

          {activeTab === 'completed' && (
            <TaskList
              tasks={taskCategories.completed}
              overdueTaskIds={taskCategories.overdueIds}
              emptyTitle="No completed tasks yet"
              emptyDescription="Keep studying! Once you complete tasks, they will appear here as part of your achievements history."
              emptyIcon="🎯"
              onStart={handleStartTask}
              onComplete={handleCompleteTask}
              onSkip={handleSkipTask}
              onReset={handleResetTask}
            />
          )}

          {activeTab === 'skipped' && (
            <TaskList
              tasks={taskCategories.skipped}
              overdueTaskIds={taskCategories.overdueIds}
              emptyTitle="No skipped topics"
              emptyDescription="Bypassed topics are stored here in case you want to restore them to your learning pipeline later."
              emptyIcon="↩️"
              onStart={handleStartTask}
              onComplete={handleCompleteTask}
              onSkip={handleSkipTask}
              onReset={handleResetTask}
            />
          )}

          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="bg-zinc-50 dark:bg-zinc-950/40 p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                <h3 className="text-xs font-bold text-zinc-900 dark:text-white mb-1">
                  💡 Rationale for this Curriculum
                </h3>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {personalizedRationale}
                </p>
              </div>

              <div className="space-y-3">
                {initialPhases.map((phase) => {
                  const expanded = expandedPhases[phase.id] ?? false
                  const phaseTasks = phase.weeks.flatMap((w) => w.tasks.map((t) => t.id))
                  const phaseProgress = calculateProgress(phaseTasks)

                  return (
                    <div
                      key={phase.id}
                      className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900 shadow-sm"
                    >
                      {/* Collapsible Phase Header */}
                      <button
                        onClick={() => togglePhaseExpand(phase.id)}
                        className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-zinc-50/50 dark:hover:bg-zinc-800/20 cursor-pointer"
                      >
                        <div className="flex-1 min-w-0">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded">
                            Phase {phase.position}
                          </span>
                          <h4 className="text-sm font-bold text-zinc-900 dark:text-white mt-1 leading-tight">
                            {phase.title}
                          </h4>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                            {phase.weeks.length} weeks · {phaseProgress.percentage}% complete
                          </span>
                        </div>
                        <span className={`text-zinc-400 transition-transform ${expanded ? 'rotate-180' : ''}`}>
                          ▼
                        </span>
                      </button>

                      {/* Phase Content (Weeks and Tasks) */}
                      {expanded && (
                        <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/30 dark:bg-zinc-900/30 p-4 space-y-4">
                          {phase.weeks.map((week) => {
                            const weekTasks = week.tasks.map((t) => t.id)
                            const weekProgress = calculateProgress(weekTasks)

                            return (
                              <div
                                key={week.id}
                                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                                  <h5 className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                                    Week {week.position}
                                  </h5>
                                  <span className="text-[10px] font-bold text-zinc-400">
                                    {weekProgress.percentage}% Complete
                                  </span>
                                </div>

                                <div className="flex flex-col gap-2">
                                  {week.tasks.map((task) => (
                                    <TaskItem
                                      key={task.id}
                                      task={task}
                                      isOverdue={taskCategories.overdueIds.has(task.id)}
                                      onStart={handleStartTask}
                                      onComplete={handleCompleteTask}
                                      onSkip={handleSkipTask}
                                      onReset={handleResetTask}
                                    />
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
