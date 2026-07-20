# Phase 9 Database Documentation: Adaptive Roadmap Schema

This document details the database schema additions and auditing structures introduced in Phase 9 to support roadmap version relationships and historical preservation.

---

## Schema Diagram (Roadmap & Versioning)

```mermaid
erDiagram
    goals ||--o| roadmaps : "has"
    roadmaps ||--o{ roadmap_versions : "contains"
    roadmap_versions ||--o{ phases : "defines"
    roadmap_versions ||--o{ adaptation_proposals : "adapted from (source)"
    roadmap_versions ||--o| roadmap_versions : "parent (parent_version_id)"
    phases ||--o{ weeks : "divides into"
    weeks ||--o{ tasks : "schedules"
```

---

## Schema Changes & New Columns

To track the ancestry tree of roadmap structures, we introduced changes to the `roadmap_versions` table.

### 1. `roadmap_versions` Alteration
We added two new columns:
- **`parent_version_id` (UUID):** A self-referential foreign key pointing to the preceding version of the roadmap from which this version was adapted.
- **`adaptation_reason` (TEXT):** Description of the trigger that led to this adaptation.

```sql
ALTER TABLE public.roadmap_versions 
  ADD COLUMN parent_version_id uuid REFERENCES public.roadmap_versions(id) ON DELETE SET NULL,
  ADD COLUMN adaptation_reason text;
```

---

## Column Specifications

| Table | Column | Type | Constraints | Description |
|---|---|---|---|---|
| `roadmap_versions` | `parent_version_id` | `UUID` | References `roadmap_versions(id)` ON DELETE SET NULL | References the ancestor version. Null for V1. |
| `roadmap_versions` | `adaptation_reason` | `TEXT` | CHECK: `falling_behind`, `ahead_of_schedule`, `schedule_constraint_update` | The trigger reason for the adaptation. |

---

## Indexes

To optimize performance during ancestry traversal and history reporting, we added a dedicated index on the parent reference:

```sql
CREATE INDEX IF NOT EXISTS idx_roadmap_versions_parent_id 
  ON public.roadmap_versions(parent_version_id);
```

This index is crucial for:
- Fetching the version lineage tree.
- Analyzing historical pacing trends for a user's goal.

---

## Row Level Security (RLS) Impact

The schema modifications do not introduce new tables, meaning the existing robust RLS policies on `roadmap_versions` continue to secure the data automatically.

### Existing policies covering new columns:
- **`roadmap_versions_select_own`:** Ensures authenticated users can only view versions that map back to their own goals.
- **`roadmap_versions_insert_own`:** Restricts inserting new version nodes to goals owned by the active session.
- **`roadmap_versions_update_own`:** Restricts updating status or details to the owner of the parent roadmap.

Because `parent_version_id` links to a record within the same table, RLS automatically restricts visibility of parent versions to the owner of the active version. No cross-user information disclosure is possible.

---

## Historical Preservation & Proposal Audit Trail

Phase 9 strictly adheres to the permanent preservation invariant:
- **`adaptation_proposals`:** Serves as an immutable ledger of all proposed adjustments. Once user decisions are made, the proposal enters a terminal state (`accepted`, `rejected`, or `expired`), preserving the trigger details and proposed changes (`jsonb`).
- **No In-place Overwrites:** When the user clicks "Accept & Apply," we never overwrite tasks or weeks. We write a brand new version node (`V_next`) and update the previous version node (`V_prev`) status to `superseded` in a single transaction.
- **Referential Integrity:** The reference constraints ensure that versions cannot be deleted if referenced by active adaptation proposals (`ON DELETE RESTRICT`), preventing historical logs from breaking.
