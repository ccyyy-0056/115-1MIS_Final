@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || (
  echo Could not open the CampusBuy folder.
  pause
  exit /b 1
)

where.exe node.exe >nul 2>&1 || goto :missing_node
where.exe npm.cmd >nul 2>&1 || goto :missing_node
node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || (major === 22 && minor >= 12) ? 0 : 1)"
if errorlevel 1 goto :missing_node

call npm.cmd install
if errorlevel 1 goto :failed
if not exist "node_modules\.bin\vite.cmd" goto :missing_vite

call npm.cmd run demo
if errorlevel 1 goto :failed

popd
exit /b 0

:missing_node
echo Install Node.js 22.12 or later with npm, then open this file again.
goto :stop

:failed
echo CampusBuy stopped. Check the npm output above.
goto :stop

:missing_vite
echo Vite was not installed. Check the npm output above and try again.

:stop
pause
popd
exit /b 1
