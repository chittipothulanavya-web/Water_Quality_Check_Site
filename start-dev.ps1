# Start AquaSense AI (Backend FastAPI + Frontend Vite) on Windows PowerShell
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

if (-not (Test-Path $VenvPython)) {
    Write-Error "Python venv not found at $VenvPython. Create it first: python -m venv .venv"
    exit 1
}

Write-Host "Starting FastAPI backend on http://localhost:8000 ..." -ForegroundColor Cyan
$BackendCmd = "Set-Location '$BackendDir'; & '$VenvPython' -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

Write-Host "Starting Vite frontend on http://localhost:5173 ..." -ForegroundColor Cyan
$FrontendCmd = "Set-Location '$FrontendDir'; npm.cmd run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd

Write-Host "Both services launched in separate PowerShell windows." -ForegroundColor Green
