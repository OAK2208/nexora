import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ensureUserProfile } from '@/lib/supabase/profile'
import { logoutAction } from '@/app/actions/auth'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  const supabase = await createClient()

  // 1. Fetch authenticated user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    redirect('/login')
  }

  // Fallback profile provisioning
  await ensureUserProfile(supabase)

  // 2. Fetch user profile
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('onboarding_status')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Error fetching profile on today page:', profileError)
    throw new Error('Unable to retrieve your onboarding status at this time. Please try again.')
  }

  // Redirect to onboarding if incomplete
  if (profile?.onboarding_status === 'incomplete') {
    redirect('/onboarding')
  }

  return (
    <div className="flex-grow flex items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-white p-8 rounded-2xl border border-zinc-200 shadow-sm dark:bg-zinc-900 dark:border-zinc-800 text-center">
        <div className="space-y-2">
          <span className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
            Nexora
          </span>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Onboarding Complete!
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Your profile and availability configurations have been successfully saved.
          </p>
        </div>

        <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-6 dark:bg-indigo-950/20 dark:border-indigo-900/50">
          <h2 className="text-sm font-bold text-indigo-900 dark:text-indigo-200 mb-1">
            Personalized Roadmap Coming Soon
          </h2>
          <p className="text-xs text-indigo-700/90 dark:text-indigo-300/90 leading-normal">
            Personalized roadmap generation is scheduled for the next development phase. Once active, your weekly lessons, practice tasks, milestones, and projects will be available right here.
          </p>
        </div>

        <form action={logoutAction} className="pt-2">
          <button
            type="submit"
            className="flex w-full justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
          >
            Log out
          </button>
        </form>
      </div>
    </div>
  )
}
