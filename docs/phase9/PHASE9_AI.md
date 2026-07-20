# Phase 9 AI Engine Guide: Gemini Adaptation Integration

This guide details the integration of Gemini AI to perform dynamic roadmap adaptation, detailing prompt architecture, JSON schemas, safety checks, and scheduling boundaries.

---

## Gemini Prompt Architecture

To ensure the AI produces relevant, high-quality future learning segments, the prompt is structured into distinct, prioritized contexts:

```
[System Persona] -> Expert Technology Curriculum Designer
      │
[User Profile]  -> Track, Experience Level, Weekly Commitments
      │
[Learner Status] -> Current Date, Trigger Reason, Pace (Slow/Normal/Fast)
      │
[Exclusion List] -> Immutable completed tasks (DO NOT repeat these)
      │
[Remaining Syllabus] -> Future topics that must be covered and adapted
      │
[Formatting Rules] -> Strict JSON schema requirements
```

The prompt instructions adjust based on the user's pace:
- **Slow Pace:** The AI is instructed to space out tasks, reduce weekly hour counts, split complex concepts into smaller items, and prioritize core topics if deadline pressure is High.
- **Fast Pace:** The AI is instructed to increase weekly task counts, compress the timeline (reducing total weeks), and introduce advanced curriculum extensions.
- **Normal Pace:** The AI distributes the remaining syllabus evenly within weekly availability bounds.

---

## JSON Response Schema

We enforce a strict JSON output schema using the Google GenAI SDK. This guarantees formatting compliance and simplifies parsing.

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "personalizedRationale": {
      "type": "string",
      "description": "Explanation of why this adapted schedule fits the user's pace and constraints."
    },
    "phases": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "position": { "type": "integer", "minimum": 1 },
          "title": { "type": "string" },
          "phaseObjective": { "type": "string" },
          "weeks": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "position": { "type": "integer", "minimum": 1 },
                "tasks": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "position": { "type": "integer", "minimum": 1 },
                      "taskName": { "type": "string" },
                      "taskType": {
                        "type": "string",
                        "enum": ["conceptual_reading", "video_tutorial", "practice_activity", "code_exercise"]
                      },
                      "estimatedDurationMinutes": { "type": "integer", "minimum": 5, "maximum": 480 }
                    },
                    "required": ["position", "taskName", "taskType", "estimatedDurationMinutes"]
                  }
                }
              },
              "required": ["position", "tasks"]
            }
          },
          "milestone": {
            "type": "object",
            "properties": {
              "milestoneName": { "type": "string" },
              "description": { "type": "string" },
              "requiredTasksCount": { "type": "integer", "minimum": 0 }
            },
            "required": ["milestoneName", "requiredTasksCount"]
          }
        },
        "required": ["position", "title", "phaseObjective", "weeks"]
      }
    }
  },
  "required": ["personalizedRationale", "phases"]
}
```

---

## Validation & Safety Checks

AI outputs are treated as untrusted data. Before database insertion, the payload passes through:
1. **Zod Validation:** Enforces strict structural compliance with types.
2. **Positional Validation:** Checks that phases, weeks, and tasks are strictly sequential starting from 1.
3. **Safety Caps:** Restricts the total task count of adapted segments to 500 to prevent infinite loop errors or database bloating.
4. **Milestone Integrity Check:** Ensures the milestone's `requiredTasksCount` does not exceed the count of tasks generated within that phase.

---

## Hallucination Prevention
- **Topic Locking:** We supply a list of completed task names in the prompt, explicitly instructing the AI: "DO NOT generate tasks covering these topics, as they are already completed."
- **Strict Syllabus Grounding:** The prompt lists the exact `remainingTasksToAdapt` that were planned in the future weeks of the source roadmap. The AI is limited to reorganizing, splitting, or slightly extending *these exact concepts*, preventing it from introducing irrelevant career tracks.

---

## Deterministic Scheduling Logic

While the AI determines the *educational* structure (what tasks belong to which week), calendar assignment is handled deterministically by the application layer at activation time.

```
Calculate boundary week end date:
  futureStartDate = max(tomorrow, lastPreservedWeek.plannedStartDate + 7 days)

For each future week:
  1. Retrieve user's study availability days.
  2. Distribute tasks across study days sequentially.
  3. If a task exceeds availability on day D, move it to study day D+1.
  4. Increment calendar date by 7 days for subsequent weeks.
```

This scheduling logic ensures the calendar remains realistic and respects the weekly study time budgets set during onboarding.
