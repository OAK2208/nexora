/**
 * Centralized routing state resolver for authenticated users.
 *
 * Determines the correct destination based on onboarding status,
 * goal lifecycle, and roadmap version state. Used by pages and
 * server actions to avoid duplicating routing logic.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type UserDestination =
  | '/login'
  | '/onboarding'
  | '/generating'
  | '/roadmap/preview'
  | '/today'

export interface DestinationResult {
  destination: UserDestination
  userId: string | null
  /** The authoritative goal ID (draft or active), if found */
  goalId: string | null
  /** The roadmap version status for the authoritative goal, if any */
  versionStatus: string | null
}

/**
 * Resolve the correct application destination for the current session.
 *
 * Query chain:
 * 1. Auth check
 * 2. Onboarding status
 * 3. Authoritative goal (active first, then draft)
 * 4. Roadmap + latest version status
 */
export async function resolveUserDestination(
  supabase: SupabaseClient,
): Promise<DestinationResult> {
  // 1. Auth check
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { destination: '/login', userId: null, goalId: null, versionStatus: null }
  }

  // 2. Profile + onboarding status
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('onboarding_status')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    // If profile doesn't exist yet (race condition), treat as incomplete
    return { destination: '/onboarding', userId: user.id, goalId: null, versionStatus: null }
  }

  if (profile.onboarding_status !== 'completed') {
    return { destination: '/onboarding', userId: user.id, goalId: null, versionStatus: null }
  }

  // 3. Find authoritative goal — try active first, then draft
  const { data: goals, error: goalError } = await supabase
    .from('goals')
    .select('id, status')
    .eq('user_id', user.id)
    .in('status', ['active', 'draft'])
    .order('updated_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (goalError || !goals || goals.length === 0) {
    // Onboarding completed but no goal — send to onboarding to create one (prevents generating softlock)
    return { destination: '/onboarding', userId: user.id, goalId: null, versionStatus: null }
  }

  // Prefer active goals over draft goals
  const activeGoal = goals.find((g) => g.status === 'active')
  const goal = activeGoal || goals[0]

  // 4. Check roadmap + version state
  const { data: roadmap } = await supabase
    .from('roadmaps')
    .select('id')
    .eq('goal_id', goal.id)
    .single()

  if (!roadmap) {
    return { destination: '/generating', userId: user.id, goalId: goal.id, versionStatus: null }
  }

  // Get the latest non-terminal version
  const { data: versions } = await supabase
    .from('roadmap_versions')
    .select('status')
    .eq('roadmap_id', roadmap.id)
    .in('status', ['current', 'ready', 'generating', 'failed'])
    .order('version_number', { ascending: false })
    .limit(5)

  if (!versions || versions.length === 0) {
    return { destination: '/generating', userId: user.id, goalId: goal.id, versionStatus: null }
  }

  // Determine destination based on the latest version status
  const latestVersion = versions[0]
  switch (latestVersion.status) {
    case 'current':
      return { destination: '/today', userId: user.id, goalId: goal.id, versionStatus: 'current' }
    case 'ready':
      return { destination: '/roadmap/preview', userId: user.id, goalId: goal.id, versionStatus: 'ready' }
    case 'generating':
      return { destination: '/generating', userId: user.id, goalId: goal.id, versionStatus: 'generating' }
    case 'failed':
      return { destination: '/generating', userId: user.id, goalId: goal.id, versionStatus: 'failed' }
  }

  return { destination: '/generating', userId: user.id, goalId: goal.id, versionStatus: null }
}
