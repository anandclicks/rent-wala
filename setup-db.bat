@echo off
cd /d "%~dp0"
echo === Closing old Node processes (they lock Prisma files) ===
taskkill /F /IM node.exe >nul 2>&1
timeout /t 2 >nul
echo === Installing packages ===
call npm install
if errorlevel 1 goto fail
echo === Creating tables in Neon ===
call npx prisma generate
call npx prisma db push
if errorlevel 1 goto fail
echo === Seeding admin + settings ===
call node prisma/seed.js
echo.
echo DONE. Database is ready. Starting site on http://localhost:3000 ...
call npm run dev
goto end
:fail
echo.
echo SOMETHING FAILED. Copy the red error text above and send it to Claude.
:end
pause
