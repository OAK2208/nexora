import { SupabaseClient } from '@supabase/supabase-js'

export async function ensureUserProfile(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return
  }

  // 1. Check if the profile already exists
  const { data: profile, error: fetchError } = await supabase
    .from('user_profiles')
    .select('id')
    .eq('id', user.id)
    .single()

  if (fetchError && fetchError.code !== 'PGRST116') {
    // PGRST116 is "no rows returned", which is expected if the profile doesn't exist
    console.error('Error fetching user profile:', fetchError)
    throw new Error('An unexpected error occurred while fetching user profile.')
  }

  // 2. If it does not exist, insert a minimal profile row
  if (!profile) {
    const { error: insertError } = await supabase
      .from('user_profiles')
      .insert({ id: user.id })

    if (insertError) {
      // If code is 23505 (unique violation), it means it was inserted concurrently, which is safe.
      if (insertError.code !== '23505') {
        console.error('Error creating user profile:', insertError)
        throw new Error('Failed to initialize user profile.')
      }
    }
  }
}
