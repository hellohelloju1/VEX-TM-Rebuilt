@echo off
setlocal
cd /d "%~dp0"
where cargo >nul 2>nul || goto missing
where npm >nul 2>nul || goto missing
where dotnet >nul 2>nul || goto missing
call npm ci
if errorlevel 1 goto failed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\package-windows.ps1"
if errorlevel 1 goto failed
start "" explorer.exe "%~dp0dist\windows"
echo BUILD COMPLETE
pause
exit /b 0
:missing
echo Install Rust MSVC, Node.js, .NET SDK 8, and Visual Studio C++ x86/x64 Build Tools first.
:failed
echo Windows build failed. Review the error above.
pause
exit /b 1
