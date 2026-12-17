@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Preview: http://127.0.0.1:55759/#/item/281056/311704
node -e "fetch('http://127.0.0.1:55759/catalog.json',{signal:AbortSignal.timeout(2500)}).then(r=>r.json()).then(data=>process.exit(data.enhanced&&data.items.some(i=>i.id===281056)?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  echo Preview already running. Refresh your browser.
  popd
  exit /b 0
)
echo Keep this window open while reviewing. Press Ctrl+C to stop.
node preview.cjs 55759
if errorlevel 1 pause
popd
