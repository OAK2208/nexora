# Phase 9 Changelog: Adaptive Roadmap Intelligence

All chronological changes made during the Phase 9 implementation cycle:

## [2026-07-20]

### Added
- **Database Migration:** Created `20260720160000_add_parent_version_to_roadmap_versions.sql` script to append self-referential `parent_version_id` column, `adaptation_reason` column, and secondary index to optimization database lookups.
- **Server Actions:** Created `src/app/actions/adaptation.ts` implementing `analyzeProgressAction`, `adaptRoadmapAction`, `previewAdaptationAction`, `acceptAdaptationAction` (and alias `applyAdaptationAction`), and `rejectAdaptationAction`.
- **UI Preview Components:** Designed visual co-pilot progress card and side-by-side modal preview comparison dashboard components directly inside `TodayDashboard.tsx`.

### Modified
- **AI Types:** Updated `src/lib/ai/types.ts` to include `AdaptationInput` and `AIAdaptedDraft` interfaces.
- **AI Validation:** Added Zod parser schemas and structural validation rules (`validateAdaptedDraft`) inside `src/lib/ai/validation.ts`.
- **AI Provider:** Implemented `adaptRoadmap` and `buildAdaptationPrompt` inside the `GeminiProvider` class in `src/lib/ai/providers/gemini.ts`.
- **Dashboard Container:** Integrated pacing indicators, consistency scores, loading skeleton cards, and confirm buttons inside `src/components/TodayDashboard.tsx`.

### Fixed
- **TypeScript Warnings:** Replaced explicit `any` declarations in `adaptation.ts`, `validation.ts`, and `TodayDashboard.tsx` with strict type variables.
- **React Effect Warnings:** Resolved `set-state-in-effect` warning inside `TodayDashboard.tsx` by replacing inline `fetchAnalysis` callback with cleanup-guarded Promise chains inside `useEffect`.
