'use client'

import React, { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { logoutAction } from '@/app/actions/auth'

interface DashboardHeaderProps {
  careerTrack: string
  estimatedTotalWeeks: number
}

export default function DashboardHeader({ careerTrack, estimatedTotalWeeks }: DashboardHeaderProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction()
      router.push('/login')
      router.refresh()
    })
  }

  // Get local formatted date string
  const currentDayFormatted = React.useMemo(() => {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }, [])

  // Dynamic greeting based on current local time
  const greeting = React.useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }, [])

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
            Nexora
          </span>
          <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full">
            Beta
          </span>
        </div>
        <h1 className="text-lg font-bold text-zinc-900 dark:text-white leading-tight">
          {greeting}! Ready to study?
        </h1>
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          🎯 {careerTrack} ({estimatedTotalWeeks} Weeks) · {currentDayFormatted}
        </p>
      </div>

      <button
        onClick={handleLogout}
        disabled={isPending}
        className="text-xs font-semibold px-4 py-2 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-700 shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
      >
        {isPending && <span className="h-3 w-3 border border-zinc-500 border-t-transparent rounded-full animate-spin" />}
        <span>Log out</span>
      </button>
    </div>
  )
}
