@echo off
title Hanh Trinh Len Dinh Nui Dinh 504m - Pixel Co-op
cd /d "%~dp0"
echo ===================================================
echo   HANH TRINH LEN DINH NUI DINH (504M) - PIXEL CO-OP
echo ===================================================
echo Dang khoi dong may chu cuc bo tai http://localhost:8300 ...
echo (De cua so nay mo khi choi game)
echo.
start "" "http://localhost:8300"
python -m http.server 8300
pause
