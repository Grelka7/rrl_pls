#!/bin/bash
# install-vnc-core.sh - Установка основных пакетов VNC

set -e  # Выход при ошибке

echo "=========================================="
echo "🚀 УСТАНОВКА VNC ДЛЯ ELECTRON CODESPACE"
echo "=========================================="

echo "📦 Обновление списка пакетов..."
sudo apt-get update

echo "📦 Установка системных пакетов..."
sudo apt-get install -y \
    tightvncserver \
    xfce4 \
    xfce4-goodies \
    novnc \
    websockify \
    xvfb \
    xfonts-base \
    xfonts-100dpi \
    xfonts-75dpi \
    dbus-x11 \
    dbus \
    dbus-user-session \
    xterm \
    wget \
    curl \
    git \
    nano \
    htop

echo "🔧 Настройка VNC сервера..."
mkdir -p ~/.vnc

# Установка пароля VNC (password)
echo -e "password\npassword\nn" | vncpasswd -f > ~/.vnc/passwd
chmod 600 ~/.vnc/passwd

echo "📝 Создание xstartup файла..."
cat > ~/.vnc/xstartup << 'EOF'
#!/bin/bash
# Очистка переменных
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS

# Настройка окружения
export DISPLAY=:1
export ELECTRON_DISABLE_GPU=1
export ELECTRON_DISABLE_SANDBOX=1
export NO_AT_BRIDGE=1

# Установка XDG переменных
export XDG_CURRENT_DESKTOP=XFCE
export XDG_SESSION_TYPE=x11
export XDG_SESSION_DESKTOP=xfce

# Черный фон
xsetroot -solid "#2E3440"

# Запуск XFCE
startxfce4 &

echo "========================================"
echo "🎮 VNC Desktop Ready!"
echo "🌐 Connect via: http://localhost:6080/vnc.html"
echo "🔑 Password: password"
echo "========================================"
EOF

chmod +x ~/.vnc/xstartup

echo "🔧 Создание скриптов управления..."

# Скрипт запуска VNC
cat > ~/start-vnc.sh << 'EOF'
#!/bin/bash
# start-vnc.sh

echo "Запуск VNC сервера..."

# Останавливаем старые процессы
vncserver -kill :1 2>/dev/null || true
pkill -f websockify 2>/dev/null || true
sleep 2

# Запускаем VNC
vncserver :1 \
  -geometry 1280x800 \
  -depth 24 \
  -name "Electron Desktop" \
  -rfbauth ~/.vnc/passwd \
  -localhost no

# Запускаем noVNC
websockify --web /usr/share/novnc/ 6080 localhost:5901 > /tmp/novnc.log 2>&1 &

echo "✅ VNC запущен!"
echo "🌐 URL: http://localhost:6080/vnc.html"
echo "🔑 Password: password"
echo "🔧 Порт VNC: 5901"
EOF

chmod +x ~/start-vnc.sh

# Скрипт остановки VNC
cat > ~/stop-vnc.sh << 'EOF'
#!/bin/bash
# stop-vnc.sh

echo "Остановка VNC сервера..."
vncserver -kill :1 2>/dev/null || true
pkill -f websockify 2>/dev/null || true
echo "✅ VNC остановлен"
EOF

chmod +x ~/stop-vnc.sh

# Скрипт перезапуска VNC
cat > ~/restart-vnc.sh << 'EOF'
#!/bin/bash
# restart-vnc.sh

bash ~/stop-vnc.sh
sleep 2
bash ~/start-vnc.sh
EOF

chmod +x ~/restart-vnc.sh

# Скрипт запуска Electron
cat > ~/run-electron.sh << 'EOF'
#!/bin/bash
# run-electron.sh

export DISPLAY=:1
export ELECTRON_DISABLE_GPU=1
export ELECTRON_DISABLE_SANDBOX=1

echo "Запуск Electron приложения..."
echo "Текущая директория: $(pwd)"

if [ -f package.json ]; then
    echo "Найден package.json"
    npm start -- \
      --disable-gpu \
      --disable-software-rasterizer \
      --no-sandbox \
      --disable-gpu-compositing \
      --disable-gpu-rasterization \
      --in-process-gpu
else
    echo "❌ package.json не найден!"
    echo "Создайте Electron приложение или проверьте путь"
    exit 1
fi
EOF

chmod +x ~/run-electron.sh

echo "✅ Установка VNC завершена!"
echo "=========================================="