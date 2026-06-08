@echo off
REM send_mail Windows 启动脚本
REM 双击此文件即可启动。
REM 第一次运行若被 Windows Defender SmartScreen 拦截，点击"更多信息 → 仍要运行"。

chcp 65001 >nul
title send_mail

REM 切到脚本所在目录（双击 bat 时当前目录不一定是脚本目录）
cd /d "%~dp0"

echo ========================================
echo   send_mail - 启动中
echo ========================================
echo.
echo 数据目录: %cd%
echo 默认端口: 8000
echo 按 Ctrl+C 停止服务
echo.
echo 启动后请在浏览器打开: http://127.0.0.1:8000
echo.

REM 启动：默认 8000 端口，绑定 127.0.0.1，自动打开浏览器
REM %* 把用户传入的所有参数透传给 send_mail.exe
send_mail.exe %*

REM 如果进程退出，暂停以便查看日志
echo.
echo ========================================
echo   send_mail 已停止
echo ========================================
pause
