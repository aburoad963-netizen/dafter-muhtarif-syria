@echo off
title Daftar Muhtarif Syria - Build Android APK
cd /d "%~dp0"
where node >nul 2>nul || goto :nonode
if not exist node_modules call npm install || goto :err
call npx cap sync android || goto :err
cd android
echo Building test APK - debug...
call gradlew.bat assembleDebug || goto :err
echo.
echo [OK] File: android\app\build\outputs\apk\debug\app-debug.apk
start "" "app\build\outputs\apk\debug"
pause
exit /b 0
:err
echo [X] Build failed. Make sure Android Studio is installed, or open the project with: npx cap open android
pause
exit /b 1
:nonode
echo [X] Node.js is not installed. Download Node.js 22 LTS from https://nodejs.org then run this file again.
pause
exit /b 1
