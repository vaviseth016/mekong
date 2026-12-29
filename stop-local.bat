@echo off
setlocal

echo ========================================================
echo   Stopping Mekong Local Servers - 8000 + 3000
echo ========================================================
echo.

echo [INFO] Closing Mekong server windows...
taskkill /FI "WINDOWTITLE eq Mekong Backend 8000*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Mekong Frontend 3000*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Mekong Backend (*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Mekong Frontend (*" /T /F >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" | Where-Object { $_.CommandLine -like '*Mekong Backend 8000*' -or $_.CommandLine -like '*Mekong Frontend 3000*' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F | Out-Null }" >nul 2>&1

echo [INFO] Stopping any remaining listener on port 8000...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":8000  *.*LISTENING"') do (
    if not "%%P"=="0" (
        taskkill /PID %%P /T /F >nul 2>&1
    )
)

echo [INFO] Stopping any remaining listener on port 3000...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":3000  *.*LISTENING"') do (
    if not "%%P"=="0" (
        taskkill /PID %%P /T /F >nul 2>&1
    )
)

ping -n 2 127.0.0.1 >nul

set "STILL_OPEN=0"
netstat -ano | findstr /R /C:":8000  *.*LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [WARN] Port 8000 is still in use.
    set "STILL_OPEN=1"
)
netstat -ano | findstr /R /C:":3000  *.*LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [WARN] Port 3000 is still in use.
    set "STILL_OPEN=1"
)

echo.
echo ========================================================
if "%STILL_OPEN%"=="0" (
    echo [OK] Mekong local servers on ports 8000 and 3000 stopped.
) else (
    echo [WARN] One or more ports may still be busy.
)
echo ========================================================
echo.

if /I not "%~1"=="--no-wait" ping -n 3 127.0.0.1 >nul
exit /b %STILL_OPEN%
