@echo off
title Long Overdue host
cd /d "%~dp0"
if not exist node_modules\ws call npm install
echo Preparing the game...
call npx vite build --logLevel error
if errorlevel 1 goto end
node server/host.mjs --open
:end
pause
