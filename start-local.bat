@echo off
setlocal
set "ROOT=%~dp0"
set "NO_WAIT=0"
set "NO_BROWSER=0"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--no-wait" set "NO_WAIT=1"
if /I "%~1"=="--no-browser" set "NO_BROWSER=1"
shift
goto parse_args
:args_done

echo ========================================================
echo   Mekong Local Starter - Backend 8000 + Frontend 3000
echo ========================================================
echo.

if not exist "%ROOT%backend\.venv\Scripts\python.exe" (
    echo [ERROR] Backend virtualenv not found at:
    echo   %ROOT%backend\.venv\Scripts\python.exe
    echo Please create the venv and install backend\requirements.txt first.
    pause
    exit /b 1
)

if not exist "%ROOT%frontend\node_modules" (
    echo [INFO] Installing frontend dependencies...
    pushd "%ROOT%frontend"
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        popd
        pause
        exit /b 1
    )
    popd
    echo.
)

if not exist "%ROOT%backend\db.sqlite3" (
    echo [INFO] Initializing SQLite database and demo data...
    pushd "%ROOT%backend"
    ".venv\Scripts\python.exe" manage.py migrate
    if errorlevel 1 (
        echo [ERROR] manage.py migrate failed.
        popd
        pause
        exit /b 1
    )
    ".venv\Scripts\python.exe" manage.py seed_reference
    if errorlevel 1 (
        echo [ERROR] manage.py seed_reference failed.
        popd
        pause
        exit /b 1
    )
    ".venv\Scripts\python.exe" manage.py seed_demo
    if errorlevel 1 (
        echo [ERROR] manage.py seed_demo failed.
        popd
        pause
        exit /b 1
    )
    popd
    echo.
)

netstat -ano | findstr /R /C:":8000  *.*LISTENING" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Starting Backend on port 8000...
    start "Mekong Backend 8000" /min /d "%ROOT%backend" cmd /c "title Mekong Backend 8000 && .venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000"
) else (
    echo [OK] Backend is already running on port 8000.
)

netstat -ano | findstr /R /C:":3000  *.*LISTENING" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Starting Frontend on port 3000...
    start "Mekong Frontend 3000" /min /d "%ROOT%frontend" cmd /c "title Mekong Frontend 3000 && npm run dev"
) else (
    echo [OK] Frontend is already running on port 3000.
)

echo [INFO] Waiting for servers to be ready...
set "TRIES=0"

:wait_loop
set "READY_BE=0"
set "READY_FE=0"
netstat -ano | findstr /R /C:":8000  *.*LISTENING" >nul 2>&1
if not errorlevel 1 set "READY_BE=1"
netstat -ano | findstr /R /C:":3000  *.*LISTENING" >nul 2>&1
if not errorlevel 1 set "READY_FE=1"
if "%READY_BE%%READY_FE%"=="11" goto servers_ready
if %TRIES% GEQ 30 goto wait_timeout
set /a TRIES+=1
ping -n 2 127.0.0.1 >nul
goto wait_loop

:wait_timeout
echo [WARN] Timed out waiting for ports 8000 and 3000.
goto show_summary

:servers_ready
echo [OK] Both Backend 8000 and Frontend 3000 are listening.

:show_summary
if "%NO_BROWSER%"=="0" start "" "http://localhost:3000"

echo.
echo ========================================================
echo   Mekong is ready:
echo   - Web App  : http://localhost:3000
echo   - Admin    : http://127.0.0.1:8000/admin/
echo   - API Docs : http://127.0.0.1:8000/api/v1/docs
echo.
echo   Demo Accounts - Local Dev Only:
echo   - admin@mekong-demo.local / AdminPass123!
echo   - sokha@mekong-demo.local / DemoPass123!
echo.
echo   Double-click stop-local.bat to stop both servers.
echo ========================================================
echo.

if "%NO_WAIT%"=="0" ping -n 4 127.0.0.1 >nul
exit /b 0
