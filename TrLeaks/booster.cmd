@echo off
setlocal
set "BUN_EXE="
where bun >nul 2>nul && set "BUN_EXE=bun"
if not defined BUN_EXE if defined FREEBUFF_BUN if exist "%FREEBUFF_BUN%" set "BUN_EXE=%FREEBUFF_BUN%"
if not defined BUN_EXE if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" set "BUN_EXE=%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe"
if not defined BUN_EXE (
  echo Bun bulunamadi. https://bun.sh adresinden kurun ya da Freebuff Desktop'i acin.
  pause
  exit /b 1
)
"%BUN_EXE%" run "%~dp0booster.ts" %*
pause
