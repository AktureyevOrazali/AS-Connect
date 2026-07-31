@echo off
rem AS-Connect — локальный сервер разработки. Слушает порт 8080 на всех сетевых интерфейсах.
rem Для доступа с других компьютеров в сети нужно разрешить порт 8080 в брандмауэре.

rem Убиваем старые запуски node на порту 8080
taskkill /F /IM node.exe /FI "WINDOWTITLE eq AS-Connect*" 2>nul

start "AS-Connect" node server.js
start "" "C:\Program Files\Yandex\YandexBrowser\Application\browser.exe" "http://localhost:8080"
