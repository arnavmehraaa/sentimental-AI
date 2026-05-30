@echo off
setlocal
if "%VIRTUAL_ENV%"=="" (
  python -m venv .venv
  call .venv\Scripts\activate.bat
)
python -m pip install -r "%~dp0requirements.txt"
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
