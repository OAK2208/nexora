import React from 'react'

export default function TodayLoading() {
  return (
    <div className="flex-grow flex items-start justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950 sm:px-6 lg:px-8 overflow-y-auto">
      <div className="w-full max-w-4xl space-y-6 animate-pulse">
        {/* Top Header Skeleton */}
        <div className="flex items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm">
          <div className="space-y-2">
            <div className="h-5 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
            <div className="h-4 w-64 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
          </div>
          <div className="h-8 w-20 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
        </div>

        {/* Phase Info Card Skeleton */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm space-y-4">
          <div className="space-y-2">
            <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded-full" />
            <div className="h-6 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
            <div className="h-3 w-1/2 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between">
              <div className="h-3 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="h-3 w-24 bg-zinc-200 dark:bg-zinc-800 rounded" />
            </div>
            <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full" />
          </div>
        </div>

        {/* Progress Grid Skeleton (4 Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-3"
            >
              <div className="h-3 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="flex items-baseline justify-between">
                <div className="h-7 w-12 bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="h-3 w-10 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
              <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full" />
            </div>
          ))}
        </div>

        {/* Main Tabs Panel Skeleton */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="flex border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto scrollbar-none">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="px-5 py-4 border-b-2 border-transparent shrink-0">
                <div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
            ))}
          </div>

          <div className="p-5 space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="h-9 w-9 bg-zinc-200 dark:bg-zinc-800 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/3 bg-zinc-200 dark:bg-zinc-800 rounded" />
                    <div className="h-3 w-1/4 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  </div>
                </div>
                <div className="h-8 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-lg shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
