$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path -Path .venv)) {
    python -m venv .venv
}
Write-Output "Activating virtualenv..."
. .\.venv\Scripts\Activate.ps1
python -m pip install -r "$PSScriptRoot\requirements.txt"
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
