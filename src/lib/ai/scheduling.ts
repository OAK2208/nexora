/**
 * Deterministic calendar scheduling for roadmap weeks and tasks.
 *
 * The AI decides educational structure. This module decides calendar dates.
 * Scheduling runs at activation time (when user clicks "Start My Journey")
 * so dates are fresh regardless of how long the user waits between
 * generation and activation.
 */

import type { AvailabilityDay } from './types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WeekSchedule {
  /** Database week ID */
  weekId: string
  /** Assigned start date for this week */
  plannedStartDate: string // ISO date YYYY-MM-DD
}

export interface TaskSchedule {
  /** Database task ID */
  taskId: string
  /** Assigned calendar date for this task */
  plannedDate: string // ISO date YYYY-MM-DD
}

interface WeekForScheduling {
  weekId: string
  tasks: TaskForScheduling[]
}

interface TaskForScheduling {
  taskId: string
  estimatedDurationMinutes: number | null
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Get day-of-week (0=Sun..6=Sat) from a Date */
function getDayOfWeek(date: Date): number {
  return date.getDay()
}

/** Format Date to ISO date string YYYY-MM-DD */
function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Advance a date by N days (returns new Date) */
function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

/**
 * Find the next occurrence of any study day on or after the given date.
 * Returns the date and matching availability entry.
 */
function findNextStudyDay(
  from: Date,
  studyDays: AvailabilityDay[],
): { date: Date; availability: AvailabilityDay } {
  const studyDaySet = new Map(studyDays.map((d) => [d.dayOfWeek, d]))

  // Search up to 7 days ahead (guaranteed to find at least one study day)
  for (let offset = 0; offset < 7; offset++) {
    const candidate = addDays(from, offset)
    const dow = getDayOfWeek(candidate)
    const match = studyDaySet.get(dow)
    if (match) {
      return { date: candidate, availability: match }
    }
  }

  // Fallback: should never reach here if availability has ≥1 day
  return { date: from, availability: studyDays[0] }
}

/**
 * Collect all study day dates within a 7-day window starting from startDate.
 */
function getStudyDaysInWeek(
  startDate: Date,
  studyDays: AvailabilityDay[],
): { date: Date; availability: AvailabilityDay }[] {
  const studyDaySet = new Map(studyDays.map((d) => [d.dayOfWeek, d]))
  const result: { date: Date; availability: AvailabilityDay }[] = []

  for (let offset = 0; offset < 7; offset++) {
    const candidate = addDays(startDate, offset)
    const dow = getDayOfWeek(candidate)
    const match = studyDaySet.get(dow)
    if (match) {
      result.push({ date: candidate, availability: match })
    }
  }

  return result
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Compute calendar dates for all weeks and tasks in a roadmap.
 *
 * @param weeks - Weeks in sequential order with their tasks
 * @param availabilityDays - User's learning days with hours per day
 * @param startDate - The date to begin scheduling from (typically tomorrow)
 * @returns Week and task schedule assignments
 */
export function computeSchedule(
  weeks: WeekForScheduling[],
  availabilityDays: AvailabilityDay[],
  startDate: Date,
): { weekSchedules: WeekSchedule[]; taskSchedules: TaskSchedule[] } {
  const weekSchedules: WeekSchedule[] = []
  const taskSchedules: TaskSchedule[] = []

  if (weeks.length === 0 || availabilityDays.length === 0) {
    return { weekSchedules, taskSchedules }
  }

  // Sort availability days by day-of-week for consistent ordering
  const sortedDays = [...availabilityDays].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek,
  )

  let cursor = new Date(startDate)

  for (const week of weeks) {
    // Find the first study day on or after cursor
    const { date: weekStart } = findNextStudyDay(cursor, sortedDays)

    weekSchedules.push({
      weekId: week.weekId,
      plannedStartDate: formatDate(weekStart),
    })

    // Distribute tasks across study days within this week's 7-day window
    const studyDaysThisWeek = getStudyDaysInWeek(weekStart, sortedDays)

    if (studyDaysThisWeek.length > 0 && week.tasks.length > 0) {
      let dayIndex = 0
      let minutesUsedToday = 0

      for (const task of week.tasks) {
        const taskDuration = task.estimatedDurationMinutes ?? 30
        let currentDay = studyDaysThisWeek[dayIndex]
        let maxMinutes = currentDay.availability.hoursAvailable * 60

        // If we have already scheduled some tasks today, and adding this task 
        // would exceed the day's capacity, and we have more study days available,
        // move to the next study day.
        if (
          minutesUsedToday > 0 &&
          minutesUsedToday + taskDuration > maxMinutes &&
          dayIndex < studyDaysThisWeek.length - 1
        ) {
          dayIndex++
          minutesUsedToday = 0
          currentDay = studyDaysThisWeek[dayIndex]
          maxMinutes = currentDay.availability.hoursAvailable * 60
        }

        taskSchedules.push({
          taskId: task.taskId,
          plannedDate: formatDate(currentDay.date),
        })

        minutesUsedToday += taskDuration
      }
    }

    // Advance cursor by 7 days for the next week
    cursor = addDays(weekStart, 7)
  }

  return { weekSchedules, taskSchedules }
}
