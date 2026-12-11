@echo off
set H=ep-blue-unit-befkx5y1.c-9.us-east-2.aws.neon.tech
echo === 1. Your default DNS ===
nslookup %H%
echo.
echo === 2. Google DNS 8.8.8.8 ===
nslookup %H% 8.8.8.8
echo.
echo === 3. Port 5432 reachable? ===
powershell -NoProfile -Command "Test-NetConnection %H% -Port 5432 | Select-Object ComputerName,RemoteAddress,TcpTestSucceeded | Format-List"
echo.
echo Copy everything above and send it to Claude.
pause
