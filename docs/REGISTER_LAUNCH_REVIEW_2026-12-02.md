# Stale and protected launch review — 2026-12-02

First pass for **JH-UNIFY-08** (per-project launch/status coverage). This is an
evidence record, not a new register.

## Public-safe corrections

| Record | Was | Now | Evidence |
| --- | --- | --- | --- |
| `joshuaparrisdadlan-stack/DCSCompanion` | stale | live | `https://parris-tech-services.github.io/DCSCompanion/` returned 200, title "DCS Companion" |
| `joshuaparrisdadlan-stack/Wild2` | stale | live | `https://parris-tech-services.github.io/Wild2/` returned 200, title "Wild2 — The Last Dragonborn" |
| `joshualparris/JoshMemory` | stale | live | `https://joshualparris.github.io/JoshMemory/` returned 200, title "JoshMemory Browser" |
| `joshualparris/JoshTapApp` | stale | no site | Android app; no standalone web deployment |
| `joshuaparrisdadlan-stack/JoshTapApp` | stale | no site | Android app mirror; no standalone web deployment |
| `joshuaparrisdadlan-stack/JoshMemory` | stale | no site | Frozen predecessor copy; live memory app is `joshualparris/JoshMemory` |

## Private-overlay corrections

- Four stale records now point at working public deployments: two `realms-atlas`
  copies, `UpskillApp`, and `kkc-adventure`.
- Five stale records were reclassified as private/local apps with no public
  deployment: `ResearchGems`, `Sleepy`, `Parris-Life-Dashboard`,
  `ForbiddenQuests`, and `JoshHub-Local`.
- Two public records remain stale: `BucklandGame` has no working public
  standalone deployment, and `Max` still points at an old JoshHub route that
  returned 503. Neither is claimed as a working app.

## Result

| Status | Before | After |
| --- | ---: | ---: |
| Live | 134 | 141 |
| Protected | 11 | 11 |
| Stale | 17 | 2 |
| Private | 40 | 45 |
| No site | 59 | 62 |
| **Total** | **261** | **261** |

Protected entries remain protected by design (Vercel sign-in); the review did
not attempt to bypass that boundary.

## Evidence and follow-up

- All replacement URLs were probed on 2026-12-02 and returned 200 with the
  expected title.
- The public register and public mirror were regenerated; the public-safe
  partition stays at 167 records.
- Remaining JH-UNIFY-08 work: attach an explicit data owner and installation
  route for every record, and re-probe after canonical JoshHub is deployed.
