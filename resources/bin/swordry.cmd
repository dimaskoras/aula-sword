@echo off
rem Swordry command-line launcher. Runs the CLI script with the app's own executable in Node mode,
rem so no separate Node.js install is needed. Usage: swordry help
setlocal
set "ELECTRON_RUN_AS_NODE=1"
"%~dp0..\..\Swordry.exe" "%~dp0..\cli\sword.js" %*
set "AULA_EXIT=%ERRORLEVEL%"
endlocal & exit /b %AULA_EXIT%
