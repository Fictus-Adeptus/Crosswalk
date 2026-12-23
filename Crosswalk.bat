@echo off
cd /d "%~dp0"
setlocal
echo Crosswalk - Laboratoire de vision V46
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || goto :failure
)
.venv\Scripts\python.exe -c "import cv2, numpy" >nul 2>&1
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install numpy==1.26.4 opencv-python==4.11.0.86 || goto :failure
)
.venv\Scripts\python.exe setup_data.py || goto :failure
.venv\Scripts\python.exe server.py --port 8765
if errorlevel 1 goto :server_failure
goto :eof
:server_failure
echo Crosswalk utilise le port 8765. Fermez le programme qui occupe ce port, puis relancez.
pause
exit /b 1
:failure
echo Installation impossible. Consultez README.md.
pause
exit /b 1
