@echo off
setlocal
set "ROOT=%~dp0"
set "PAGE=%ROOT%Play.html"
if /I "%~1"=="detect" goto detect

call :find
if defined BROWSER goto open
echo No Edge, Chrome, or Firefox was found. Installing Microsoft Edge...
winget install --id Microsoft.Edge -e --accept-package-agreements --accept-source-agreements --disable-interactivity
if errorlevel 1 goto missing
call :find
if defined BROWSER goto open
:missing
echo Open Play.html in Edge, Chrome, or Firefox.
pause
exit /b 1

:open
echo %BROWSER% | findstr /I "firefox.exe" >nul
if errorlevel 1 goto app
start "" "%BROWSER%" "%PAGE%"
exit /b 0
:app
start "" "%BROWSER%" --app="%PAGE%"
exit /b 0

:detect
call :find
if not defined BROWSER goto none
echo %BROWSER%
exit /b 0
:none
echo NONE
exit /b 1

:find
set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%LocalAppData%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles%\Mozilla Firefox\firefox.exe" set "BROWSER=%ProgramFiles%\Mozilla Firefox\firefox.exe"
exit /b 0
