@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
set "PY=py -3.12"
py -3.12 -V >nul 2>&1 || set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
%PY% -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>&1
if errorlevel 1 (
  echo Python 3.12 x64 est recommande. Consultez README.md.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" %PY% -m venv .venv || goto :failure
set "PY=.venv\Scripts\python.exe"
%PY% -c "import cv2, numpy" >nul 2>&1
if errorlevel 1 %PY% -m pip install -r requirements.txt || goto :failure
%PY% setup_data.py || goto :failure
%PY% server.py %* || goto :failure
exit /b 0

:failure
echo Echec. Consultez le message ci-dessus et README.md.
pause
exit /b 1
