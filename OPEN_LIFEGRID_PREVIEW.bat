@echo off
setlocal
cd /d "%~dp0"
echo The old sample-only preview has been retired.
echo Starting the full LIFEGRID application with live data sources.
call "%~dp0run_lifegrid.bat"
