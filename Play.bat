@echo off
rem Starts the game: runs a tiny local web server (serve.py, using Python) and opens your browser.
rem Close this window to stop the game.
title Clover Meadow
cd /d "%~dp0"
python serve.py
if errorlevel 1 (
  echo.
  echo Something went wrong starting the game. Copy the text above and send it to Claude.
  pause
)
