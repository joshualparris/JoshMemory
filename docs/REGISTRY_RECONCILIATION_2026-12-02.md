# Registry reconciliation — 2026-12-02

First pass for **JH-UNIFY-07** (reconcile every project and deployment). This is
an analysis record, not a new register or queue.

## Sources

- Historical portfolio triage:
  `docs/PORTFOLIO_TRIAGE_REGISTRY_2026-10-24.csv` — 233 rows.
- Current shared register: **261** records (167 public-safe + 94 private
  overlay) in `project-registry.json` and JoshHub.
- GitHub repository metadata captured for the six known identities on
  2026-12-02.

## Result

| Measure | Count |
| --- | ---: |
| Historical triage rows | 233 |
| Historical rows with a named repository | 164 |
| Historical rows marked `[restricted]` | 69 |
| Historical named repositories present in the current register | 161 |
| Historical named repositories not owned in the six identities | 3 |
| Current repositories absent from the historical register | 100 |
| Current register total | 261 |

The three historical-but-not-current repositories are
`topsecretcheese-del/cargame`, `topsecretcheese-del/greggame` and
`topsecretcheese-del/customcars`. They belong to another owner and should stay
external references, not be added as owned projects.

The 100 current repositories absent from the October register break down as:

- 78 private (40 no-site, 24 live, 8 stale, 5 protected, 1 private);
- 22 public (7 live, 13 no-site, 2 stale).

That is consistent with the historical register being a triage sample, not an
exhaustive inventory: it under-counted private, backup, infrastructure and
newer repositories.

## What this establishes

- The **261** current records are not a contradiction of the **233** historical
  rows. They measure different scopes: historical triage rows versus current
  owned repositories.
- A private mapping pass resolved **64 of the 69** `[restricted]` rows by joining
  the historical `town_grid` to the unique `coordinate` in
  `repository-town.json`. All 64 mapped repositories are already present in the
  current register, so no new records were needed. Five `RT-U0xx` rows have no
  grid and remain unresolved.
- The 3 external `topsecretcheese-del/*` repositories should be recorded as
  external references only.
- The 100 newer records are real current projects and should remain in the
  register; they are not duplicate historical rows.

## Remaining JH-UNIFY-07 work

1. Resolve the five unresolved `RT-U0xx` restricted rows from an owner-approved
   private source; do not guess a repository.
2. Add provider aliases (Vercel project, GitHub Pages, Netlify, itch.io) where
   they are known, without duplicating the record.
3. Record account/provider scope for repositories that cannot be inspected.
4. Reconcile the current 17 stale and 11 protected snapshot entries
   (JH-UNIFY-08) and attach the launch route, data owner and dated evidence.

No register records were changed by this analysis pass.
