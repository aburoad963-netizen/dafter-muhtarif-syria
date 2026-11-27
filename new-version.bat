@echo off
title Daftar Muhtarif Syria - New Version
cd /d "%~dp0"
where node >nul 2>nul || goto :nonode
set "V="
set /p "V=Type the new version number, example 1.1.0 : "
if "%V%"=="" goto :empty
call node tools\release.js %V% || goto :err
echo.
echo [OK] Version %V% applied to Android.
echo      Now write the changes in CHANGELOG.md then run build-android-apk.bat
pause
exit /b 0
:empty
echo [X] No version typed.
pause
exit /b 1
:err
echo [X] Wrong format. Example: 1.1.0
pause
exit /b 1
:nonode
echo [X] Node.js is not installed. Download Node.js 22 LTS from https://nodejs.org then run this file again.
pause
exit /b 1
