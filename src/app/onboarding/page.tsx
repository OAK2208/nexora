import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
import OnboardingWizard from '@/components/OnboardingWizard'

export const dynamic = 'force-dynamic'

export default async function OnboardingPage() {
  const supabase = await createClient()

  // 1. Fetch authenticated user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    redirect('/login')
  }

  // 2. Fetch user profile
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('display_name, current_status, general_experience_level, onboarding_status')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Error fetching user profile in onboarding:', profileError)
    throw new Error('Unable to retrieve your onboarding profile at this time. Please try again.')
  }

  // If already completed, resolve correct destination via centralized router
  if (profile?.onboarding_status === 'completed') {
    const { destination } = await resolveUserDestination(supabase)
    if (destination !== '/onboarding') {
      redirect(destination)
    }
  }

  // 3. Fetch draft goals deterministically (most recent first)
  const { data: draftGoals, error: goalError } = await supabase
    .from('goals')
    .select('id, career_track, target_deadline')
    .eq('user_id', user.id)
    .eq('status', 'draft')
    .order('updated_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (goalError) {
    console.error('Error fetching draft goals in onboarding:', goalError)
    throw new Error('Unable to retrieve your career goals. Please try again.')
  }

  const draftGoal = draftGoals && draftGoals.length > 0 ? draftGoals[0] : null

  // 4. Fetch user skills
  const { data: userSkillsRaw, error: skillsError } = await supabase
    .from('user_skills')
    .select('proficiency_level, skills(skill_name)')
    .eq('user_id', user.id)

  if (skillsError) {
    console.error('Error fetching user skills in onboarding:', skillsError)
    throw new Error('Unable to retrieve your technical skills. Please try again.')
  }

  const skills = ((userSkillsRaw || []) as unknown as {
    proficiency_level: string
    skills: { skill_name: string } | null
  }[]).map((us) => ({
    name: us.skills?.skill_name || 'Unknown',
    proficiency: us.proficiency_level as 'no_experience' | 'beginner' | 'intermediate' | 'advanced',
  }))

  // 5. Fetch user availability
  const { data: availability, error: availError } = await supabase
    .from('learning_availability_days')
    .select('day_of_week, hours_available')
    .eq('user_id', user.id)

  if (availError) {
    console.error('Error fetching availability in onboarding:', availError)
    throw new Error('Unable to retrieve your learning schedule. Please try again.')
  }

  // 6. Fetch canonical skills for autocompletion (Optional / Non-critical query)
  let canonicalSkills: { id: string; skill_name: string }[] = []
  const { data: canonicalSkillsRaw, error: canonicalSkillsError } = await supabase
    .from('skills')
    .select('id, skill_name')
    .eq('is_canonical', true)
    .limit(100)

  if (canonicalSkillsError) {
    console.warn('Non-fatal warning fetching canonical skills in onboarding:', canonicalSkillsError)
    // Fall back to empty array gracefully to prevent page crash
    canonicalSkills = []
  } else {
    canonicalSkills = ((canonicalSkillsRaw || []) as unknown as {
      id: string
      skill_name: string
    }[]).map((s) => ({
      id: s.id,
      skill_name: s.skill_name,
    }))
  }

  // 7. Derive the initial step to resume
  let derivedStep = 1
  if (profile?.current_status) {
    derivedStep = 2
    if (draftGoal?.career_track) {
      derivedStep = 3 // Since skills are optional, resume at Step 3 (Technical Skills)
      if (profile?.general_experience_level) {
        if (availability && availability.length > 0) {
          derivedStep = 7 // Both availability and experience are calibrated. Jump to Review.
        } else {
          derivedStep = 5 // Availability is missing. Go to Step 5.
        }
      }
    }
  }

  const initialData = {
    profile: {
      displayName: profile?.display_name || '',
      currentStatus: profile?.current_status || null,
      generalExperienceLevel: profile?.general_experience_level || null,
    },
    draftGoal: {
      careerTrack: draftGoal?.career_track || '',
      targetDeadline: draftGoal?.target_deadline || null,
    },
    skills: skills,
    availability: ((availability || []) as unknown as {
      day_of_week: number
      hours_available: number
    }[]).map((a) => ({
      day_of_week: Number(a.day_of_week),
      hours_available: Number(a.hours_available),
    })),
    canonicalSkills,
  }

  return (
    <div className="flex-1 bg-zinc-50 dark:bg-zinc-950 flex flex-col justify-between">
      <OnboardingWizard initialStep={derivedStep} initialData={initialData} />
    </div>
  )
}
