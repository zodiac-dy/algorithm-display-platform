@echo off

echo step(1/5): change to current directory
REM 1. 切换到当前目录
cd /d %~dp0

echo step(2/5): build
REM 2. 执行npm run dev
call npm run build
if %errorlevel% equ 0 (
    echo build success
) else (
    echo build exit
    exit /b 1
)

echo step(3/5): copy dist to nginx/html
REM 3. 将dist目录复制到nginx/html目录下
if exist nginx\html\dist rmdir /s /q nginx\html\dist
move /y dist nginx\html\

echo step(4/5): copy bat files to nginx
REM 4. 复制run.bat和stop.bat到nginx目录
copy /y run.bat nginx\
copy /y stop.bat nginx\

echo step(5/5): pack to zip
REM 5. 将nginx目录打包为algorithm-display-platform.zip
powershell -ExecutionPolicy Bypass -Command "Compress-Archive -Path nginx -DestinationPath 'algorithm-display-platform.zip' -Force"

echo pack completed!
pause