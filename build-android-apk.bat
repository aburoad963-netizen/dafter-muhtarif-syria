@echo off
title Daftar Muhtarif Syria - Build Android APK
cd /d "%~dp0"
where node >nul 2>nul || goto :nonode
call node tools\ensure-android-env.js || goto :err
if exist android\env.generated.bat call android\env.generated.bat
if not exist node_modules call npm install || goto :err
call npx cap sync android || goto :err
cd android
echo.
echo Building debug APK...
echo JAVA_HOME=%JAVA_HOME%
call gradlew.bat assembleDebug --no-daemon || goto :err
echo.
echo [OK] APK:
echo     android\app\build\outputs\apk\debug\app-debug.apk
if exist "app\build\outputs\apk\debug\app-debug.apk" (
  start "" "app\build\outputs\apk\debug"
)
pause
exit /b 0
:err
echo [X] Build failed. Open Android Studio once (SDK download), then run this file again.
pause
exit /b 1
:nonode
echo [X] Node.js is not installed. Download Node.js 22 LTS from https://nodejs.org then run this file again.
pause
exit /b 1
