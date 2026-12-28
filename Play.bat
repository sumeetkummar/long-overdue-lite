@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
call npx vite --port 5182 --open --bypass-lock
