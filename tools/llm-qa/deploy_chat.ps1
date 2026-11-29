param(
    [Parameter(Mandatory = $true)][string]$CandidateLora,
    [double]$CandidateScale = 1.0,
    [string]$BaseModel = 'C:\models\qwen3.5-4b-Q4_K_M.gguf',
    [string]$Runner = 'C:\models\run_server.ps1',
    [string]$Gate = 'C:\models\gate\run_gate.ps1',
    [string]$GateDir = 'C:\models\gate',
    [string]$TaskName = 'LlamaChatServer',
    [int]$ProdPort = 8080,
    [int]$StagingPort = 8081,
    [int[]]$Seeds = @(42, 43, 44),
    [string]$ExpectedSha256 = '',
    [string]$ExpectedBaseSha256 = '',
    [string]$ManifestPath = '',
    [switch]$SkipGate
)
$ErrorActionPreference = 'Stop'
$exe = 'C:\models\llama\bin\llama-server.exe'
$log = 'C:\models\llama-server.log'
$verifiedPath = Join-Path $GateDir 'verified.json'

function Test-Health([int]$p) {
    try { return ((Invoke-WebRequest "http://127.0.0.1:$p/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) } catch { return $false }
}

function Write-Runner([string]$lora) {
    $text = @"
`$env:LLAMA_ARG_REASONING = 'off'
`$a = @('-m','$BaseModel','--lora','$lora','-ngl','99','-c','8192','--host','0.0.0.0','--port','$ProdPort','--jinja')
Start-Process -FilePath '$exe' -ArgumentList `$a -RedirectStandardOutput '$log' -RedirectStandardError '$log.err' -WindowStyle Hidden
"@
    Set-Content -LiteralPath $Runner -Value $text -Encoding UTF8
}

function Stop-Staging {
    Get-Process llama-server -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe } |
        ForEach-Object {
            $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.Id)" -ErrorAction SilentlyContinue).CommandLine
            if ($cmd -and $cmd.Contains("--port $StagingPort")) { Stop-Process -Id $_.Id -Force }
        }
}

# ---- prerequisites -------------------------------------------------------
foreach ($f in @($exe, $BaseModel, $Gate)) {
    if (-not (Test-Path -LiteralPath $f)) { throw "missing prerequisite: $f" }
}
if (-not (Test-Path -LiteralPath $CandidateLora)) { throw "candidate not found: $CandidateLora" }

$candHash = (Get-FileHash -LiteralPath $CandidateLora -Algorithm SHA256).Hash
$baseHash = (Get-FileHash -LiteralPath $BaseModel -Algorithm SHA256).Hash

# Hash enforcement: a trusted manifest, an explicit expectation, or both. Fail before staging so a
# swapped artefact can never reach a GPU process.
if ($ManifestPath) {
    if (-not (Test-Path -LiteralPath $ManifestPath)) { throw "manifest not found: $ManifestPath" }
    $man = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
    if ($man.base_sha256) { $ExpectedBaseSha256 = $man.base_sha256 }
    if ($man.adapter_sha256) { $ExpectedSha256 = $man.adapter_sha256 }
}
if ($ExpectedBaseSha256 -and $baseHash -ne $ExpectedBaseSha256.ToUpper()) {
    "BLOCKED: base hash mismatch"
    "  expected $($ExpectedBaseSha256.ToUpper())"
    "  actual   $baseHash"
    exit 2
}
if ($ExpectedSha256 -and $candHash -ne $ExpectedSha256.ToUpper()) {
    "BLOCKED: candidate hash mismatch"
    "  expected $($ExpectedSha256.ToUpper())"
    "  actual   $candHash"
    exit 2
}
"hash check: OK"
"candidate : $CandidateLora"
"sha256    : $candHash"
"base      : $BaseModel"
"base hash : $baseHash"

# ---- stage candidate on an isolated port (production untouched) ----------
Stop-Staging
Start-Sleep -Seconds 1
$a = @('-m', $BaseModel, '--lora', $CandidateLora, '-ngl', '99', '-c', '4096',
       '--host', '127.0.0.1', '--port', "$StagingPort", '--jinja')
$staging = Start-Process -FilePath $exe -ArgumentList $a -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $GateDir 'staging.log') `
    -RedirectStandardError (Join-Path $GateDir 'staging.log.err')

$up = $false
for ($i = 0; $i -lt 90; $i++) { Start-Sleep -Seconds 2; if (Test-Health $StagingPort) { $up = $true; break } }
if (-not $up) { throw "staging server failed to start on port $StagingPort" }
"staging up on $StagingPort"

# ---- gate ----------------------------------------------------------------
if ($SkipGate) {
    "WARNING: -SkipGate set; no quality verification performed" 
    $gateExit = 0
} else {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $Gate `
        -Url "http://127.0.0.1:$StagingPort" -CandidateScale $CandidateScale `
        -Seeds $Seeds -BaseModel $BaseModel -Adapter $CandidateLora
    $gateExit = $LASTEXITCODE
}
$report = Get-ChildItem (Join-Path $GateDir 'reports') -Filter 'gate-*.json' -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
$reportPath = if ($report) { $report.FullName } else { $null }
"gate report: $reportPath"

Stop-Staging
Start-Sleep -Seconds 2

if ($gateExit -ne 0) {
    "GATE FAILED - production server left unchanged"
    if (-not (Test-Health $ProdPort)) {
        "warning: production server is not responding on $ProdPort"
    }
    exit 1
}

# ---- promote -------------------------------------------------------------
"GATE PASSED - promoting to production"
if (Test-Path -LiteralPath $Runner) { Copy-Item -LiteralPath $Runner -Destination "$Runner.prev" -Force }
Write-Runner $CandidateLora

Get-Process llama-server -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $exe } | Stop-Process -Force
Start-Sleep -Seconds 2
schtasks /Run /TN $TaskName | Out-Null

$ok = $false
for ($i = 0; $i -lt 90; $i++) { Start-Sleep -Seconds 2; if (Test-Health $ProdPort) { $ok = $true; break } }

if (-not $ok) {
    "promotion unhealthy - rolling back to last verified model"
    $prev = $null
    if (Test-Path -LiteralPath $verifiedPath) { $prev = (Get-Content $verifiedPath -Raw | ConvertFrom-Json).adapter }
    if ($prev -and (Test-Path -LiteralPath $prev)) {
        Write-Runner $prev
        schtasks /Run /TN $TaskName | Out-Null
        for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 2; if (Test-Health $ProdPort) { break } }
        "rolled back to $prev"
    } else {
        throw 'promotion failed and no verified model recorded'
    }
    exit 1
}

$entry = [ordered]@{
    adapter = $CandidateLora; adapter_sha256 = $candHash; base = $BaseModel; base_sha256 = $baseHash
    scale = $CandidateScale; verified_at = (Get-Date).ToString('o'); suite_version = '2.0.0'
    gate_report = $reportPath; seeds = $Seeds
}
$entry | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $verifiedPath -Encoding UTF8
"PRODUCTION: $CandidateLora at scale $CandidateScale"
"verified manifest: $verifiedPath"
exit 0
