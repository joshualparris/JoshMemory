# Project registry

The shared project register is one logical dataset split into two privacy
partitions. It is the only project list that interfaces should read.

| Partition | Records | Location | Visibility |
| --- | ---: | --- | --- |
| Public-safe | 167 | `JoshMemory/docs/project-registry.json` | Public |
| Private overlay | 94 | `Parris-Tech-Services/JoshHub` → `src/data/project-registry-private.json` | Private |
| **Total** | **261** | Joined by `id` | — |

JoshHub joins the partitions in `src/data/project-registry.ts`. The canonical
interface is `/estate`; `/network` redirects there.

## Record fields

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable key; never reuse |
| `name` | string | Display name |
| `repo` | string | `owner/repo` GitHub identity |
| `repoUrl` | string | GitHub URL |
| `owner` | string | GitHub identity |
| `visibility` | string | `PUBLIC` or `PRIVATE` |
| `isPrivate` | boolean | Private repository |
| `isFork` | boolean | Fork |
| `isArchived` | boolean | Archived |
| `category` | string | Navigation category |
| `status` | string | `live`, `protected`, `stale`, `private` or `none` |
| `url` | string | Declared deployment URL, if any |
| `title` | string | Page title observed at probe time |
| `note` | string | Human-readable caveat |
| `tags` | string[] | Repository topics |
| `checkedAt` | string | Probe date (`YYYY-MM-DD`) |
| `sensitive` | boolean | Must stay out of public output |
| `alsoRepos` | string[] | Other repositories sharing the deployment |
| `partition` | string | `public` or `private` |

`status` is a probe result, not a quality claim. `live` means the URL returned a
page; it does not prove the deployed commit or the app's usability.

## Consumers

- **Canonical interface:** JoshHub `/estate`.
- **Read-only API:** JoshHub `/api/projects` (public-safe only, cached five
  minutes, CORS enabled).
- **Static public register:**
  `https://joshualparris.github.io/JoshMemory/project-registry.json`.
- **Public-safe view:** `https://joshualparris.github.io/JoshMemory/deployments.html`
  (generated from this file, not hand-edited).

DadLAN, ForgeGrid, AntiSlop and AutoPatch must link to records by `id` or `repo`
rather than storing their own project list. They own their own operational state
(computer status, execution, quality, maintenance); this register owns identity
and deployment metadata.

## Systems manifest

The file also carries a `systems` array describing the shared-service ownership
map:

| System | Role |
| --- | --- |
| JoshHub | Canonical application interface |
| JoshMemory | Shared knowledge and public project registry |
| DadLAN Control Centre | Computer management |
| ForgeGrid | Distributed execution |
| AntiSlop | Quality assurance |
| AutoPatch | Security and maintenance |
| Ollama / Qwen | Shared AI inference |

Each system entry has `id`, `name`, `role`, `repo`, `repoUrl`, optional
`publicUrl`/paths, and a short `notes` field. It is a routing/ownership map, not
a second project list, and it must not contain private endpoints.

## Privacy rules

- Never publish `project-registry-private.json`.
- Never add a private/sensitive record to this file.
- Health, family and finance projects always belong in the private overlay.
- Repository names and GitHub URLs are public identifiers; private descriptions,
  credentials and personal records are not.
- A public route must never return the private overlay.

## Update flow

1. Refresh the GitHub/probe inventory.
2. Regenerate the public partition here and the private overlay in JoshHub.
3. Run `npm run sync:registry` in JoshHub to pull the public partition and record
   its SHA-256.
4. Regenerate `deployments.html` from this file.
5. Run `npx vitest run src/features/estate/estate.test.ts` in JoshHub; it enforces
   the 167 + 94 = 261 split, unique IDs and the privacy invariant.

No interface should maintain a separate project list.
