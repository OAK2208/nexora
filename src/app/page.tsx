import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'

export default async function HomePage() {
  const supabase = await createClient()
  const { destination } = await resolveUserDestination(supabase)
  redirect(destination)
}
