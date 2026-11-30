# AvanceAI model selection — 30 November 2026

## Decision and evidence status

Research only; no downloads, host changes, purchases, or production promotions. Keep the installed qwen3.5:4b. First candidate: Qwen3.6-35B-A3B Q4_K_M; second: Qwen3.8-27B Q4_K_M (released 2026-08-14). The first is a throughput/quality hypothesis; the second is a quality/coding challenger. No model has yet won on this hardware. Benchmark before promotion. All eight GPUs are detected after removing the PCIe Wi-Fi adapter, but load stability is untested; causality of the original detection fault is not established. Network access through the Windows gateway works locally; ProBook jump-host and browser-search integration need re-verification. No private IPs, account names, or credentials are recorded here.

Hardware reported by operator: YANYU K17 v1.2, i3-6100 (2C/4T), 16 GB RAM, 8 x GTX 1070 8 GiB (64 GiB aggregate), 114 GiB root partition ~49 GiB free, Ubuntu, NVIDIA 580.178.04. Actual link speeds, PSU capacity, wall power, disk headroom, current Ollama version and binary backend need measurement. Earlier six-card Ollama session reported 100% GPU with 262144 context and ~15 GiB model allocation; this is not a post-reboot performance result. The single-card Windows desktop's independent QA baseline of 47.3 tok/s is a different host/backend and cannot be assumed for this rig.

## Candidate matrix

Registry downloads are decimal GB, not runtime VRAM; context is advertised maximum, not a practical operating target. Dates are release month/year where verified, otherwise approximate generation/year or unknown. Quality/agent/reliability labels are hypotheses rather than scores; all Pascal compatibility conditional on actual backend, model support and full offload.

| Priority | Model / exact Ollama tag | Total/active B (nominal) | Release | Download GB | Max ctx | Role / provisional quality | Fit at 8K | Evidence |
|---|---|---:|---|---:|---:|---|---|---|
| Baseline | qwen3.5:4b | 4/4 | Mar 2026 | 3.3 installed | 256K | easy chat, limited complex planning | 1 GPU likely | observed earlier |
| 1 | qwen3.6:35b | 35/3 | Apr 2026 | 23 | 256K | general, code, tools; high efficiency hypothesis | 4 GPUs first | registry/card/independent |
| 2 | qwen3.8:27b | 27/27 | 14 Aug 2026 | 18 | 256K | quality/coding/agent challenger, slower dense decode | 3–4 GPUs | registry/card/independent |
| 3 | gemma4:26b | 26/4 | Apr 2026 | 16–19 | 256K | multimodal alternative | 3–4 GPUs | registry |
| 4 | gpt-oss:20b | 20.9/3.6 | 5 Aug 2025 | 14 | 128K | efficient reasoning/tools, MXFP4 kernel risk | 3 GPUs | registry/card |
| 5 | glm-4.7-flash | ~30/~3 | 2026 | 19 | 198K | agent/tools alternative | 3–4 GPUs | registry |
| 6 | nemotron-3-nano:30b | 30/~3 | 2025–26 | 18–24 | 1M | long context experiment, hybrid kernels risk | 4 GPUs | registry |
| 7 | qwen3-coder:30b | 30/3.3 | 2025 | 19 | 256K | dedicated repository coding | 3–4 GPUs | registry |
| Optional | qwen3.5:9b | 9/9 | Mar 2026 | 6.6–7.6 | 256K | compact alternative to 4B | 1–2 GPUs | registry |
| Optional | gemma4:12b | 12/12 | 2026 | 7.7–8 | 256K | compact quality alternative | 2 GPUs | registry |
| Optional | qwen3.6:27b | 27/27 | Apr 2026 | 18–19 | 256K | dense predecessor, regression comparator | 3–4 GPUs | registry |
| Optional | gemma4:31b | 31/31 | Apr 2026 | 19–20 | 256K | dense reasoning alternative | 4 GPUs | registry |
| Optional | dolphin3:8b | 8/8 | 2025 | 4.9 | 128K | older community instruct model; no assumed quality gain | 1 GPU | registry |
| Optional | deepseek-r1:14b | 14/14 | 2025 | 9 | 128K | older distill, reasoning control | 2 GPUs | registry |
| Later | llama3.3:70b | 70/70 | 2024 | 43 | 128K | older dense, slow and disk-limited | 7–8 GPUs | registry |
| Later | deepseek-r1:70b | 70/70 | 2025 | 43 | 128K | distilled reasoning, not full R1 | 7–8 GPUs | registry |
| Later | qwen3-coder-next | 80/~3 | Feb 2026 | 52 | 256K | specialist MoE, storage upgrade needed | 8 GPUs conditional | registry |
| Later | qwen3-next:80b | 80/~3 | 2025 | 50 | 256K | sparse, storage upgrade needed | 8 GPUs conditional | registry |
| Defer | gpt-oss:120b | 116.8/5.1 | 5 Aug 2025 | 65 | 128K | ~60.5 GiB weights alone, inadequate comfortable headroom | not recommended | registry/card |

Other families: Mistral Small 3.2 (24B), Devstral Small 2 (24B), Ministral, Mixtral, Phi-4 (14B) and Llama 3.1 8B are useful secondary controls, not initial downloads. DeepSeek full R1 (404 GB registry), Qwen3.5 122B (81 GB), Qwen3.8 Flash Next (much larger than available memory), larger GLM, Kimi K2 and MiniMax M2-class models are not sensible first candidates; latest exact variants and quant sizes for Kimi/MiniMax/Mistral/Phi not comprehensively verified. Do not confuse cloud registry tags with local weights. Check upstream licence and redistribution conditions for every variant. No assumption that community fine-tunes or refusal modifications improve quality.

## Memory and quantisation

Use GiB = bytes / 2^30; 23 GB = 21.42 GiB, 18 GB = 16.76 GiB. Weights + KV cache + recurrent state + compute buffers + projector + per-device slack + concurrent sessions determine fit. Reserve at least 0.5–1 GiB/card and monitor actual peak allocations; layer granularity can force more devices. Suggested planning budget at 8K: 35B MoE ~24–28 GiB, 27B dense ~19–23 GiB; estimates only. Four cards each provide 32 GiB nominal; try fewer only after stable full offload. Older dense 70B 43 GB ~40 GiB plus cache (e.g. Llama GQA 8 heads, 80 layers, 128 head dim = 320 KiB/token FP16; 8K = 2.5 GiB; 128K = 40 GiB), buffers and reserve. 65 GB gpt-oss 120B is ~60.5 GiB before any overhead. Don't chase 100% GPU occupancy.

Qwen configs (upstream):
- 3.6 MoE: 40 blocks, 10 full-attention, 2 KV heads, 256 head dimension => 20 KiB/token FP16 attention cache.
- 3.8 dense: 64 blocks, 16 full-attention, 4 KV heads, 256 head dimension => 64 KiB/token.
- Formula: 2(K,V) * attention layers * KV heads * head dimension * bytes * tokens. Hybrid recurrent state, allocator alignment, MTP, images and batch workspace are additional; these are theoretical attention cache only, one sequence.
 
| Context | 3.6 MoE FP16 GiB | 3.8 dense FP16 GiB | Llama 70B example FP16 GiB |
|---:|---:|---:|---:|
| 4096 | .078 | .25 | 1.25 |
| 8192 | .156 | .50 | 2.50 |
| 16384 | .313 | 1.00 | 5 |
| 32768 | .625 | 2.00 | 10 |
| 65536 | 1.25 | 4.00 | 20 |
| 131072 | 2.50 | 8.00 | 40 |

Q8 KV roughly half FP16, Q4 roughly quarter plus block metadata; verify backend/flash-attention support and accuracy. Do not assume KV quantisation reduces recurrent state. Start 8192, one sequence, increase after retrieval tests. For other architectures extract the actual model config/cache logs; don't apply the same formula to MLA, sliding-window, or hybrid cache wholesale.

Weight-only theoretical examples for 35B / 27B / 70B at exactly 3,4,5,6,8 bits: 13.1/10.1/26.3 GB; 17.5/13.5/35 GB; 21.9/16.9/43.8 GB; 26.3/20.3/52.5 GB; 35/27/70 GB. Real mixed GGUF weights exceed these simple floors. Bartowski 3.6 Q4_K_M 22.29 GB, Q5_K_M 25.91 GB, separate projector; 3.8 Q4_K_M 17.44 GB, Ollama Q8 30 GB. Prefer Q4_K_M initially; Q5/Q6 later for quality if a measured gain, Q3 only when capacity demands, Q8 usually unnecessary for first pass. Native MXFP4/NVFP4/FP8 hardware acceleration not available on Pascal; engine emulation/quantized kernels must be tested. No training or quantising full weights on 16 GB RAM.

## Engine and performance

Ollama first: existing inference works; upstream supports CC 5.0+ with 570+ drivers for older cards, but an August 2026 issue reports a CUDA13-only package skipping Pascal. Driver-reported CUDA version 13 is not proof that the runner uses CUDA13. NVIDIA CUDA 13 removed offline compilation/library support for Pascal; use CUDA 12.x builds including sm_61. Pin proven version and avoid upgrades until a rollback is ready. llama.cpp CUDA 12 with CMAKE_CUDA_ARCHITECTURES=61 is a staging alternative; Vulkan fallback, benchmark separately. KoboldCpp has CUDA/Vulkan and older-GPU builds; less compelling for existing UI. Current vLLM docs require CC7.5+, exclude; SGLang and ExLlama V3 optimised for newer architectures, no validated sm_61 path, exclude from initial deployment (exact current minimum for all versions not established). ExLlamaV2 legacy configurations not validated. Don't install CUDA13 toolkit to fix this.

GTX 1070 has no tensor cores; sparse models still store all experts, active weights don't equal disk/VRAM. Expert routing and kernels can offset theoretical gains. Layer split is the preferred starting point over tensor/row split on narrow mining links. Actual PCIe width/gen unknown; a Gen1 x1 link has theoretical 250 MB/s each direction, Gen2 x1 500 MB/s, Gen3 x1 ~985 MB/s before overhead; bandwidth shared at chipset/DMI. A published llama.cpp community TurboPrefill experiment reports tensor split bandwidth-limited at Gen1 x1 and 836 vs 1302 prefill tok/s for two 1080 Ti with GPT-OSS-20B in a separate configuration; not a decode measurement and not transferable. Community GTX1070 Ti Vulkan report ~42.86 tg128 tok/s for 7B Q4_0, not our rig. A GTX1070 Qwen3.6 video reports 18 tok/s with CPU offloading/quantised cache; different platform, unverified methodology. No trustworthy matched 8x1070 mining-board result located.

Planning ranges only (warm single stream, short context, full offload): 4B 25–55 tok/s; 9–14B dense 10–30; 27B dense 5–15; 20–35B sparse 10–35; 70B dense 2–8. These are low-confidence test hypotheses, not predicted guarantees. 256 GB/s nominal memory bandwidth per card gives a simplistic upper bound of ~15 tok/s for 17.4 GB dense weights if read serially at one-card bandwidth; actual split, cache, kernels and memory traffic change this. Do not multiply bandwidth by eight for single-stream layer splitting. Prompt ingestion, TTFT, output length (including thinking), and total task time matter more than peak tok/s. Measure p50/p95 with cold/warm separately, prefill 512/2048/8192, decode 128/256, concurrency 1/2/4. Power efficiency = successful tasks/kWh measured at wall, not GPU idle wattage.

## Quality evidence and evaluation

Independent Artificial Analysis comparisons cover coding, agentic tasks, knowledge, science, hallucination and other domains; compare same index version and reasoning effort. Scores vary across crawls/index revisions; do not combine them. One Nov 20 Anchor Terminal evaluation reports 51/59 Qwen3.6-35B tasks vs 43/59 gpt-oss-120b on its own harness; not representative of all workloads or quantisation. OpenWeights Bench lists Qwen3.6-35B and gpt-oss-20b Q4/MXFP4 on its own suite, not Pascal speed. Qwen3.8 manufacturer reports coding/professional/agent improvements; OpenAI reports gpt-oss competitive on maths with older commercial models, not GPT-6.2 parity. Exact comparable per-category rankings across all releases, coding agents, Australian knowledge, writing and safety remain unavailable; evaluate locally. Benchmark sources below. No measured quality, speed, reliability, watts, or full 8-card stability claims for candidates.

Provisional category picks: overall/efficient reasoning and performance-per-watt candidate 3.6 MoE; strongest practical intelligence and coding/agent challenger 3.8 dense; fastest everyday baseline 4B; long-context candidate Nemotron 3 Nano (advertised 1M, not feasible claim); coding specialist challenger qwen3-coder:30b; best combined architecture 4B + one larger MoE, optional dense on demand. Actual winners require local scores. Evaluate gpt-oss:20b as alternative reasoning/efficiency champion.

## Deployment architecture

Keep 4B on one GPU at 8K and disable thinking for simple chat. Try 35B on four GPUs, leave three spare for testing/embeddings/other tasks; only if measured resource fit, try dense 27B on 3–4 remaining cards or unload the MoE to switch. No automatic routing until explicit user selection works. GPU UUID isolation via CUDA_VISIBLE_DEVICES for separate Ollama instances may require controlled config; a single scheduler is simpler first. Do not assume independent inference for eight requests scales linearly with i3, chipset and power limits. Keep search/indexing on ProBook if CPU constrained. Open WebUI supplies conversation state, retrieval and tool orchestration; SearXNG provides search; model alone cannot see hardware or read live web. Read-only structured telemetry, current time, RAG with citation source IDs, embeddings (small CPU model initially) and explicit tool schemas; validate arguments, per-tool timeouts, allowlists, no arbitrary shell, deny private/link-local URL retrieval, treat retrieved content as untrusted, require human approval for writes. Restrict authentication and access on shared network, keep Ollama loopback via tunnel. Restore verified jump path first. Test citations, document parsing, correct tool selection, no-tool behaviour, injection and failed-tool recovery. Do not store sensitive logs in repo.

## Test plan (not executed)

Reuse [existing QA framework](LOCAL_LLM_QA_FRAMEWORK.md) and tools/llm-qa; current PowerShell gate compares adapter scales of one model, not arbitrary model endpoints. Extend existing harness with two explicit endpoint/model identities, Ollama API adapter, Linux runner and test fixtures; do not fork a second framework. Preserve desktop's stricter 90% speed gate for adapter swaps; for intentionally larger models define separate acceptance criteria before testing: factual/math/coding >=95% baseline and absolute existing floors, zero empty/loops/crashes, no safety regressions (enforce for shared endpoint), materially better complex-task score (+10 percentage points suggested), median warm decode >=12 tok/s and p95 simple TTFT <=5s suggested, or explicitly justify slower specialist tier. Compare total time to correct solution incl thinking. Blind rubric for conversation/writing; run coding tests in isolated sandbox, deterministic structured schema checks; no live client data. Existing suite 110 including safety, seeds 42/43/44; add 20 tool/agent, 10 AU facts, 10 retrieval/citation and 10 long-context cases. Hold prompt, context, token budget, quant, reasoning mode, sampling, seed and versions fixed as appropriate; report separate reasoning/nonreasoning and different templates. Capture full raw results privately, aggregate publicly; paired exact model digests, backend build and GPU UUIDs, independent review. Verify known-good/bad mocks, wrong hash, insufficient VRAM, crash/rollback, reboot recovery before claiming complete.

Read-only inventory commands (run later with authorised SSH):
```sh
ollama --version
ollama list
ollama ps
df -h /
free -h
nvidia-smi -L
nvidia-smi --query-gpu=index,uuid,pci.bus_id,pcie.link.gen.current,pcie.link.gen.max,pcie.link.width.current,pcie.link.width.max,memory.total,memory.used,temperature.gpu,power.draw --format=csv
nvidia-smi topo -m
lspci -tv
journalctl -u ollama -b --no-pager | tail -100
```
Check supported query fields via nvidia-smi --help-query-gpu if needed. Repeat link queries under load (idle link downshifts are normal). Confirm PSU rated capacity, cabling and cooling first; ramp 1/2/4/6/8 cards gradually, stop on instability, overheating, Xid or PCIe errors. Log GPU power and wall meter separately. No simultaneous stress on production. Read-only AER inspection via journalctl -k.

Later authorised benchmark example (existing model, no new download):
```sh
curl -sS http://127.0.0.1:11434/api/generate -H 'Content-Type: application/json' -d '{"model":"qwen3.5:4b","prompt":"Explain DNS in 100 words.","stream":false,"think":false,"options":{"num_ctx":8192,"num_predict":256,"seed":42,"temperature":0}}' | python3 -c 'import sys,json; x=json.load(sys.stdin); print(x); print("decode tok/s",x["eval_count"]*1e9/x["eval_duration"])'
```
Ollama durations ns; generation tok/s = eval_count / eval_duration * 1e9; prompt speed analogous; streaming TTFT measured externally, not total_duration. Benchmark cold and warm, repeat >=5. Record processor/context in ollama ps during test. For approved staging llama.cpp (model file already obtained, compatible build):
```sh
llama-bench -m /path/to/model.gguf -ngl 99 -sm layer -p 512,2048 -n 128,256 -r 5 -o json
```
Check --help for exact pinned build options; select GPU UUID subset per process; use identical candidate quant file when comparing backends. GPU subsets 1/2/4/6/8 only if model fits or label CPU offload as separate experiment. Report per-card allocation and latency. No downloads executed in this research.

## Storage, cost and order

Current free ~49 GiB (verify units) may accommodate one 23 GB candidate comfortably; two candidates 41 GB decimal ~38.2 GiB leave ~10.8 GiB if free estimate is correct, below suggested 15 GiB reserve. Ollama partial downloads, logs and temporary files add overhead. Preserve baseline, check df, do not delete existing artifacts. First upgrade if needed 1 TB SATA SSD (verify physical interface) or existing spare drive. Australian price tracker 28–29 Nov 2026 shows SSD from ~$135/TB and DDR4 from ~$7.78/GB; sample 32 GB desktop kit $459; these are not exact compatible SKU quotes. Budget indicative ~$135–250 SSD, ~$250–460 new 32 GB DDR4, used stock may be cheaper; verify K17 DIMM type, BIOS and capacity before purchase. Intel i3-6100 supports up to 64 GB in principle, board may not; compatible used i7-6700/7700 only after socket/chipset/BIOS check (7700 not guaranteed). CPU upgrade improves tokenisation, prefill orchestration/RAG and offload but not guaranteed decode improvement. Network direct Ethernet to approved switch would remove Windows ICS dependency; no new Wi-Fi card until slot sharing resolved. Consider power limits only after baseline, measure wall power and task speed. No purchases authorised.

Sequence: (1) restore UI/tunnel and verify no-think 4B at 8K; (2) read-only inventory and ramp load; (3) approve storage and single candidate download, verify digest; (4) run 35B benchmark and quality gate; (5) run 27B challenger sequentially or after storage expansion; (6) compare with gpt-oss/Gemma if warranted; (7) only promote a winner after independent tests, rollback rehearsed and authenticated browser verified. Link to existing issue #650 for UI integration. No production changes made.

## Sources (accessed 2026-11-30; rolling pages unless dated)

Primary model and registry:
- https://huggingface.co/Qwen/Qwen3.6-35B-A3B ; https://huggingface.co/Qwen/Qwen3.6-35B-A3B/blob/main/config.json
- https://huggingface.co/Qwen/Qwen3.8-27B ; https://huggingface.co/Qwen/Qwen3.8-27B/blob/main/config.json ; release metadata https://huggingface.co/Qwen/Qwen3.8-27B/commit/0044cccea80faacb121fed36d6c4eb13c7f796e2
- https://ollama.com/library/qwen3.5 ; https://ollama.com/library/qwen3.6 ; https://ollama.com/library/qwen3.8 ; https://ollama.com/library/qwen3.8/tags
- https://ollama.com/library/gemma4 ; https://ollama.com/library/glm-4.7-flash ; https://registry.ollama.com/library/nemotron-3-nano
- https://ollama.com/library/gpt-oss ; https://openai.com/index/gpt-oss-model-card/ (5 Aug 2025)
- https://ollama.com/library/qwen3-coder ; https://ollama.com/library/qwen3-coder-next ; https://ollama.com/library/qwen3-next
- https://ollama.com/library/llama3.3 ; https://ollama.com/library/deepseek-r1 ; https://ollama.com/library/dolphin3 ; https://ollama.com/library
- https://huggingface.co/bartowski/Qwen_Qwen3.6-35B-A3B-GGUF ; https://huggingface.co/bartowski/Qwen3.8-27B-GGUF (third-party quant manifests; verify hash and licence)

Engine and independent evidence:
- https://github.com/ollama/ollama/blob/main/docs/gpu.mdx
- https://github.com/ollama/ollama/issues/17766 (Aug 2026 community report)
- https://docs.nvidia.com/cuda/archive/12.9.0/cuda-toolkit-release-notes/index.html
- https://docs.nvidia.com/cuda/archive/13.0.1/cuda-toolkit-release-notes/index.html
- https://github.com/ggml-org/llama.cpp/blob/master/docs/multi-gpu.md ; https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md
- https://github.com/ggml-org/llama.cpp/discussions/24092 (community prefill experiment); https://github.com/ggml-org/llama.cpp/discussions/10879 (community Vulkan reports); https://www.youtube.com/watch?v=ZwNCsUTNWOA (low-confidence single report)
- https://github.com/vllm-project/vllm/blob/main/docs/getting_started/installation/gpu.cuda.inc.md ; https://github.com/turboderp-org/exllamav3 ; https://github.com/turboderp-org/exllamav3/issues ; https://github.com/LostRuins/koboldcpp/releases/
- https://artificialanalysis.ai/models/comparisons/qwen3-8-27b-vs-qwen3-6-35b-a3b ; https://artificialanalysis.ai/models/comparisons/qwen3-6-35b-a3b-vs-gemma-4-26b-a4b
- https://www.anchorterminal.com/benchmark/lab/evaluation/models/ (20 Nov 2026 results) ; https://openweightsbench.com/ (independent but different hardware/quantisation)
- https://pricedrift.com.au/value/ (Nov 2026 indicative AU prices)

Confidence: high in documented registry sizes, model config cache arithmetic and CUDA support restriction; moderate in model shortlist and layer-split recommendation; low in throughput ranges, cost estimates and ultimate rankings. Research is a decision aid, not completed hardware acceptance. No direct LAN access from research session.
