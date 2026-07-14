'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

interface ActionResponse {
  error?: string
  success?: boolean
}

const ALLOWED_STATUSES = ['student', 'career_pivot', 'self_taught', 'early_career', 'other'] as const;
const ALLOWED_EXPERIENCE_LEVELS = ['no_experience', 'beginner', 'intermediate', 'advanced'] as const;
const ALLOWED_PROFICIENCIES = ['no_experience', 'beginner', 'intermediate', 'advanced'] as const;
const ALLOWED_CAREER_TRACKS = [
  'Frontend Development',
  'Backend Development',
  'Full-Stack Development',
  'Java Development',
  'AI / Machine Learning',
  'Data Analysis',
] as const;

// Helper to validate and get authenticated user
async function getAuthUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error('UNAUTHORIZED')
  }
  return { supabase, user }
}

// Map internal errors to user-friendly messages without leaking SQL details
function handleActionError(err: unknown, defaultMessage = 'An unexpected error occurred.'): { error: string } {
  console.error('Action error context:', err)
  if (err instanceof Error) {
    if (err.message === 'UNAUTHORIZED') {
      return { error: 'Your session has expired. Please sign in again.' }
    }
  }
  return { error: defaultMessage }
}

export async function saveStep1Action(
  _prevState: ActionResponse | null,
  formData: { displayName: string; currentStatus: string }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { displayName, currentStatus } = formData

    const trimmedStatus = currentStatus?.trim()
    if (!trimmedStatus || !ALLOWED_STATUSES.includes(trimmedStatus as typeof ALLOWED_STATUSES[number])) {
      return { error: 'Invalid profile status selected.' }
    }

    const trimmedName = displayName?.trim()
    if (trimmedName && trimmedName.length > 100) {
      return { error: 'Display name is too long (maximum 100 characters).' }
    }

    const { error } = await supabase
      .from('user_profiles')
      .update({
        display_name: trimmedName || null,
        current_status: trimmedStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)

    if (error) {
      console.error('saveStep1Action DB error:', error)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function saveStep2Action(
  _prevState: ActionResponse | null,
  formData: { careerTrack: string }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { careerTrack } = formData

    const trimmedTrack = careerTrack?.trim()
    if (!trimmedTrack || !ALLOWED_CAREER_TRACKS.includes(trimmedTrack as typeof ALLOWED_CAREER_TRACKS[number])) {
      return { error: 'Invalid career track selected.' }
    }

    // Query draft goals deterministically (most recent first)
    const { data: draftGoals, error: fetchError } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'draft')
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (fetchError) {
      console.error('saveStep2Action fetch error:', fetchError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    const existingGoal = draftGoals && draftGoals.length > 0 ? draftGoals[0] : null

    if (existingGoal) {
      const { error: updateError } = await supabase
        .from('goals')
        .update({
          career_track: trimmedTrack,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingGoal.id)

      if (updateError) {
        console.error('saveStep2Action update error:', updateError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    } else {
      const { error: insertError } = await supabase
        .from('goals')
        .insert({
          user_id: user.id,
          career_track: trimmedTrack,
          status: 'draft',
          user_priority: 'medium',
        })

      if (insertError) {
        console.error('saveStep2Action insert error:', insertError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function saveStep3Action(
  _prevState: ActionResponse | null,
  formData: { skills: { name: string; proficiency: string }[] }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { skills } = formData

    if (!Array.isArray(skills)) {
      return { error: 'Malformed skills payload.' }
    }

    // Validate and clean incoming skills
    const cleanedIncomingSkills: { name: string; proficiency: 'no_experience' | 'beginner' | 'intermediate' | 'advanced' }[] = []
    const seenNames = new Set<string>()

    for (const skillItem of skills) {
      if (!skillItem || typeof skillItem.name !== 'string') {
        return { error: 'Malformed skill item.' }
      }
      const cleanName = skillItem.name.trim()
      if (!cleanName) continue
      if (cleanName.length > 50) {
        return { error: `Skill name "${cleanName}" is too long (maximum 50 characters).` }
      }
      if (!ALLOWED_PROFICIENCIES.includes(skillItem.proficiency as typeof ALLOWED_PROFICIENCIES[number])) {
        return { error: `Invalid proficiency level for skill "${cleanName}".` }
      }

      const lowerName = cleanName.toLowerCase()
      if (seenNames.has(lowerName)) {
        continue // Deduplicate case-insensitively
      }
      seenNames.add(lowerName)
      cleanedIncomingSkills.push({
        name: cleanName,
        proficiency: skillItem.proficiency as typeof ALLOWED_PROFICIENCIES[number],
      })
    }

    // Step 1: Resolve/create all required global skill IDs
    const skillIdMap = new Map<string, string>()

    for (const skillItem of cleanedIncomingSkills) {
      const { data: foundSkills, error: skillsFetchError } = await supabase
        .from('skills')
        .select('id')
        .ilike('skill_name', skillItem.name)
        .limit(1)

      if (skillsFetchError) {
        console.error('saveStep3Action skills query error:', skillsFetchError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }

      if (foundSkills && foundSkills.length > 0) {
        skillIdMap.set(skillItem.name.toLowerCase(), foundSkills[0].id)
      } else {
        // Create custom skill
        const { data: newSkill, error: insertSkillError } = await supabase
          .from('skills')
          .insert({
            skill_name: skillItem.name,
            is_canonical: false,
            created_by_user_id: user.id
          })
          .select('id')
          .single()

        if (insertSkillError) {
          console.error('saveStep3Action insert custom skill error:', insertSkillError)
          return { error: 'An error occurred while saving your progress. Please try again.' }
        }
        skillIdMap.set(skillItem.name.toLowerCase(), newSkill.id)
      }
    }

    // Step 2: Fetch existing user_skills
    const { data: existingUserSkills, error: userSkillsFetchError } = await supabase
      .from('user_skills')
      .select('id, skill_id, proficiency_level')
      .eq('user_id', user.id)

    if (userSkillsFetchError) {
      console.error('saveStep3Action fetch user_skills error:', userSkillsFetchError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    // Step 3: Map incoming skills to resolved target states
    const targetSkills = cleanedIncomingSkills.map((s) => ({
      skill_id: skillIdMap.get(s.name.toLowerCase())!,
      proficiency_level: s.proficiency,
    }))

    // Step 4: Reconcile differences
    const toInsert: { user_id: string; skill_id: string; proficiency_level: string }[] = []
    const toUpdate: { id: string; proficiency_level: string }[] = []
    const toDeleteIds: string[] = []

    const processedSkillIds = new Set<string>()

    for (const dbSkill of existingUserSkills || []) {
      const incomingMatch = targetSkills.find((ts) => ts.skill_id === dbSkill.skill_id)
      if (incomingMatch) {
        processedSkillIds.add(dbSkill.skill_id)
        if (dbSkill.proficiency_level !== incomingMatch.proficiency_level) {
          toUpdate.push({
            id: dbSkill.id,
            proficiency_level: incomingMatch.proficiency_level,
          })
        }
      } else {
        toDeleteIds.push(dbSkill.id)
      }
    }

    for (const targetSkill of targetSkills) {
      if (!processedSkillIds.has(targetSkill.skill_id)) {
        toInsert.push({
          user_id: user.id,
          skill_id: targetSkill.skill_id,
          proficiency_level: targetSkill.proficiency_level,
        })
      }
    }

    // Step 5: Write operations sequentially (Safe Ordering)
    // NOTE: Without transactional rollback support in the client schema,
    // if any step fails midway, a partial-write state can occur.
    for (const item of toUpdate) {
      const { error: updateError } = await supabase
        .from('user_skills')
        .update({ proficiency_level: item.proficiency_level })
        .eq('id', item.id)

      if (updateError) {
        console.error('saveStep3Action db update error:', updateError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    }

    if (toInsert.length > 0) {
      const { error: insertError } = await supabase
        .from('user_skills')
        .insert(toInsert)

      if (insertError) {
        console.error('saveStep3Action db insert error:', insertError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    }

    if (toDeleteIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('user_skills')
        .delete()
        .in('id', toDeleteIds)

      if (deleteError) {
        console.error('saveStep3Action db delete error:', deleteError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function saveStep4Action(
  _prevState: ActionResponse | null,
  formData: { experienceLevel: string }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { experienceLevel } = formData

    const trimmedExp = experienceLevel?.trim()
    if (!trimmedExp || !ALLOWED_EXPERIENCE_LEVELS.includes(trimmedExp as typeof ALLOWED_EXPERIENCE_LEVELS[number])) {
      return { error: 'Invalid experience level selected.' }
    }

    const { error } = await supabase
      .from('user_profiles')
      .update({
        general_experience_level: trimmedExp,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)

    if (error) {
      console.error('saveStep4Action error:', error)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function saveStep5Action(
  _prevState: ActionResponse | null,
  formData: { availability: { day_of_week: number; hours_available: number }[] }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { availability } = formData

    if (!Array.isArray(availability) || availability.length === 0) {
      return { error: 'Please select at least one learning day.' }
    }

    const seenDays = new Set<number>()
    let totalWeeklyHours = 0
    const cleanedAvailability: { day_of_week: number; hours_available: number }[] = []

    for (const item of availability) {
      if (item === null || typeof item !== 'object') {
        return { error: 'Malformed availability list.' }
      }
      const day = Number(item.day_of_week)
      const hours = Number(item.hours_available)

      if (isNaN(day) || !Number.isInteger(day) || day < 0 || day > 6) {
        return { error: 'Invalid day of week.' }
      }
      if (isNaN(hours) || !isFinite(hours) || hours <= 0 || hours > 24) {
        return { error: 'Daily availability must be a positive number up to 24 hours.' }
      }
      if (seenDays.has(day)) {
        return { error: 'Duplicate availability entries detected for the same day.' }
      }
      seenDays.add(day)
      const roundedHours = parseFloat(hours.toFixed(2))
      cleanedAvailability.push({ day_of_week: day, hours_available: roundedHours })
      totalWeeklyHours += roundedHours
    }

    // Query authoritative draft goal deterministically
    const { data: draftGoals, error: goalFetchError } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'draft')
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (goalFetchError) {
      console.error('saveStep5Action goal fetch error:', goalFetchError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    const draftGoal = draftGoals && draftGoals.length > 0 ? draftGoals[0] : null
    if (!draftGoal) {
      return { error: 'No active goal track selected. Please complete Step 2 (Your Goal) first.' }
    }

    // Step 1: Query existing availability rows
    const { data: existingAvail, error: fetchAvailError } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, id')
      .eq('user_id', user.id)

    if (fetchAvailError) {
      console.error('saveStep5Action fetch existing availability error:', fetchAvailError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    // Step 2: Upsert current selected days
    const rowsToUpsert = cleanedAvailability.map(item => ({
      user_id: user.id,
      day_of_week: item.day_of_week,
      hours_available: item.hours_available,
    }))

    const { error: upsertError } = await supabase
      .from('learning_availability_days')
      .upsert(rowsToUpsert, { onConflict: 'user_id,day_of_week' })

    if (upsertError) {
      console.error('saveStep5Action upsert error:', upsertError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    // Step 3: Delete days no longer selected (safe ordering after upsert)
    const selectedDaysSet = new Set(cleanedAvailability.map(c => c.day_of_week))
    const idsToDelete = (existingAvail || [])
      .filter(avail => !selectedDaysSet.has(avail.day_of_week))
      .map(avail => avail.id)

    if (idsToDelete.length > 0) {
      const { error: deleteError } = await supabase
        .from('learning_availability_days')
        .delete()
        .in('id', idsToDelete)

      if (deleteError) {
        console.error('saveStep5Action delete unselected days error:', deleteError)
        return { error: 'An error occurred while saving your progress. Please try again.' }
      }
    }

    // Step 4: Upsert goal time allocation
    const allocatedMinutes = Math.round(totalWeeklyHours * 60)
    const { error: allocUpsertError } = await supabase
      .from('goal_time_allocations')
      .upsert({
        goal_id: draftGoal.id,
        allocated_weekly_minutes: allocatedMinutes,
      })

    if (allocUpsertError) {
      console.error('saveStep5Action allocation upsert error:', allocUpsertError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function saveStep6Action(
  _prevState: ActionResponse | null,
  formData: { targetDeadline: string | null }
): Promise<ActionResponse> {
  try {
    const { supabase, user } = await getAuthUser()
    const { targetDeadline } = formData

    let parsedDeadline: string | null = null

    if (targetDeadline) {
      const trimmedDeadline = targetDeadline.trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDeadline)) {
        return { error: 'Invalid deadline format. Use YYYY-MM-DD.' }
      }
      const parts = trimmedDeadline.split('-')
      const year = parseInt(parts[0], 10)
      const month = parseInt(parts[1], 10) - 1
      const day = parseInt(parts[2], 10)
      const deadlineDate = new Date(year, month, day)

      if (
        deadlineDate.getFullYear() !== year ||
        deadlineDate.getMonth() !== month ||
        deadlineDate.getDate() !== day
      ) {
        return { error: 'Invalid calendar date.' }
      }

      const today = new Date()
      today.setHours(0, 0, 0, 0)
      deadlineDate.setHours(0, 0, 0, 0)

      if (deadlineDate <= today) {
        return { error: 'Please select a future date.' }
      }
      parsedDeadline = trimmedDeadline
    }

    // Query authoritative draft goal deterministically
    const { data: draftGoals, error: goalFetchError } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'draft')
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (goalFetchError) {
      console.error('saveStep6Action goal fetch error:', goalFetchError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    const draftGoal = draftGoals && draftGoals.length > 0 ? draftGoals[0] : null

    if (!draftGoal) {
      return { error: 'No active goal track selected. Please complete Step 2 (Your Goal) first.' }
    }

    const { error: updateError } = await supabase
      .from('goals')
      .update({
        target_deadline: parsedDeadline,
        updated_at: new Date().toISOString(),
      })
      .eq('id', draftGoal.id)

    if (updateError) {
      console.error('saveStep6Action update error:', updateError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred while saving your progress. Please try again.')
  }
}

export async function submitOnboardingAction(
  _prevState: ActionResponse | null
): Promise<ActionResponse> {
  void _prevState
  try {
    const { supabase, user } = await getAuthUser()

    // 1. Fetch profile and validate
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('current_status, general_experience_level')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return { error: 'Failed to load profile details. Please complete step 1.' }
    }

    if (!profile.current_status || !ALLOWED_STATUSES.includes(profile.current_status as typeof ALLOWED_STATUSES[number])) {
      return { error: 'Invalid or missing profile status. Please complete step 1.' }
    }

    if (!profile.general_experience_level || !ALLOWED_EXPERIENCE_LEVELS.includes(profile.general_experience_level as typeof ALLOWED_EXPERIENCE_LEVELS[number])) {
      return { error: 'Invalid or missing experience level. Please complete step 4.' }
    }

    // 2. Fetch draft goals deterministically
    const { data: draftGoals, error: goalError } = await supabase
      .from('goals')
      .select('id, career_track, target_deadline')
      .eq('user_id', user.id)
      .eq('status', 'draft')
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (goalError) {
      console.error('submitOnboardingAction goal query error:', goalError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    const draftGoal = draftGoals && draftGoals.length > 0 ? draftGoals[0] : null

    if (!draftGoal) {
      return { error: 'No active career track selected. Please complete step 2.' }
    }

    if (!draftGoal.career_track || !ALLOWED_CAREER_TRACKS.includes(draftGoal.career_track as typeof ALLOWED_CAREER_TRACKS[number])) {
      return { error: 'Invalid or missing career track. Please complete step 2.' }
    }

    // 3. Fetch availability and validate
    const { data: availability, error: availError } = await supabase
      .from('learning_availability_days')
      .select('day_of_week, hours_available')
      .eq('user_id', user.id)

    if (availError || !availability || availability.length === 0) {
      return { error: 'Please specify your study schedule. Select at least one learning day in step 5.' }
    }

    const seenDays = new Set<number>()
    let totalWeeklyHours = 0

    for (const item of availability) {
      const day = Number(item.day_of_week)
      const hours = Number(item.hours_available)

      if (isNaN(day) || !Number.isInteger(day) || day < 0 || day > 6) {
        return { error: 'Saved availability contains an invalid day.' }
      }
      if (isNaN(hours) || hours <= 0 || hours > 24) {
        return { error: 'Saved availability contains invalid hours.' }
      }
      if (seenDays.has(day)) {
        return { error: 'Saved availability contains duplicate day entries.' }
      }
      seenDays.add(day)
      totalWeeklyHours += hours
    }

    // 4. Fetch and validate goal time allocations
    const { data: allocation, error: allocError } = await supabase
      .from('goal_time_allocations')
      .select('allocated_weekly_minutes')
      .eq('goal_id', draftGoal.id)
      .maybeSingle()

    if (allocError) {
      console.error('submitOnboardingAction allocation error:', allocError)
      return { error: 'An error occurred while saving your progress. Please try again.' }
    }

    if (!allocation || allocation.allocated_weekly_minutes <= 0) {
      return { error: 'Goal time allocation is missing. Please save your schedule in step 5.' }
    }

    const expectedMinutes = Math.round(totalWeeklyHours * 60)
    if (allocation.allocated_weekly_minutes !== expectedMinutes) {
      return { error: 'Allocated minutes do not match availability total. Please re-save your schedule.' }
    }

    // 5. Validate target deadline is in the future
    if (draftGoal.target_deadline) {
      const deadlineDate = new Date(draftGoal.target_deadline)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      deadlineDate.setHours(0, 0, 0, 0)

      if (deadlineDate <= today) {
        return { error: 'Your target deadline is in the past. Please update it in step 6.' }
      }
    }

    // 6. Final write: Mark profile as completed
    const { error: updateProfileError } = await supabase
      .from('user_profiles')
      .update({
        onboarding_status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)

    if (updateProfileError) {
      console.error('submitOnboardingAction final profile update error:', updateProfileError)
      return { error: 'We could not complete your onboarding. Your saved progress is still available.' }
    }

    revalidatePath('/')
    revalidatePath('/today')
    revalidatePath('/onboarding')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'An error occurred during final submission. Please try again.')
  }
}
