@echo off
chcp 65001 >nul
title Scrivania
where node >nul 2>nul
if errorlevel 1 (
  echo Serve Node.js per avviare Scrivania sul computer.
  echo Scaricalo da https://nodejs.org  oppure apri la versione online indicata nel file LEGGIMI.txt
  pause
  exit /b 1
)
echo Avvio Scrivania su http://localhost:8040  (chiudi questa finestra per fermarla)
start "" http://localhost:8040
node tools\serve.mjs 8040
pause
