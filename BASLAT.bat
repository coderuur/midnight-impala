@echo off
title MIDNIGHT IMPALA '67
cd /d "%~dp0"
echo Midnight Impala '67 baslatiliyor...
start "" http://127.0.0.1:5173/
call npm.cmd run dev -- --host 127.0.0.1 --port 5173
pause
