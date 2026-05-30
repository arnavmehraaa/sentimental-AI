# Backend (FastAPI)

Quick steps to run the backend locally (works after cloning from GitHub):

- Windows (PowerShell):

```powershell
cd backend
./run_backend.ps1
```

- Windows (cmd):

```cmd
cd backend
run_backend.bat
```

- macOS / Linux:

```bash
cd backend
./run_backend.sh
```

Notes:

- The scripts create/activate a `.venv` virtualenv, install packages from `requirements.txt`, then start the app with Uvicorn on port `8000` bound to `0.0.0.0` so `localhost` and `127.0.0.1` will work.
- The project entrypoint is `backend/main.py` — use `uvicorn backend.main:app` if you prefer manual control.
- If you record the screen, open `http://localhost:8000/docs` to show the API docs.
