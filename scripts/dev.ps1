$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$frontend = Join-Path $root 'frontend'

Start-Process -FilePath 'powershell.exe' -WorkingDirectory $root -ArgumentList @(
    '-NoExit',
    '-Command',
    'python -m uvicorn api.main:app --reload --port 8000'
)
Start-Process -FilePath 'powershell.exe' -WorkingDirectory $frontend -ArgumentList @(
    '-NoExit',
    '-Command',
    'npm run dev'
)

Write-Host 'EARLIER is starting:'
Write-Host '  Homepage:     http://localhost:5173/'
Write-Host '  Application:  http://localhost:5173/app'
Write-Host '  API docs:     http://localhost:8000/docs'
