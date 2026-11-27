@echo off
title Daftar Muhtarif Syria - Build Android Release for Google Play
cd /d "%~dp0"
where node >nul 2>nul || goto :nonode
call node tools\build-helper.js signing || goto :err
call node tools\build-helper.js license || goto :err
if not exist node_modules call npm install || goto :err
call npx cap sync android || goto :err
cd android
echo Building signed AAB + APK...
call gradlew.bat assembleRelease -PplayStore=false || goto :err
call gradlew.bat bundleRelease -PplayStore=true || goto :err
echo.
echo [OK] Google Play AAB : android\app\build\outputs\bundle\release\app-release.aab
echo [OK] Signed APK      : android\app\build\outputs\apk\release\app-release.apk
start "" "app\build\outputs"
pause
exit /b 0
:err
echo [X] Build failed - read the message above.
pause
exit /b 1
:nonode
echo [X] Node.js is not installed. Download Node.js 22 LTS from https://nodejs.org then run this file again.
pause
exit /b 1
