@echo off
title QuizPop - Luu du lieu vao thu muc data\users
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause