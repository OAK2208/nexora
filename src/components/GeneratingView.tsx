'use client'

import React, { useState, useEffect, useTransition, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { generateRoadmapAction } from '@/app/actions/roadmap'

interface GeneratingViewProps {
  initialState: 'idle' | 'failed'
}

const STATUS_MESSAGES = [
  'Analyzing your profile…',
  'Mapping your existing skills…',
  'Designing your learning phases…',
  'Crafting weekly breakdown…',
  'Calibrating task complexity…',
  'Personalizing your roadmap…',
  'Almost there…',
]

export default function GeneratingView({ initialState }: GeneratingViewProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(
    initialState === 'failed'
      ? 'Your previous generation attempt failed. Click below to try again.'
      : null,
  )
  const [messageIndex, setMessageIndex] = useState(0)
  const hasTriggeredRef = useRef(false)

  // Cycle through status messages while generating
  useEffect(() => {
    if (!isPending) return

    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % STATUS_MESSAGES.length)
    }, 3200)

    return () => clearInterval(interval)
  }, [isPending])

  const handleGenerate = useCallback(() => {
    setErrorMsg(null)
    setMessageIndex(0)

    startTransition(async () => {
      const res = await generateRoadmapAction(null)

      if (res.error) {
        setErrorMsg(res.error)
      } else if (res.success) {
        router.push('/roadmap/preview')
        router.refresh()
      }
    })
  }, [router, startTransition])

  // Auto-trigger generation on mount (idle state only, once)
  useEffect(() => {
    if (initialState === 'idle' && !hasTriggeredRef.current) {
      hasTriggeredRef.current = true
      handleGenerate()
    }
  }, [initialState, handleGenerate])

  return (
    <div className="w-full max-w-lg space-y-8 text-center">
      {/* Logo */}
      <div className="space-y-2">
        <span className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
          Nexora
        </span>
      </div>

      {/* Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 shadow-sm space-y-6">
        {/* Generating State */}
        {isPending && !errorMsg && (
          <>
            {/* Animated spinner */}
            <div className="flex justify-center" role="status" aria-label="Generating your roadmap">
              <div className="relative h-16 w-16">
                <div className="absolute inset-0 rounded-full border-4 border-zinc-200 dark:border-zinc-700" />
                <div
                  className="absolute inset-0 rounded-full border-4 border-transparent border-t-indigo-500 animate-spin"
                  style={{ animationDuration: '1.2s' }}
                />
                <div className="absolute inset-2 rounded-full bg-gradient-to-br from-indigo-500/10 to-violet-500/10 dark:from-indigo-500/20 dark:to-violet-500/20" />
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
                Generating Your Roadmap
              </h1>
              <p
                className="text-sm text-zinc-500 dark:text-zinc-400 transition-opacity duration-500"
                aria-live="polite"
                key={messageIndex}
              >
                {STATUS_MESSAGES[messageIndex]}
              </p>
            </div>

            {/* Progress dots */}
            <div className="flex justify-center gap-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-2 w-2 rounded-full bg-indigo-400 dark:bg-indigo-500"
                  style={{
                    animation: 'pulse 1.5s ease-in-out infinite',
                    animationDelay: `${i * 0.3}s`,
                  }}
                />
              ))}
            </div>
          </>
        )}

        {/* Error State */}
        {errorMsg && !isPending && (
          <>
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-full bg-red-50 dark:bg-red-950/20 flex items-center justify-center">
                <span className="text-2xl" role="img" aria-label="Error">⚠️</span>
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
                Generation Issue
              </h1>
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                {errorMsg}
              </p>
            </div>

            <button
              onClick={handleGenerate}
              disabled={isPending}
              className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Try Again
            </button>
          </>
        )}

        {/* Initial idle state (before auto-trigger fires) */}
        {!isPending && !errorMsg && (
          <>
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-full bg-indigo-50 dark:bg-indigo-950/20 flex items-center justify-center">
                <span className="text-2xl" role="img" aria-label="Rocket">🚀</span>
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
                Preparing Your Roadmap
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Setting up your personalized learning journey…
              </p>
            </div>
          </>
        )}
      </div>

      {/* Subtle footer */}
      <p className="text-xs text-zinc-400 dark:text-zinc-600">
        This typically takes 10–20 seconds. Please don&apos;t close this page.
      </p>
    </div>
  )
}
