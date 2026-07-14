import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function HomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('onboarding_status')
      .eq('id', user.id)
      .single()

    if (profileError) {
      console.error('Error fetching user profile onboarding status on home page:', profileError)
      throw new Error('Unable to retrieve your onboarding status at this time. Please try again.')
    }

    if (profile?.onboarding_status === 'completed') {
      redirect('/today')
    } else {
      redirect('/onboarding')
    }
  } else {
    redirect('/login')
  }
}
