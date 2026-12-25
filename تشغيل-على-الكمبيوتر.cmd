@echo off
chcp 65001 >nul
set PORT=8080
cd /d "%~dp0"
echo ==========================================
echo   Magd ERP v2.0.0 - Local Server
echo ==========================================
echo.
where py >nul 2>nul
if %errorlevel%==0 (
  echo Starting with Python (py) on http://localhost:%PORT%/
  start "" "http://localhost:%PORT%/"
  py -m http.server %PORT%
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  echo Starting with Python on http://localhost:%PORT%/
  start "" "http://localhost:%PORT%/"
  python -m http.server %PORT%
  goto :eof
)
where npx >nul 2>nul
if %errorlevel%==0 (
  echo Starting with npx serve on http://localhost:3000/
  start "" "http://localhost:3000/"
  npx serve .
  goto :eof
)
echo لم يتم العثور على Python أو Node.js.
echo يمكنك فتح index.html مباشرة (بعض ميزات PWA/الكاميرا قد لا تعمل على file://).
echo.
pause
