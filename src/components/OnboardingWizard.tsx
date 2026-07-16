'use client'

import React, { useState, useTransition, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  saveStep1Action,
  saveStep2Action,
  saveStep3Action,
  saveStep4Action,
  saveStep5Action,
  saveStep6Action,
  submitOnboardingAction,
} from '@/app/actions/onboarding'
import { logoutAction } from '@/app/actions/auth'

interface OnboardingWizardProps {
  initialStep: number
  initialData: {
    profile: {
      displayName: string
      currentStatus: 'student' | 'career_pivot' | 'self_taught' | 'early_career' | 'other' | null
      generalExperienceLevel: 'no_experience' | 'beginner' | 'intermediate' | 'advanced' | null
    }
    draftGoal: {
      careerTrack: string
      targetDeadline: string | null
    }
    skills: { name: string; proficiency: 'no_experience' | 'beginner' | 'intermediate' | 'advanced' }[]
    availability: { day_of_week: number; hours_available: number }[]
    canonicalSkills: { id: string; skill_name: string }[]
  }
}

const STEPS = [
  { number: 1, name: 'About You', desc: 'Identity & status' },
  { number: 2, name: 'Your Goal', desc: 'Target career track' },
  { number: 3, name: 'Current Skills', desc: 'Technologies you know' },
  { number: 4, name: 'Experience', desc: 'Calibration level' },
  { number: 5, name: 'Your Schedule', desc: 'Learning availability' },
  { number: 6, name: 'Your Deadline', desc: 'Target date' },
  { number: 7, name: 'Review', desc: 'Verify and submit' },
]

const STATUS_OPTIONS = [
  { value: 'student', label: 'College Student' },
  { value: 'career_pivot', label: 'Career Pivoter' },
  { value: 'self_taught', label: 'Self Taught Learner' },
  { value: 'early_career', label: 'Early Career Dev' },
  { value: 'other', label: 'Other' },
] as const

const CAREER_TRACK_OPTIONS = [
  'Frontend Development',
  'Backend Development',
  'Full-Stack Development',
  'Java Development',
  'AI / Machine Learning',
  'Data Analysis',
] as const

const EXPERIENCE_OPTIONS = [
  { value: 'no_experience', label: 'No Experience', desc: 'I have not built practical projects yet' },
  { value: 'beginner', label: 'Beginner', desc: 'I have followed tutorials or built small guided projects' },
  { value: 'intermediate', label: 'Intermediate', desc: 'I can build projects independently' },
  { value: 'advanced', label: 'Advanced', desc: 'I have built complex or production-style projects' },
] as const

const DAYS_OF_WEEK = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
]

export default function OnboardingWizard({ initialStep, initialData }: OnboardingWizardProps) {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(initialStep)
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Step States
  const [displayName, setDisplayName] = useState(initialData.profile.displayName)
  const [currentStatus, setCurrentStatus] = useState<typeof STATUS_OPTIONS[number]['value'] | null>(initialData.profile.currentStatus)
  const [careerTrack, setCareerTrack] = useState(initialData.draftGoal.careerTrack)
  
  // Skills list: name is typed, proficiency is selected
  const [skills, setSkills] = useState(initialData.skills)
  const [newSkillName, setNewSkillName] = useState('')
  const [newSkillProficiency, setNewSkillProficiency] = useState<'no_experience' | 'beginner' | 'intermediate' | 'advanced'>('beginner')

  const [experienceLevel, setExperienceLevel] = useState<typeof EXPERIENCE_OPTIONS[number]['value'] | null>(initialData.profile.generalExperienceLevel)

  // Schedule list of { day_of_week, hours_available }
  const [selectedDays, setSelectedDays] = useState<Record<number, number>>(() => {
    const initialDays: Record<number, number> = {}
    initialData.availability.forEach((a) => {
      initialDays[a.day_of_week] = a.hours_available
    })
    return initialDays
  })

  // Deadline selection
  const [hasDeadline, setHasDeadline] = useState(!!initialData.draftGoal.targetDeadline)
  const [targetDeadline, setTargetDeadline] = useState(initialData.draftGoal.targetDeadline || '')

  // Formatted date string for inputs tomorrow's date limit
  const tomorrowStr = useMemo(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return tomorrow.toISOString().split('T')[0]
  }, [])

  // Derived Values
  const totalWeeklyHours = useMemo(() => {
    return Object.values(selectedDays).reduce((sum, val) => sum + val, 0)
  }, [selectedDays])

  // Handle Add Skill
  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault()
    const name = newSkillName.trim()
    if (!name) return

    // Avoid duplicate skill names
    if (skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      setErrorMsg(`Skill "${name}" is already added.`)
      return
    }

    setSkills([...skills, { name, proficiency: newSkillProficiency }])
    setNewSkillName('')
    setErrorMsg(null)
  }

  // Handle Remove Skill
  const handleRemoveSkill = (index: number) => {
    setSkills(skills.filter((_, i) => i !== index))
  }

  // Handle update skill proficiency
  const handleUpdateProficiency = (index: number, val: 'no_experience' | 'beginner' | 'intermediate' | 'advanced') => {
    const updated = [...skills]
    updated[index].proficiency = val
    setSkills(updated)
  }

  // Toggle study day
  const handleToggleDay = (day: number) => {
    const updated = { ...selectedDays }
    if (day in updated) {
      delete updated[day]
    } else {
      updated[day] = 2.0 // Default to 2 hours
    }
    setSelectedDays(updated)
    setErrorMsg(null)
  }

  // Handle hours slider change
  const handleHoursChange = (day: number, hours: number) => {
    if (hours <= 0) return
    setSelectedDays({
      ...selectedDays,
      [day]: parseFloat(hours.toFixed(2)),
    })
  }

  // Validate step constraints before sending/moving
  const validateStep = (step: number): boolean => {
    setErrorMsg(null)

    if (step === 1) {
      if (!currentStatus) {
        setErrorMsg('Please select your current status.')
        return false
      }
    }

    if (step === 2) {
      if (!careerTrack) {
        setErrorMsg('Please select a target career track.')
        return false
      }
    }

    if (step === 4) {
      if (!experienceLevel) {
        setErrorMsg('Please select your general experience level.')
        return false
      }
    }

    if (step === 5) {
      const activeDays = Object.keys(selectedDays)
      if (activeDays.length === 0) {
        setErrorMsg('Please select at least one learning day.')
        return false
      }
      const invalidHours = Object.values(selectedDays).some((h) => h <= 0)
      if (invalidHours) {
        setErrorMsg('Selected days must have study hours greater than 0.')
        return false
      }
    }

    if (step === 6) {
      if (hasDeadline) {
        if (!targetDeadline) {
          setErrorMsg('Please enter a target deadline date.')
          return false
        }
        const dlDate = new Date(targetDeadline)
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        dlDate.setHours(0, 0, 0, 0)
        if (dlDate <= today) {
          setErrorMsg('Please select a future date (must be tomorrow or later).')
          return false
        }
      }
    }

    return true
  }

  // Handle Progressive Save and Continue
  const handleContinue = () => {
    if (!validateStep(currentStep)) return

    startTransition(async () => {
      let res: { success?: boolean; error?: string } = { success: true }

      if (currentStep === 1) {
        res = await saveStep1Action(null, { displayName, currentStatus: currentStatus! })
      } else if (currentStep === 2) {
        res = await saveStep2Action(null, { careerTrack })
      } else if (currentStep === 3) {
        res = await saveStep3Action(null, { skills })
      } else if (currentStep === 4) {
        res = await saveStep4Action(null, { experienceLevel: experienceLevel! })
      } else if (currentStep === 5) {
        const list = Object.entries(selectedDays).map(([day, hrs]) => ({
          day_of_week: parseInt(day),
          hours_available: hrs,
        }))
        res = await saveStep5Action(null, { availability: list })
      } else if (currentStep === 6) {
        res = await saveStep6Action(null, {
          targetDeadline: hasDeadline ? targetDeadline : null,
        })
      }

      if (res.error) {
        setErrorMsg(res.error)
      } else if (res.success) {
        setCurrentStep((prev) => prev + 1)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    })
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1)
      setErrorMsg(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  // Final submit handler
  const handleSubmit = () => {
    setErrorMsg(null)
    // Run validation across all stages just in case
    if (!validateStep(1) || !validateStep(2) || !validateStep(4) || !validateStep(5) || !validateStep(6)) {
      return
    }

    startTransition(async () => {
      const res = await submitOnboardingAction(null)
      if (res.error) {
        setErrorMsg(res.error)
      } else if (res.success) {
        router.push('/generating')
        router.refresh()
      }
    })
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-6xl mx-auto w-full p-4 md:py-10 md:px-8 gap-8 items-stretch justify-center">
      {/* Desktop Stepper */}
      <div className="hidden md:flex flex-col w-64 shrink-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm justify-between">
        <div className="space-y-6">
          <div className="space-y-1">
            <span className="text-lg font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
              Nexora Onboarding
            </span>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Configure your customized path
            </p>
          </div>

          <nav aria-label="Progress" className="space-y-4">
            {STEPS.map((step) => {
              const isCurrent = step.number === currentStep
              const isCompleted = step.number < currentStep

              return (
                <button
                  key={step.number}
                  disabled={step.number > currentStep && !isPending}
                  onClick={() => {
                    if (validateStep(currentStep)) {
                      setCurrentStep(step.number)
                    }
                  }}
                  className="flex items-start text-left gap-3 group w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md p-1.5"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold border transition-all duration-200 ${
                      isCurrent
                        ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                        : isCompleted
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400'
                        : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-850 text-zinc-500'
                    }`}
                  >
                    {isCompleted ? '✓' : step.number}
                  </span>
                  <div>
                    <span
                      className={`block text-sm font-semibold transition-colors duration-200 ${
                        isCurrent
                          ? 'text-zinc-900 dark:text-white'
                          : 'text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300'
                      }`}
                    >
                      {step.name}
                    </span>
                    <span className="block text-[11px] text-zinc-400 dark:text-zinc-500">
                      {step.desc}
                    </span>
                  </div>
                </button>
              )
            })}
          </nav>
        </div>

        <div className="space-y-4 border-t border-zinc-100 dark:border-zinc-800 pt-4">
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            All changes are saved progressively as you navigate.
          </p>
          <form action={logoutAction}>
            <button
              type="submit"
              className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors font-medium flex items-center gap-1.5 focus:outline-none focus-visible:underline"
            >
              <span>🚪</span> Log out
            </button>
          </form>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden min-h-[500px]">
        {/* Mobile Header Stepper */}
        <div className="md:hidden bg-zinc-50 dark:bg-zinc-850 border-b border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-zinc-900 dark:text-white">
              Step {currentStep} of {STEPS.length}: {STEPS[currentStep - 1].name}
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors font-medium"
              >
                Log out
              </button>
            </form>
          </div>
          <div className="flex items-center justify-between mt-1.5">
            <span className="text-xs text-zinc-400 dark:text-zinc-500">
              {STEPS[currentStep - 1].desc}
            </span>
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {Math.round((currentStep / STEPS.length) * 100)}% Complete
            </span>
          </div>
          <div className="mt-2 w-full bg-zinc-200 dark:bg-zinc-750 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-600 dark:bg-indigo-500 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${(currentStep / STEPS.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Content Body */}
        <main className="flex-1 p-6 md:p-8 flex flex-col justify-between">
          <div className="space-y-6">
            {/* Display Server/Validation Error */}
            {errorMsg && (
              <div
                className="rounded-lg bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-4 text-sm text-red-700 dark:text-red-400 flex items-start gap-2 animate-pulse"
                role="alert"
              >
                <span className="font-bold">⚠️</span>
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: ABOUT YOU */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    Tell us about yourself
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    We personalize your learning paths based on who you are.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="display-name"
                      className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                    >
                      Display Name (Optional)
                    </label>
                    <input
                      id="display-name"
                      type="text"
                      placeholder="e.g. John Doe"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      disabled={isPending}
                      className="block w-full max-w-md rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white px-4 py-2.5 shadow-sm text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Current Learning Profile Status
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                      {STATUS_OPTIONS.map((option) => {
                        const active = currentStatus === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              setCurrentStatus(option.value)
                              setErrorMsg(null)
                            }}
                            className={`flex items-center justify-between p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              active
                                ? 'border-indigo-600 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200'
                                : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-750 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                            }`}
                          >
                            <span className="text-sm font-medium">{option.label}</span>
                            {active && (
                              <span className="h-5 w-5 rounded-full bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center text-xs">
                                ✓
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: YOUR GOAL */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    What is your target career goal?
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Select a core career track direction for your Nexora roadmap. You can change this later.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    Select Career Direction
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                    {CAREER_TRACK_OPTIONS.map((track) => {
                      const active = careerTrack === track
                      return (
                        <button
                          key={track}
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setCareerTrack(track)
                            setErrorMsg(null)
                          }}
                          className={`flex items-center justify-between p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            active
                              ? 'border-indigo-600 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200'
                              : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-750 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <span className="text-sm font-medium">{track}</span>
                          {active && (
                            <span className="h-5 w-5 rounded-full bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center text-xs">
                              ✓
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: CURRENT SKILLS */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    What skills do you already know?
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    List technologies or frameworks you have studied to customize topics.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Skill Entry Form */}
                  <form onSubmit={handleAddSkill} className="flex gap-2 max-w-lg items-end">
                    <div className="flex-1">
                      <label
                        htmlFor="skill-input"
                        className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        Enter Skill or Technology
                      </label>
                      <input
                        id="skill-input"
                        type="text"
                        placeholder="e.g. React, Python, Git"
                        value={newSkillName}
                        onChange={(e) => setNewSkillName(e.target.value)}
                        disabled={isPending}
                        className="block w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white px-4 py-2.5 shadow-sm text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="skill-proficiency"
                        className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        Proficiency
                      </label>
                      <select
                        id="skill-proficiency"
                        value={newSkillProficiency}
                        onChange={(e) => setNewSkillProficiency(e.target.value as 'no_experience' | 'beginner' | 'intermediate' | 'advanced')}
                        disabled={isPending}
                        className={`block w-full rounded-xl border px-3 py-2.5 shadow-sm text-sm focus:outline-none disabled:opacity-50 transition-colors ${
                          newSkillProficiency !== 'no_experience'
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/20 dark:border-indigo-900/50 dark:text-indigo-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
                            : 'bg-white border-zinc-300 dark:bg-zinc-800 dark:border-zinc-700 text-zinc-900 dark:text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
                        }`}
                      >
                        <option value="no_experience">No Experience</option>
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 text-sm font-semibold rounded-xl focus:outline-none disabled:opacity-50 h-[42px]"
                    >
                      Add
                    </button>
                  </form>

                  {/* Skills tags list */}
                  <div className="space-y-2 max-w-xl">
                    <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Your Added Skills ({skills.length})
                    </h2>

                    {skills.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        No skills listed. You will start from the foundational material.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-2">
                        {skills.map((skill, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-3 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 gap-4 shadow-sm"
                          >
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 break-all">
                              {skill.name}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                aria-label={`Proficiency level for ${skill.name}`}
                                value={skill.proficiency}
                                disabled={isPending}
                                onChange={(e) => handleUpdateProficiency(index, e.target.value as 'no_experience' | 'beginner' | 'intermediate' | 'advanced')}
                                className={`border text-xs rounded-lg px-2.5 py-1.5 focus:outline-none transition-colors ${
                                  skill.proficiency !== 'no_experience'
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/20 dark:border-indigo-900/50 dark:text-indigo-200'
                                    : 'bg-white border-zinc-200 dark:bg-zinc-850 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                <option value="no_experience">No Experience</option>
                                <option value="beginner">Beginner</option>
                                <option value="intermediate">Intermediate</option>
                                <option value="advanced">Advanced</option>
                              </select>
                              <button
                                type="button"
                                aria-label={`Remove skill ${skill.name}`}
                                disabled={isPending}
                                onClick={() => handleRemoveSkill(index)}
                                className="text-zinc-400 hover:text-red-600 dark:hover:text-red-400 h-8 w-8 rounded-lg flex items-center justify-center text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: EXPERIENCE */}
            {currentStep === 4 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    Calibrate your experience level
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Tell us about the complexity of software or practical projects you have built so far.
                  </p>
                </div>

                <div className="space-y-3 max-w-xl">
                  {EXPERIENCE_OPTIONS.map((option) => {
                    const active = experienceLevel === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setExperienceLevel(option.value)
                          setErrorMsg(null)
                        }}
                        className={`flex items-start gap-4 p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          active
                            ? 'border-indigo-600 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200'
                            : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-750 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs ${
                              active
                                ? 'border-indigo-600 bg-indigo-600 dark:border-indigo-500 dark:bg-indigo-500 text-white'
                                : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {active && '✓'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-sm font-semibold mb-1">
                            {option.label}
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400 leading-normal">
                            {option.desc}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* STEP 5: YOUR SCHEDULE */}
            {currentStep === 5 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    What is your study availability?
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Select the days you plan to study and set the available hours for each.
                  </p>
                </div>

                <div className="space-y-4 max-w-xl">
                  {/* Days Selector Grid */}
                  <div className="space-y-3">
                    <label className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Weekly Study Days & Hours
                    </label>

                    <div className="flex flex-col gap-3">
                      {DAYS_OF_WEEK.map((day) => {
                        const isSelected = day.value in selectedDays
                        const hours = selectedDays[day.value] || 2.0

                        return (
                          <div
                            key={day.value}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border gap-4 transition-all ${
                              isSelected
                                ? 'border-indigo-200 bg-indigo-50/55 dark:border-indigo-900/50 dark:bg-indigo-950/20'
                                : 'border-zinc-200 hover:border-zinc-350 dark:border-zinc-800 dark:hover:border-zinc-750 bg-white dark:bg-zinc-900/40'
                            }`}
                          >
                            <div className="flex items-center gap-3 shrink-0">
                              <input
                                type="checkbox"
                                id={`day-checkbox-${day.value}`}
                                checked={isSelected}
                                disabled={isPending}
                                onChange={() => handleToggleDay(day.value)}
                                className="h-5 w-5 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
                              />
                              <label
                                htmlFor={`day-checkbox-${day.value}`}
                                className={`text-sm font-semibold cursor-pointer select-none transition-colors ${
                                  isSelected
                                    ? 'text-indigo-900 dark:text-indigo-200'
                                    : 'text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                {day.label}
                              </label>
                            </div>

                            {isSelected && (
                              <div className="flex items-center gap-4 flex-1 justify-end">
                                <input
                                  type="range"
                                  min="0.5"
                                  max="12.0"
                                  step="0.5"
                                  aria-label={`Hours available on ${day.label}`}
                                  value={hours}
                                  disabled={isPending}
                                  onChange={(e) => handleHoursChange(day.value, parseFloat(e.target.value))}
                                  className="w-full max-w-[200px] h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-indigo-600 dark:accent-indigo-500"
                                />
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <input
                                    type="number"
                                    min="0.5"
                                    max="12.0"
                                    step="0.5"
                                    aria-label={`Select hour input for ${day.label}`}
                                    value={hours}
                                    disabled={isPending}
                                    onChange={(e) => handleHoursChange(day.value, parseFloat(e.target.value) || 0.5)}
                                    className="w-16 border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-white rounded-lg text-center text-xs font-semibold px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
                                  />
                                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                                    hrs
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between shadow-sm">
                    <div>
                      <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Total Weekly Study Commitment
                      </span>
                      <span className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        {totalWeeklyHours.toFixed(1)} Hours / week
                      </span>
                    </div>
                    <div className="h-10 w-10 bg-zinc-100 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-400 rounded-full flex items-center justify-center text-lg font-bold">
                      ⏱
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 6: YOUR DEADLINE */}
            {currentStep === 6 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    Set a target completion deadline
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    We can align your learning path with a specific deadline. This is completely optional.
                  </p>
                </div>

                <div className="space-y-6 max-w-md">
                  {/* Option toggle cards */}
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setHasDeadline(false)
                        setErrorMsg(null)
                      }}
                      className={`flex items-start gap-4 p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        !hasDeadline
                          ? 'border-indigo-600 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200'
                          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-750 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs ${
                            !hasDeadline
                              ? 'border-indigo-600 bg-indigo-600 dark:border-indigo-500 dark:bg-indigo-500 text-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {!hasDeadline && '✓'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-sm font-semibold mb-1">
                          No Deadline (Study at my own pace)
                        </span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400 leading-normal">
                          We will distribute study topics naturally based on your weekly hours.
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setHasDeadline(true)
                        setErrorMsg(null)
                      }}
                      className={`flex items-start gap-4 p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        hasDeadline
                          ? 'border-indigo-600 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200'
                          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-750 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs ${
                            hasDeadline
                              ? 'border-indigo-600 bg-indigo-600 dark:border-indigo-500 dark:bg-indigo-500 text-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {hasDeadline && '✓'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-sm font-semibold mb-1">
                          Set Target Deadline Date
                        </span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400 leading-normal">
                          Aim to finish the career path by a specific target calendar date.
                        </span>
                      </div>
                    </button>
                  </div>

                  {hasDeadline && (
                    <div className="space-y-1 animate-fadeIn">
                      <label
                        htmlFor="deadline-picker"
                        className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        Target Date
                      </label>
                      <input
                        id="deadline-picker"
                        type="date"
                        min={tomorrowStr}
                        value={targetDeadline}
                        disabled={isPending}
                        onChange={(e) => {
                          setTargetDeadline(e.target.value)
                          setErrorMsg(null)
                        }}
                        className="block w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white px-4 py-2.5 shadow-sm text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 7: REVIEW */}
            {currentStep === 7 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    Review your learning profile settings
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Verify your configurations before finalizing onboarding.
                  </p>
                </div>

                <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800 max-w-2xl bg-zinc-50/50 dark:bg-zinc-900">
                  {/* Profile & Identity */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 1 — About You
                      </span>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {displayName || 'Anonymous'}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Profile: {STATUS_OPTIONS.find((s) => s.value === currentStatus)?.label || 'Unspecified'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(1)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Career Goal */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 2 — Career Goal
                      </span>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {careerTrack || 'Unspecified'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(2)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Skills */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1 w-full">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 3 — Technical Skills
                      </span>
                      {skills.length === 0 ? (
                        <div className="text-sm text-zinc-500 dark:text-zinc-400 italic">
                          No pre-existing skills declared
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {skills.map((s, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                            >
                              {s.name} ({s.proficiency})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(3)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Experience */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 4 — Experience Calibration
                      </span>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {EXPERIENCE_OPTIONS.find((e) => e.value === experienceLevel)?.label || 'Unspecified'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(4)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Schedule */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 5 — Study Availability
                      </span>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {totalWeeklyHours.toFixed(1)} study hours per week
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Days:{' '}
                        {DAYS_OF_WEEK.filter((d) => d.value in selectedDays)
                          .map((d) => `${d.label} (${selectedDays[d.value]}h)`)
                          .join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(5)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Deadline */}
                  <div className="p-5 flex justify-between gap-4">
                    <div className="space-y-1">
                      <span className="block text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Step 6 — Target Deadline
                      </span>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {hasDeadline && targetDeadline ? targetDeadline : 'Flexible / No deadline'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setCurrentStep(6)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Stepper Footer Controls */}
          <div className="flex items-center justify-between border-t border-zinc-150 dark:border-zinc-800 pt-6 mt-10">
            <button
              type="button"
              onClick={handleBack}
              disabled={currentStep === 1 || isPending}
              className="px-4 py-2 bg-white hover:bg-zinc-50 border border-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:border-zinc-750 text-zinc-700 dark:text-zinc-300 text-sm font-semibold rounded-xl disabled:opacity-30 disabled:cursor-not-allowed select-none transition-colors"
            >
              Back
            </button>

            {currentStep < 7 ? (
              <button
                type="button"
                onClick={handleContinue}
                disabled={isPending}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-600 text-sm font-semibold rounded-xl disabled:opacity-50 select-none transition-colors flex items-center gap-1.5 shadow-sm"
              >
                {isPending ? 'Saving...' : 'Continue'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isPending}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-bold rounded-xl disabled:opacity-50 select-none transition-all flex items-center gap-1.5 shadow-md shadow-indigo-200 dark:shadow-none"
              >
                {isPending ? 'Completing Setup...' : 'Complete & Setup Profile'}
              </button>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
