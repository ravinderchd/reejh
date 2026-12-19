@echo off
REM Starts the Reejh Closet app at http://localhost:8080  (needs WAMP MySQL running)
cd /d "%~dp0"
"D:\wamp64\bin\php\php8.2.18\php.exe" -S localhost:8080 -t app router.php
