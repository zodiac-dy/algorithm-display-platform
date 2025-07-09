@echo off
tasklist /FI "IMAGENAME eq nginx.exe" 2>NUL | find /I "nginx.exe" >NUL
if "%ERRORLEVEL%"=="0" (
    taskkill /F /IM nginx.exe >NUL
    echo 已终止现有nginx进程
)
start nginx
echo Nginx start success!
pause