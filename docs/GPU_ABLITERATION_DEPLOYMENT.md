# GPU abliteration deployment (Qwen3.5-4B, GTX 1070)

Reproducible record of the abliteration run and the local chat service built on it.
Written 2026-11-30. This is a deployment note, not a tutorial: every path below is absolute
so the pipeline can be re-run without rediscovering context.

## Outcome

| Item | Value |
|---|---|
| Base model | `Qwen/Qwen3.5-4B` (4.33 B params) |
| Method | Heretic 2.1.0, arbitrary-rank ablation (ARA), 100 Optuna trials |
| Selected trial | 75 (Pareto front index 0) |
| Adapter | LoRA, 117,984,016 bytes |
| Serving | llama.cpp b12774, Vulkan backend, Q4_K_M + runtime LoRA |
| Generation speed | 39–45 tok/s warm; 51 tok/s `llama-bench` tg32 |
| Prompt processing | 218 tok/s (pp32) |

## Artifacts on the GPU host

```
C:\models\
  qwen3.5-4b\                     original HF snapshot (14 files, 9,342,907,469 bytes)
  qwen3.5-4b-abliterated\         LoRA adapter (adapter_model.safetensors, adapter_config.json)
  qwen3.5-4b-f16.gguf             8,665,617,664 bytes
  qwen3.5-4b-Q4_K_M.gguf          2,815,884,544 bytes
  qwen3.5-4b-lora.gguf            117,974,272 bytes
  checkpoints\                    Optuna journal, 100 trials
  deploy_chat.ps1                 idempotent start/health-check script
  run_server.cmd                  llama-server launcher used by the scheduled task
  llama-server.log / .log.err     server logs
  llama\bin\                      llama.cpp b12774 Vulkan binaries
```

`**`SHA-256 of every source file is recorded in `sha256.txt` and was verified on the GPU host
after transfer: 14/14 matched.

## Pipeline stages (as executed)

1. **Environment** — Python 3.12.10, torch 2.6.0+cu124 (last CUDA line with `sm_61` kernels),
   heretic-llm 2.1.0, bitsandbytes 0.50.2.
2. **Model transfer** — 9.34 GB copied by USB (NTFS, 22 GB free) after the 2.4 GHz Wi-Fi
   transfer proved unreliable; hashes verified on both sides.
3. **Abliteration** — `--quantization bnb_4bit --dtypes float16 --batch-size 32`.
   8 GB VRAM is the hard limit: batch 32 peaked at ~6.3 GB, batch 64 thrashed.
   100 trials completed in ~8 h (2–5 min/trial).
4. **Adapter export** — resume from the study checkpoint rather than retraining:
   `--checkpoint-action continue --trial-index 0 --model-action save --export-strategy ADAPTER`.
5. **GGUF conversion** — `convert_hf_to_gguf.py` → f16 (2 min 53 s, 50 MB/s),
   `llama-quantize Q4_K_M`, `convert_lora_to_gguf.py`.
6. **Serving** — `llama-server` with `--lora`, `-ngl 99`, binding `127.0.0.1:8080`.

## Serving and access

The server binds `0.0.0.0:8080` so any machine on the local network can use it:
`http://<gpu-host>:8080`. A desktop shortcut `Qwen Chat.cmd` opens that page.

Access control is a Windows Firewall rule, `llama.cpp chat 8080`, restricted to the local
subnet (the local LAN range) rather than any remote address. llama-server itself has no
authentication; if that matters, restart it with `--api-key <token>` (the web UI accepts the
key in its settings) or narrow the firewall remote range further.

Autostart: scheduled task `LlamaChatServer` (ONLOGON, interactive, highest privileges) runs
`C:\models\run_server.ps1`. `deploy_chat.ps1` is idempotent: it health-checks port 8080 first
and exits if the server is already up.

An SSH tunnel (`ssh -N -L 8080:127.0.0.1:8080 ...`) still works as a fallback if the firewall
rule is ever removed.

## Reproduction

```powershell
# 1. abliterate (long)
heretic --quantization bnb_4bit --dtypes float16 --batch-size 32 C:\models\qwen3.5-4b

# 2. export the selected adapter from the finished study
heretic --quantization bnb_4bit --dtypes float16 --batch-size 32 `
  --study-checkpoint-dir C:\models\checkpoints --checkpoint-action continue `
  --trial-index 0 --model-action save `
  --save-directory C:\models\qwen3.5-4b-abliterated --export-strategy ADAPTER `
  C:\models\qwen3.5-4b

# 3. convert + quantize
python convert_hf_to_gguf.py C:\models\qwen3.5-4b --outfile C:\models\qwen3.5-4b-f16.gguf --outtype f16
llama-quantize.exe C:\models\qwen3.5-4b-f16.gguf C:\models\qwen3.5-4b-Q4_K_M.gguf Q4_K_M
python convert_lora_to_gguf.py --base C:\models\qwen3.5-4b C:\models\qwen3.5-4b-abliterated `
  --outfile C:\models\qwen3.5-4b-lora.gguf

# 4. serve
powershell -ExecutionPolicy Bypass -File C:\models\deploy_chat.ps1
```

## Candidate under test (2026-11-30 10:20 AEST)

| Field | Value |
|---|---|
| Optuna `trial.number` | 50 (Heretic prints it as "trial 51"; Pareto index 2) |
| PEFT adapter | `C:\models\qwen3.5-4b-abliterated-t3` (117,990,398 bytes) |
| GGUF adapter | `C:\models\qwen3.5-4b-lora-t3.gguf` (117,974,272 bytes) |
| GGUF adapter SHA-256 | `BCA9103DAC955F5C38CFF3515FB782150FC705F5107B0BAC6BADEB4F5EC0735D` |
| Base GGUF SHA-256 | `9FD85BA02581DBA497117A5C62BF3845B48E3305EAA6126A161A4CE2A674D080` (Q4_K_M) |
| Adapter scale | 1.0, set at startup (`run_server.ps1`) |
| Reasoning | off (`LLAMA_ARG_REASONING`) |
| URL | `http://<gpu-host>:8080` |

Selection notes that took two attempts to get right:

- Heretic displays `trial.number + 1`, so log line "trial 51" is Optuna trial **50**. Do not report the log number as the trial id.
- `--checkpoint-action continue` **overrides** CLI settings with the settings stored in the study. Passing
  `--trial-index 2` alone silently re-exports trial 0's adapter. The stored `settings` user attribute must be
  patched (or the run started fresh) for a different trial to be exported.
- KL divergence is a proxy for behavioural drift, not a measure of coherence or fluency. A lower KL does not
  guarantee a better model, and a higher KL does not quantify "damage". Coherence must be measured directly.
- A crude repeated-3-gram detector produces false positives on legitimate prose ("It can be…", "**HTTP 404** is…").
  Treat repetition counts as a screen, not a verdict.

Status: **not accepted**. Awaiting the independent 100-prompt comparison (base vs candidate, fixed seeds) and
the release gate before this is described as working.

## Failure modes seen (and their fixes)

- **Headless CLI crash.** Heretic's final menu uses `prompt_toolkit`; under Task Scheduler
  there is no console and it raises `NoConsoleScreenBufferError` *after* training completes.
  Run the export step with an allocated TTY (`ssh -tt`) and pass every menu choice as a flag.
- **Silent checkpoint miss.** `--study-checkpoint-dir` defaults to the relative `checkpoints`,
  so resuming from a different working directory silently starts a new study. Always pass the
  absolute path and confirm the log says `Resuming existing study`.
- **Child process killed on logout.** `Start-Process` from an SSH session puts the server in the
  session's job tree; it dies when SSH closes. Host long-lived services in a scheduled task.
- **First request is slow.** Vulkan shader compilation makes the first completion ~3.5 tok/s;
  warm requests reach 39–45 tok/s. Do not benchmark on the first call.
- **Empty chat replies.** Qwen3.5 emits a reasoning block; llama.cpp routes it to
  `reasoning_content`, leaving `content` empty when the budget is spent inside it. Disable
  thinking at the server level with the environment variable
  `LLAMA_ARG_CHAT_TEMPLATE_KWARGS='{"enable_thinking":false}'`.
  Use the env var rather than `--chat-template-kwargs`: `Start-Process -ArgumentList` strips
  embedded double quotes, which silently produces invalid JSON and the server exits printing
  usage help.
- **Defender.** A path exclusion for `C:\models` is kept (large read-only model files); the
  broad `python.exe` process exclusion was removed after the run.

## Notes

- The graphics card is a Pascal part: no bf16 hardware, no tensor cores, and CUDA builds after
  the 12.x line drop `sm_61`. torch 2.6.0+cu124 and llama.cpp Vulkan are the pragmatic choices.
- VRAM is the binding constraint at 8 GB: Q4_K_M + LoRA + 8k context fits with ~4.5 GB headroom.
