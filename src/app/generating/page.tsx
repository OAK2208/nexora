import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
import GeneratingView from '@/components/GeneratingView'

export const dynamic = 'force-dynamic'

export default async function GeneratingPage() {
  const supabase = await createClient()
  const { destination, versionStatus } = await resolveUserDestination(supabase)

  // Redirect if the user doesn't belong on this page
  if (destination !== '/generating') {
    redirect(destination)
  }

  // Determine the initial state for the client component
  // 'failed' means the user can retry; null or 'generating' means auto-trigger
  const initialState: 'idle' | 'failed' = versionStatus === 'failed' ? 'failed' : 'idle'

  return (
    <div className="flex-grow flex items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8">
      <GeneratingView initialState={initialState} />
    </div>
  )
}
