@echo off
title Daftar Muhtarif Syria - Build Android Release
cd /d "%~dp0"
where node >nul 2>nul || goto :nonode
call node tools\ensure-android-env.js || goto :err
if exist android\env.generated.bat call android\env.generated.bat
call node tools\build-helper.js license || goto :err
if not exist android\keystore.properties (
  echo [!] android\keystore.properties is missing.
  echo     Creating a LOCAL sideload key for phone install (NOT for Google Play^).
  echo     For Google Play, replace it with your real keystore.properties + .jks
  call node tools\ensure-android-env.js --make-local-key || goto :err
)
call node tools\build-helper.js signing || goto :err
if not exist node_modules call npm install || goto :err
call npx cap sync android || goto :err
cd android
echo.
echo Building signed APK + AAB...
echo JAVA_HOME=%JAVA_HOME%
call gradlew.bat assembleRelease -PplayStore=false --no-daemon || goto :err
call gradlew.bat bundleRelease -PplayStore=true --no-daemon || goto :err
cd ..
call node tools\build-helper.js collect
echo.
echo [OK] Google Play AAB : android\app\build\outputs\bundle\release\app-release.aab
echo [OK] Signed APK      : android\app\build\outputs\apk\release\app-release.apk
if exist "android\app\build\outputs" start "" "android\app\build\outputs"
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
