@echo off
chcp 65001 >nul
title Relais 240+
cd /d "%~dp0"
echo.
echo  ===============================================
echo   Relais 240+ : Twitch en differe sur ton PC
echo  ===============================================
echo.

rem ---- 1. Python -------------------------------------------------------
set "PY="
where py >nul 2>nul
if not errorlevel 1 set "PY=py -3"
if defined PY goto python_ok
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python"
if defined PY goto python_ok
echo [1/4] Python n'est pas installe : installation en cours...
winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
goto relaunch
:python_ok
echo [1/4] Python : OK

rem ---- 2. FFmpeg : recompression de la video ----------------------------
where ffmpeg >nul 2>nul
if not errorlevel 1 goto ffmpeg_ok
echo [2/4] FFmpeg n'est pas installe : installation en cours...
winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
goto relaunch
:ffmpeg_ok
echo [2/4] FFmpeg : OK

rem ---- 3. Cloudflared : adresse https gratuite pour ton telephone -------
set "CF=cloudflared"
where cloudflared >nul 2>nul
if not errorlevel 1 goto cf_ok
set "CF=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if exist "%CF%" goto cf_ok
set "CF=%ProgramFiles%\cloudflared\cloudflared.exe"
if exist "%CF%" goto cf_ok
echo [3/4] Cloudflared n'est pas installe : installation en cours...
winget install -e --id Cloudflare.cloudflared --accept-source-agreements --accept-package-agreements
goto relaunch
:cf_ok
echo [3/4] Cloudflared : OK

rem ---- 4. Le relais ------------------------------------------------------
if exist ".venv\Scripts\python.exe" goto venv_ok
echo [4/4] Preparation du relais, premiere fois seulement...
%PY% -m venv .venv
:venv_ok
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check --upgrade -r requirements.txt
if errorlevel 1 goto pip_error
echo [4/4] Relais : OK
echo.

start "Relais 240+ - serveur - ne pas fermer" ".venv\Scripts\python.exe" -m uvicorn relay:app --host 127.0.0.1 --port 8000
timeout /t 3 >nul

echo  -----------------------------------------------------------------
echo   Dans quelques secondes, une adresse va s'afficher ci-dessous,
echo   du type :  https://quelque-chose.trycloudflare.com
echo.
echo   Copie-la dans l'appli 240+ :  Donnees, Adresse du serveur
echo.
echo   Laisse les DEUX fenetres ouvertes tant que tu regardes.
echo   L'adresse change a chaque lancement.
echo  -----------------------------------------------------------------
echo.
"%CF%" tunnel --no-autoupdate --url http://127.0.0.1:8000
pause
exit /b

:relaunch
echo.
echo  Installation terminee. FERME cette fenetre et relance start-relay.bat.
pause
exit /b

:pip_error
echo  Erreur pendant l'installation des modules Python.
pause
exit /b
