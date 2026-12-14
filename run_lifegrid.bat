@echo off
setlocal
cd /d "%~dp0"
title LIFEGRID Website Launcher

set "PYTHON_CMD="
where py >nul 2>nul
if not errorlevel 1 (
    py -3 -c "import sys; print(sys.version)" >nul 2>nul
    if not errorlevel 1 set "PYTHON_CMD=py -3"
)

if not defined PYTHON_CMD (
    where python >nul 2>nul
    if not errorlevel 1 (
        python -c "import sys; print(sys.version)" >nul 2>nul
        if not errorlevel 1 set "PYTHON_CMD=python"
    )
)

if defined PYTHON_CMD (
    echo Starting LIFEGRID with %PYTHON_CMD% ...
    if "%PYTHON_CMD%"=="py -3" (
        py -3 "%~dp0scripts\launch_lifegrid.py"
    ) else (
        python "%~dp0scripts\launch_lifegrid.py"
    )
    if not errorlevel 1 goto end
    echo.
    echo LIFEGRID could not start. No sample-only preview will be opened.
) else (
    echo Python was not found or did not run correctly.
    echo Install Python 3.10 or newer, then run this launcher again. The sample-only preview has been retired.
)

echo.
:end
pause
