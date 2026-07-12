import React from 'react'
import { createClient } from '@/lib/supabase/server'
import { ensureUserProfile } from '@/lib/supabase/profile'
import { logoutAction } from '@/app/actions/auth'

import { redirect } from 'next/navigation'

export default async function TodayPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Make sure the profile is provisioned on load as a fallback.
  // Allow any error to propagate to Next.js error handling.
  await ensureUserProfile(supabase)

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-xl border border-zinc-200 shadow-sm dark:bg-zinc-900 dark:border-zinc-800">
        <div className="space-y-2">
          <span className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Nexora
          </span>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Welcome to Nexora
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            You have successfully authenticated!
          </p>
        </div>

        <div className="rounded-lg bg-zinc-50 p-4 border border-zinc-100 dark:bg-zinc-800/50 dark:border-zinc-700/50 space-y-3">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Authenticated Account
            </span>
            <span className="text-sm font-medium text-zinc-900 dark:text-white break-all">
              {user?.email || 'N/A'}
            </span>
          </div>
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Status
            </span>
            <span className="text-sm font-medium text-zinc-900 dark:text-white">
              Profile Provisioned & Active
            </span>
          </div>
        </div>

        <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed border-t border-zinc-200 pt-4 dark:border-zinc-800">
          Note: This is a placeholder `/today` proof route for Phase 5. The full personalized dashboard experience including onboarding redirects, tasks tracking, and mentor integration will be built in the next development phases.
        </div>

        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          >
            Log out
          </button>
        </form>
      </div>
    </div>
  )
}
