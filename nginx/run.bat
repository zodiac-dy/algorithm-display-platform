@echo off
set NGINX_DIR=%~dp0
set NGINX_CONF=%NGINX_DIR%\conf\nginx.conf

REM Check if nginx process exists
tasklist /FI "IMAGENAME eq nginx.exe" 2>NUL | find /I "nginx.exe" >NUL
if "%ERRORLEVEL%"=="0" (
    echo Find nginx running, trying to stop gracefully...
    
    REM Try to stop using nginx command
    %NGINX_DIR%\nginx.exe -s stop -c "%NGINX_CONF%"
    
    REM Wait for 2 seconds
    timeout /t 2 /nobreak >NUL
    
    REM Check process again
    tasklist /FI "IMAGENAME eq nginx.exe" 2>NUL | find /I "nginx.exe" >NUL
    if "%ERRORLEVEL%"=="0" (
        echo Graceful stop failed, trying to force terminate...
        taskkill /F /IM nginx.exe >NUL
        if "%ERRORLEVEL%"=="0" (
            echo Force termination successful
        ) else (
            echo Force termination failed, please end the process manually
        )
    ) else (
        echo Graceful stop successful
    )
)

REM Start nginx with specified configuration file
start "nginx" /D "%NGINX_DIR%" %NGINX_DIR%\nginx.exe -c "%NGINX_CONF%"
echo Nginx started successfully!
echo Note: Please keep this window open to ensure nginx runs properly
pause