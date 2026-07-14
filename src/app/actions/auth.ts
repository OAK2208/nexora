'use server'

import { createClient } from '@/lib/supabase/server'
import { ensureUserProfile } from '@/lib/supabase/profile'
import { redirect } from 'next/navigation'

interface AuthState {
  error?: string;
  success?: boolean;
  message?: string;
}

export async function loginAction(prevState: AuthState | null, formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Email and password are required.' }
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return { error: 'Please enter a valid email address.' }
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    // Avoid exposing internal details, but return readable message
    if (error.status === 400) {
      return { error: 'Invalid login credentials.' }
    }
    return { error: error.message || 'An error occurred during login.' }
  }

  let profile;
  try {
    // Ensure profile is provisioned upon successful login
    await ensureUserProfile(supabase)

    // Retrieve authenticated user
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) {
      return { error: 'Failed to retrieve authenticated user. Please try again.' }
    }

    const { data: userProfile, error: profileFetchError } = await supabase
      .from('user_profiles')
      .select('onboarding_status')
      .eq('id', authUser.id)
      .single()

    if (profileFetchError || !userProfile) {
      console.error('Failed to fetch user profile onboarding status:', profileFetchError)
      return { error: 'Failed to verify onboarding status. Please try again.' }
    }
    profile = userProfile
  } catch (err) {
    console.error('Failed to provision user profile:', err)
    return { error: 'Failed to initialize your user profile. Please try again.' }
  }

  if (profile.onboarding_status === 'completed') {
    redirect('/today')
  } else {
    redirect('/onboarding')
  }
}

export async function signUpAction(prevState: AuthState | null, formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  if (!email || !password || !confirmPassword) {
    return { error: 'All fields are required.' }
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return { error: 'Please enter a valid email address.' }
  }

  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' }
  }

  if (password !== confirmPassword) {
    return { error: 'Passwords do not match.' }
  }

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) {
    return { error: error.message || 'An error occurred during sign up.' }
  }

  // If a session is immediately available (meaning email confirmation is disabled)
  if (data?.session) {
    try {
      await ensureUserProfile(supabase)
    } catch (err) {
      console.error('Failed to provision user profile:', err)
      return { error: 'Failed to initialize your user profile. Please try again.' }
    }
    // New users are incomplete by default, redirect to /onboarding
    redirect('/onboarding')
  }

  // If session is NOT available, it means email confirmation is required in Supabase config
  return {
    success: true,
    message: 'Registration successful! Please check your email to confirm your account.',
  }
}

export async function logoutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
