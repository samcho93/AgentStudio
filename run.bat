@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title 에이전트 스튜디오

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  pause
  exit /b 1
)

if not exist node_modules (
  echo 처음 실행입니다. 패키지를 설치합니다...
  call npm install
  if errorlevel 1 (
    echo [오류] 패키지 설치에 실패했습니다.
    pause
    exit /b 1
  )
)

echo.
echo 서버를 시작하고 브라우저를 엽니다.
echo 종료하려면 이 창에서 Ctrl+C 를 누르세요.
echo.
call npm run dev -- --open

pause
