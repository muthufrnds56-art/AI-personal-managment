@echo off
if /I not "%~1"=="--" goto usage
if /I not "%~2"=="main:app" goto usage

cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m uvicorn main:app --app-dir backend --reload
) else (
    python -m uvicorn main:app --app-dir backend --reload
)
exit /b %errorlevel%

:usage
echo Usage: mp -- main:app
exit /b 1
