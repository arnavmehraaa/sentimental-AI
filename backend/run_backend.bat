@echo off
setlocal
cd /d "%~dp0.."
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
  if errorlevel 1 exit /b 1
)
call .venv\Scripts\activate.bat
if errorlevel 1 exit /b 1
python -m pip install -r "%~dp0requirements.txt"
if errorlevel 1 exit /b 1
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
