@echo off
title Waddle Paddle
cd /d "%~dp0"
if not exist node_modules (
  echo Getting the game ready, please wait...
  call npm install
)
node server.js --open
pause