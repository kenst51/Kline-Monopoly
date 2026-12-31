@echo off
chcp 65001 >nul
title Kline Monopoly — Local Server
cd /d "%~dp0"

echo ==================================================
echo   Kline Monopoly (Kline Space Ecosystem)
echo ==================================================
echo.

where dotnet >nul 2>nul
if errorlevel 1 (
    echo [Loi] Khong tim thay .NET SDK. Hay cai dat .NET 9 SDK truoc.
    pause
    exit /b 1
)

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        echo   LAN Wi-Fi: http://%%b:5173
    )
)
echo   Local URL: http://localhost:5173
echo.
echo Dang khoi dong server... Nhan Ctrl+C de dung.
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:5173"

dotnet run --project src/MonopolyVN.Web/MonopolyVN.Web.csproj --no-launch-profile --urls "http://0.0.0.0:5173"
pause
