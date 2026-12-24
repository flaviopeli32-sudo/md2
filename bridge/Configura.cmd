@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Installare Node.js 20 o successivo e riprovare & pause & exit /b 1)
node setup.cjs
pause
