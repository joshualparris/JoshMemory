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
- Verification: JoshHub build passes; registry tests 14/14; full suite 84/84
  plus podcast/prayer checks; public page 167 records (103 live).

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
