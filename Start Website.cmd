@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
where.exe node.exe >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 24 before opening this website.
 pause
 exit /b 1
)
if not exist node_modules\express (
 call npm.cmd ci
 if errorlevel 1 goto problem
)
if not exist dist\index.html (
 call npm.cmd run build
 if errorlevel 1 goto problem
)
echo Open http://127.0.0.1:3270 in a browser. Keep this window open while using the site.
echo For the organiser login see .private\FIRST-ACCESS.txt
call npm.cmd start
if errorlevel 1 goto problem
exit /b
:problem
echo If the address is already in use, check whether the website is already running.
pause
