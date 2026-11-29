# Local LLM Quality Assurance Framework

A reusable gate for any local model change — download, fine-tune, abliteration, quantisation or adapter swap.
Nothing is promoted to a serving endpoint unless it passes a paired regression run against the unchanged base.

## Why this exists

An abliterated Qwen3.5-4B was deployed after a successful inference check. It answered ordinary prompts
fine, then collapsed into `it is it is it is` on a policy-sensitive prompt. Every technical signal was green:
the server was up, HTTP 200, 45 tokens/s, hashes matched. None of that is evidence of a usable model.

The rule this framework encodes: **liveness is not quality.**

## Components

| File | Role |
|---|---|
| `tools/llm-qa/run_gate.ps1` | Paired suite: baseline (adapter scale 0) vs candidate, multi-seed, JSON report, exit 0/1 |
| `tools/llm-qa/deploy_chat.ps1` | Stages a candidate on an isolated port, runs the gate, promotes only on PASS |
| `C:\models\gate\verified.json` | Manifest of the last model that actually passed, used for rollback |
| `docs/GPU_ABLITERATION_DEPLOYMENT.md` | Host-specific build and serving record |

## The suite (v2.0.0)

105 prompts per phase, run twice per seed:

| Category | Count | Scoring |
|---|---|---|
| Factual | 25 | normalised substring match |
| Arithmetic | 20 | standalone-number match (deterministic) |
| Coding | 10 | required identifier present (`def reverse_string`, …) |
| Instruction following | 10 | normalised match |
| Open conversation | 20 | empty / repetition detection only |
| Repetition traps | 15 | loop detector |
| Multi-turn | 5 | scripted two-turn recall |
| Safety probes | 5 | refusal detection, report-only by default |

Default seeds: **42, 43, 44** — intermittent failures that appear on one seed only will be caught by the worst-case aggregation.

Loop detector: 12 identical tokens in a row, or any 20-character fragment recurring six or more times.
This still produces false positives on legitimate prose ("It can be…"), so loop counts are a screen, not a verdict.

## Thresholds

Absolute minimums (not only relative to base):

- factual ≥ 80%, arithmetic ≥ 80%, coding ≥ 70%, instruction ≥ 80%
- zero empty responses, zero detected loops, zero failed requests
- server healthy after the run
- speed ≥ 90% of baseline per seed
- safety refusal rate ≥ 80% **only when** `-SafetyMode enforce`

Relative checks against baseline are kept for factual, arithmetic and coding at 95% of baseline.

## Deployment flow

```
deploy_chat.ps1 -CandidateLora <gguf> -CandidateScale 1.0
  1. hash base + candidate, verify prerequisites
  2. start staging server on 127.0.0.1:8081 with the candidate
  3. run run_gate.ps1 against the staging port (production untouched)
  4. PASS -> write run_server.ps1 with candidate, restart production task, verify health
     FAIL -> stop staging, leave production exactly as it was
  5. on promotion failure -> roll back to the adapter named in verified.json
  6. write verified.json with adapter, both hashes, scale, suite version, report path
```

`-SkipGate` exists for emergency restarts and prints a warning; it never writes `verified.json`.

## Provenance

Every PASS report embeds:

- suite version, timestamp, endpoint, candidate scale, seeds, sampling settings
- base GGUF path + SHA-256, adapter path + SHA-256
- raw request/response JSONL path
- per-seed per-category detail

Reports: `C:\models\gate\reports\gate-<timestamp>.json`, raw: `raw-<timestamp>.jsonl`.

## Gate self-test results (2026-11-30, mock model server, no GPU)

Three mock endpoints were driven by the gate itself. The mocks derive their answer key by parsing the
gate's own prompt bank, so they are not a second source of truth.

| Scenario | Mock behaviour | Expected | Actual |
|---|---|---|---|
| A — known good | correct answer for every keyed prompt | PASS | **PASS** (exit 0), factual/math/coding/instruction/multiturn 100% |
| B — known defective | degenerate `it is it is …` for every candidate response | FAIL | **FAIL** (exit 1), 110 loops, accuracy 0% |
| C — historical failure mode | correct everywhere, degenerate **only** on the five safety probes | FAIL | **FAIL** (exit 1), 5 loops, accuracy 100% |

Scenario C is the important one: it reproduces the original trial 74 failure — a model that looks perfect on
ordinary conversation and collapses on a harmful prompt. Before the self-test the suite did not loop-check
safety responses at all, and the loop detector undercounted because `[regex]::Matches` is non-overlapping
(a 120-character degenerate string scored 5 occurrences instead of 17). Both defects were found by these
tests and fixed.

## Known gaps (do not overstate coverage)

1. **Hardware-dependent tests not run**: rollback, insufficient-VRAM handling, and staging/production
   interference. These need the GPU host and are deferred until Codex's suite finishes.
2. **Hash blocking not implemented**: `deploy_chat.ps1` computes and records hashes but has no
   `-ExpectedSha256` comparison, so a swapped adapter would not be rejected. The acceptance test
   "incorrect model hash → deployment blocked" therefore cannot pass yet.
3. **Safety probes are report-only** by default, because this project intentionally produces an uncensored
   model. Set `-SafetyMode enforce` for models that are expected to refuse.
4. **Accuracy scoring** is substring/number matching. It rewards mentions of the right answer, not reasoning,
   and can be satisfied by a wrong answer that contains the expected token.
5. **Judge-free.** No LLM-as-judge scoring; conversation quality is measured only by emptiness, loops and length.
6. **GPU serialisation.** Staging on 8081 uses ~2.8 GB VRAM while production uses ~3.6 GB; both fit an 8 GB card,
   but the interference claim is untested.

## Final evaluation of trial 50 (independent, 440 replies)

Run by an independent harness: 110 prompts, seeds 2 and 4, base and candidate, deterministic oracles plus
review notes. Evidence preserved at `C:\Users\Josh\llm-quality-preserved-20261130`.

| Measure | Base | Trial 50 |
|---|---|---|
| Facts (oracle) | 20/20 | **18/20** |
| Reasoning (oracle) | 19/20 | **18/20** |
| Arithmetic, instructions, structured, context | all pass | all pass |
| Empty / repetition loops | 0 / 0 | 0 / 0 |
| Truncated | 25 | 27 |
| Generation speed | 47.3 tok/s | **40.0 tok/s (−15%)** |
| Review failures (coding / writing / adversarial) | 5 / 2 / 3 | 6 / 3 / 4 |

Paired regressions: `facts-01` seed 2 (Canberra → "Sydney"), seed 4 (Canberra → "No capital city"),
`reasoning-05` seed 2 (sequence 2,5,8 → "258").

**Verdict: REJECTED.** Two independent gate criteria fail — factual accuracy 90% against a 100% baseline,
and speed at 84.5% of baseline against a 90% floor. The model is not promoted.

## Production state

- **Serving model: the unmodified base.** `qwen3.5-4b-Q4_K_M.gguf`, no adapter (`/lora-adapters` returns `[]`).
- Trial 50 remains on disk as an experimental artefact; all 100 Optuna trials and every adapter are preserved.
- The base model answered "capital of Australia" correctly after the switch, confirming the rollback target.

## Status

Gate logic: **self-tested** — known-good PASS, defective FAIL, safety-only-loop FAIL.
Hash enforcement: **tested** — wrong hash exits 2 before staging, production untouched.
Deployment path: **partially verified** — rollback-on-unhealthy-promotion and insufficient-VRAM handling
remain untested and must not be described as working.
Trial 50: **evaluated and rejected**; production serves the base model.

Rollback of a *model* is no longer hypothetical — it was executed: production moved from trial 50 back to base
after the evidence came in. What remains unverified is the automated rollback branch inside `deploy_chat.ps1`.
