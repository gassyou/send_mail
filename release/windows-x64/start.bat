@echo off
REM send_mail Windows startup script
REM Double-click this file to start.
REM If Windows Defender SmartScreen blocks it, click "More info" -> "Run anyway".

title send_mail

REM Switch to the directory where this .bat lives (double-click does not guarantee cwd).
cd /d "%~dp0"

echo ========================================
echo   send_mail - starting
echo ========================================
echo.
echo Data dir: %cd%
echo Default port: 8000
echo Press Ctrl+C to stop
echo.
echo Open in browser after start: http://127.0.0.1:8000
echo.

REM Start. Bind 127.0.0.1, auto-open browser. %* forwards extra args to send_mail.exe.
send_mail.exe %*

echo.
echo ========================================
echo   send_mail stopped
echo ========================================
pause
