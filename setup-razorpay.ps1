param(
  [ValidateSet('preview','production','')][string]$EnvName = '',
  [switch]$SkipBuild,
  [switch]$SkipDeploy,
  [switch]$LocalOnly
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

function Read-DevVars([string]$path) {
  $map = @{}
  if (!(Test-Path $path)) { return $map }
  Get-Content $path | ForEach-Object {
    $line = $_.Trim()
    if (!$line -or $line.StartsWith('#')) { return }
    $idx = $line.IndexOf('=')
    if ($idx -lt 1) { return }
    $k = $line.Substring(0,$idx).Trim()
    $v = $line.Substring($idx+1)
    $map[$k] = $v
  }
  return $map
}

$vars = Read-DevVars (Join-Path $root '.dev.vars')
$required = @('RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','SESSION_SECRET','APP_URL')
$missing = @()
$placeholders = @()
foreach ($k in $required) {
  $v = [string]$vars[$k]
  if ([string]::IsNullOrWhiteSpace($v)) { $missing += $k; continue }
  if ($v -match 'PASTE_|YOUR_|REPLACE_ME|example\.com') { $placeholders += $k }
}

Write-Host "== HireHive Razorpay/Referral setup =="
Write-Host "Project: $root"
Write-Host "Config: wrangler.jsonc (worker + D1 + assets)"

if ($missing.Count -gt 0 -or $placeholders.Count -gt 0) {
  Write-Host ""
  Write-Host "ACTION NEEDED: fill .dev.vars before deploy/testing." -ForegroundColor Yellow
  if ($missing.Count -gt 0) { Write-Host "Missing: $($missing -join ', ')" -ForegroundColor Yellow }
  if ($placeholders.Count -gt 0) { Write-Host "Still placeholders: $($placeholders -join ', ')" -ForegroundColor Yellow }
  Write-Host ""
  Write-Host "Where to get keys (TEST MODE first, never commit real values):"
  Write-Host " - RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET: Razorpay Dashboard -> Settings -> API Keys (Test mode)"
  Write-Host " - RAZORPAY_WEBHOOK_SECRET: Razorpay Dashboard -> Settings/Developers -> Webhooks (set the SAME secret here)"
  Write-Host "   Webhook URL (deployed): $($vars['APP_URL'])/api/payments/webhooks/razorpay"
  Write-Host " - SESSION_SECRET: long random string (32+ chars)"
  Write-Host ""
  Write-Host "After filling .dev.vars, run:"
  Write-Host "  ./setup-razorpay.ps1            # push secrets + build + deploy (top-level env)"
  Write-Host "  ./setup-razorpay.ps1 -EnvName production"
  Write-Host "  ./setup-razorpay.ps1 -LocalOnly  # local checks only"
  exit 2
}

if (-not $SkipBuild) {
  Write-Host "Running typecheck..." -ForegroundColor Cyan
  npx tsc --noEmit
  Write-Host "Running tests..." -ForegroundColor Cyan
  node --test tests/referrals.test.ts
  Write-Host "Running build..." -ForegroundColor Cyan
  npm run build
}

if ($LocalOnly -or $SkipDeploy) {
  Write-Host "Local checks done. Skipping deploy/secret push." -ForegroundColor Green
  exit 0
}

$envArg = @()
if ($EnvName -ne '') { $envArg = @('--env', $EnvName) }

$secretNames = @('RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','SESSION_SECRET','GEMINI_API_KEY','RESEND_API_KEY','ADMIN_PASSCODE')
foreach ($name in $secretNames) {
  $value = [string]$vars[$name]
  if ([string]::IsNullOrWhiteSpace($value) -or $value -match 'PASTE_|YOUR_|REPLACE_ME') { continue }
  Write-Host "Uploading secret: $name" -ForegroundColor Cyan
  $value | npx wrangler secret put $name @envArg | Out-Host
}

Write-Host "Deploying worker..." -ForegroundColor Cyan
if ($EnvName -eq '') {
  npx wrangler deploy --env="" | Out-Host
} else {
  npx wrangler deploy --env $EnvName | Out-Host
}

Write-Host "Done. Verify:" -ForegroundColor Green
Write-Host "  $($vars['APP_URL'])/api/health  (paymentConfigured/webhookConfigured should be true after secrets)"
Write-Host "  Webhook URL: $($vars['APP_URL'])/api/payments/webhooks/razorpay"