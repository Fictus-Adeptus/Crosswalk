@echo off
cd /d "%~dp0"
setlocal
echo Recalcul scientifique des huit experiences Crosswalk.
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || goto :failure
)
.venv\Scripts\python.exe -c "import torch, cv2, ultralytics" >nul 2>&1
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu || goto :failure
  .venv\Scripts\python.exe -m pip install -r requirements.txt || goto :failure
)
.venv\Scripts\python.exe setup_data.py || goto :failure
.venv\Scripts\python.exe experiment.py || goto :failure
echo Recalcul termine. Demarrez Crosswalk.bat pour consulter les resultats.
pause
goto :eof
:failure
echo Le recalcul a rencontre une erreur. Consultez README.md.
pause
exit /b 1
