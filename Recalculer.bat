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
echo Recalcul scientifique des huit experiences Crosswalk.
%PY% -c "import torch, torchvision, cv2, ultralytics" >nul 2>&1
if errorlevel 1 (
  %PY% -m pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu || goto :failure
  %PY% -m pip install -r requirements-experiment.txt || goto :failure
)
%PY% setup_data.py --weights || goto :failure
%PY% experiment.py %* || goto :failure
echo Recalcul termine.
pause
exit /b 0

:failure
echo Echec. Consultez le message ci-dessus et README.md.
pause
exit /b 1
