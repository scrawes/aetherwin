# AetherWin — Windows 11 Build Helper Script
# Usage:
#   .\scripts\build.ps1          # Build production release executable & installers
#   .\scripts\build.ps1 -Dev     # Launch live development mode
#   .\scripts\build.ps1 -Test    # Run frontend typecheck + build + Rust unit tests

param(
    [switch]$Dev,
    [switch]$Test
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

if ($Test) {
    Write-Host "[1/3] Running TypeScript typecheck..." -ForegroundColor Cyan
    npm run typecheck
    Write-Host "[2/3] Building React production bundle..." -ForegroundColor Cyan
    npm run build
    Write-Host "[3/3] Running Rust unit tests..." -ForegroundColor Cyan
    Push-Location src-tauri
    cargo test
    Pop-Location
    Write-Host "All checks passed!" -ForegroundColor Green
    exit 0
}

if ($Dev) {
    Write-Host "Launching AetherWin in development mode..." -ForegroundColor Cyan
    npm run tauri dev
    exit 0
}

Write-Host "Building AetherWin release package (NSIS + MSI)..." -ForegroundColor Cyan
npm run tauri build
Write-Host "Build artifacts available in src-tauri\target\release\bundle\" -ForegroundColor Green
