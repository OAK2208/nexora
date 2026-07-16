'use server'

import { createClient } from '@/lib/supabase/server'
import { ensureUserProfile } from '@/lib/supabase/profile'
import { resolveUserDestination } from '@/lib/routing/resolve-destination'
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

  try {
    // Ensure profile is provisioned upon successful login
    await ensureUserProfile(supabase)
  } catch (err) {
    console.error('Failed to provision user profile:', err)
    return { error: 'Failed to initialize your user profile. Please try again.' }
  }

  // Use centralized routing resolver for correct post-login destination
  const { destination } = await resolveUserDestination(supabase)
  redirect(destination)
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
