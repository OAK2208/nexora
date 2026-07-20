'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

interface ActionResponse {
  error?: string
  success?: boolean
}

/**
 * Validate task state transitions based on the transition rules matrix:
 * - not_started -> in_progress, completed, skipped
 * - in_progress -> completed, skipped, not_started
 * - completed -> not_started
 * - skipped -> not_started
 */
function validateTaskTransition(currentStatus: string, nextStatus: string): boolean {
  const allowedTransitions: Record<string, string[]> = {
    not_started: ['in_progress', 'completed', 'skipped'],
    in_progress: ['completed', 'skipped', 'not_started'],
    completed: ['not_started'],
    skipped: ['not_started'],
  }

  return allowedTransitions[currentStatus]?.includes(nextStatus) ?? false
}

/**
 * Get authenticated user and supabase client, or throw UNAUTHORIZED error
 */
async function getAuthenticatedUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error('UNAUTHORIZED')
  }
  return { supabase, user }
}

function handleActionError(err: unknown, defaultMessage: string): ActionResponse {
  console.error('[task-action-error]:', err)
  if (err instanceof Error && err.message === 'UNAUTHORIZED') {
    return { error: 'Your session has expired. Please sign in again.' }
  }
  return { error: defaultMessage }
}

/**
 * Transition a task status to 'in_progress'
 */
export async function startTaskAction(taskId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthenticatedUser()

    // 1. Fetch current status of task (RLS handles read permissions)
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('status')
      .eq('id', taskId)
      .single()

    if (fetchError || !task) {
      return { error: 'Task not found or access denied.' }
    }

    // 2. Validate transition
    if (!validateTaskTransition(task.status, 'in_progress')) {
      return { error: `Cannot transition task from ${task.status} to in_progress.` }
    }

    // 3. Perform update (RLS handles write permissions check)
    const { data: updated, error: updateError } = await supabase
      .from('tasks')
      .update({
        status: 'in_progress',
        started_at: new Date().toISOString(),
        completed_at: null,
        skipped_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId)
      .select('id')
      .maybeSingle()

    if (updateError || !updated) {
      return { error: 'Failed to start task. Please try again.' }
    }

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to update task state.')
  }
}

/**
 * Transition a task status to 'completed'
 */
export async function completeTaskAction(taskId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthenticatedUser()

    // 1. Fetch current status of task
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('status')
      .eq('id', taskId)
      .single()

    if (fetchError || !task) {
      return { error: 'Task not found or access denied.' }
    }

    // 2. Validate transition
    if (!validateTaskTransition(task.status, 'completed')) {
      return { error: `Cannot transition task from ${task.status} to completed.` }
    }

    // 3. Perform update
    const { data: updated, error: updateError } = await supabase
      .from('tasks')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        skipped_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId)
      .select('id')
      .maybeSingle()

    if (updateError || !updated) {
      return { error: 'Failed to complete task. Please try again.' }
    }

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to update task state.')
  }
}

/**
 * Transition a task status to 'skipped'
 */
export async function skipTaskAction(taskId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthenticatedUser()

    // 1. Fetch current status of task
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('status')
      .eq('id', taskId)
      .single()

    if (fetchError || !task) {
      return { error: 'Task not found or access denied.' }
    }

    // 2. Validate transition
    if (!validateTaskTransition(task.status, 'skipped')) {
      return { error: `Cannot transition task from ${task.status} to skipped.` }
    }

    // 3. Perform update
    const { data: updated, error: updateError } = await supabase
      .from('tasks')
      .update({
        status: 'skipped',
        completed_at: null,
        skipped_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId)
      .select('id')
      .maybeSingle()

    if (updateError || !updated) {
      return { error: 'Failed to skip task. Please try again.' }
    }

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to update task state.')
  }
}

/**
 * Reset a task status to 'not_started' (undo/uncheck/unskip)
 */
export async function resetTaskAction(taskId: string): Promise<ActionResponse> {
  try {
    const { supabase } = await getAuthenticatedUser()

    // 1. Fetch current status of task
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('status')
      .eq('id', taskId)
      .single()

    if (fetchError || !task) {
      return { error: 'Task not found or access denied.' }
    }

    // 2. Validate transition
    if (!validateTaskTransition(task.status, 'not_started')) {
      return { error: `Cannot reset task state from ${task.status} to not_started.` }
    }

    // 3. Perform update
    const { data: updated, error: updateError } = await supabase
      .from('tasks')
      .update({
        status: 'not_started',
        started_at: null,
        completed_at: null,
        skipped_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId)
      .select('id')
      .maybeSingle()

    if (updateError || !updated) {
      return { error: 'Failed to reset task. Please try again.' }
    }

    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to update task state.')
  }
}

/**
 * Revalidate path /today to fetch fresh data and progress calculations
 */
export async function refreshProgressAction(): Promise<ActionResponse> {
  try {
    await getAuthenticatedUser()
    revalidatePath('/today')
    return { success: true }
  } catch (err) {
    return handleActionError(err, 'Failed to refresh progress.')
  }
}
