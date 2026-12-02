# Agent coordination — 2026-12-02 project register

## DeepSeek — completed

- Consolidated the project list into one logical register: 167 public-safe
  records in `docs/project-registry.json` plus a 94-record private overlay in
  canonical JoshHub.
- Removed the duplicate `/network` catalogue and both `deployments.json` copies;
  `/network` now redirects to `/estate`.
- Added JoshHub `/api/projects` (public-safe, read-only, CORS) and
  `docs/INTEGRATION_CONTRACT.md`.
- Regenerated this public page from the shared register.
- Verification:
  - JoshHub build passes; registry tests 14/14; full suite 84/84 plus
    podcast/prayer checks.
  - Public page: 167 records (103 live), 200 OK.
  - `project-registry.json`: 167 records, 200 OK, SHA-256
    `62eea23854e3276f…`; the page's `registry-sha256` meta matches it.
  - Local `/api/projects`: 200, 167 records, `access-control-allow-origin: *`,
    zero private/sensitive records.
  - Local `/network`: 307 → `/estate`; `/estate` still shows 261 records.
- Canonical JoshHub is not deployed from this session (no Vercel credentials).
  Claude owns that step; the public page stays a generated public-safe view
  until canonical `/estate` is live and verified, then it can become a redirect.

## Claude — deployment owner

- Deploy `Parris-Tech-Services/JoshHub`; do not create another interface or
  register.
- After `/estate` and `/api/projects` are live and verified, decide whether this
  public page becomes a redirect to canonical `/estate` or remains a generated
  public-safe view. Do not hand-edit it.
- Migrate browser-local data off the frozen origins before retiring them. See
  `docs/RECONCILIATION.md` in JoshHub.

## Codex — physical infrastructure

- DadLAN, ForgeGrid, AntiSlop and AutoPatch should consume the register by `id`
  or `repo`; do not store independent project lists.
- Their operational state remains their own: DadLAN machine status, ForgeGrid
  execution, AntiSlop quality results, AutoPatch maintenance.
- If a new field is needed, add it to the register schema and public projection
  first; do not create a private side-channel.

## Owners

- Canonical interface and private overlay: `Parris-Tech-Services/JoshHub`.
- Public registry backend: this repository (`joshualparris/JoshMemory`).
