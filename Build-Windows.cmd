@echo off
REM Doppelklick: baut Windows (Setup.exe x64 + ARM64) und Android (APK).
REM Optionen werden weitergereicht, z. B.:  Build-Windows.cmd -NoAndroid   oder   Build-Windows.cmd -Keystore C:\keys\release.jks
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-windows.ps1" %*
set EXITCODE=%ERRORLEVEL%
echo.
pause
exit /b %EXITCODE%
