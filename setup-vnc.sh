#!/bin/bash
# setup-vnc.sh - Главный скрипт установки и запуска VNC

echo "=========================================="
echo "🎮 НАСТРОЙКА ELECTRON VNC CODESPACE"
echo "=========================================="

# Получаем имя репозитория
REPO_NAME=$(basename $(pwd))
echo "📂 Репозиторий: $REPO_NAME"
echo "🏠 Домашняя директория: $HOME"

# Маркер установки
VNC_MARKER="$HOME/.vnc-install-complete"

# ПРОВЕРКА: Уже установлено?
if [ -f "$VNC_MARKER" ]; then
    echo "✅ VNC уже установлен, запускаем..."
    
    # Запускаем VNC
    bash ~/start-vnc.sh
    
    # Добавляем алиасы в .bashrc если нужно
    if [ -f .bashrc-aliases ] && ! grep -q "vnc-start" ~/.bashrc; then
        echo "📝 Добавляем алиасы в .bashrc..."
        cat .bashrc-aliases >> ~/.bashrc
        source ~/.bashrc
    fi
    
    echo ""
    echo "🎯 КОМАНДЫ ДЛЯ РАБОТЫ:"
    echo "   vnc-start      - Запустить VNC"
    echo "   vnc-stop       - Остановить VNC"
    echo "   vnc-restart    - Перезапустить VNC"
    echo "   run-electron   - Запустить Electron"
    echo ""
    echo "🌐 Откройте: http://localhost:6080/vnc.html"
    echo "🔑 Пароль: password"
    echo ""
    
    exit 0
fi

# ПЕРВИЧНАЯ УСТАНОВКА
echo "🔧 Первичная установка VNC (займет 5-10 минут)..."

# 1. Устанавливаем базовые пакеты
echo "📦 Установка базовых пакетов..."
sudo apt-get update
sudo apt-get install -y curl wget git

# 2. Запускаем основной скрипт установки
echo "⚙️  Запуск установки VNC..."
bash /workspaces/$REPO_NAME/install-vnc-core.sh

# 3. Добавляем алиасы
echo "📝 Настройка алиасов..."
if [ -f .bashrc-aliases ]; then
    cat .bashrc-aliases >> ~/.bashrc
    source ~/.bashrc
    echo "✅ Алиасы добавлены"
fi

# 4. Создаем маркер завершения
touch "$VNC_MARKER"
echo "✅ Установка завершена!"

# 5. Запускаем VNC
echo "🚀 Запуск VNC сервера..."
bash ~/start-vnc.sh

# 6. Инструкция для пользователя
echo ""
echo "=========================================="
echo "🎉 УСТАНОВКА ЗАВЕРШЕНА!"
echo "=========================================="
echo ""
echo "📋 ДОСТУПНЫЕ КОМАНДЫ:"
echo "   vnc-start      - Запустить VNC"
echo "   vnc-stop       - Остановить VNC"
echo "   vnc-restart    - Перезапустить VNC"
echo "   vnc-status     - Статус VNC"
echo "   run-electron   - Запустить Electron"
echo ""
echo "🌐 ДЛЯ ПОДКЛЮЧЕНИЯ:"
echo "   1. Откройте вкладку 'PORTS' в VS Code"
echo "   2. Найдите порт 6080"
echo "   3. Нажмите на иконку 🌐"
echo "   4. Добавьте /vnc.html к URL"
echo ""
echo "🔧 ИЛИ откройте напрямую:"
echo "   http://localhost:6080/vnc.html"
echo ""
echo "🔑 Пароль VNC: password"
echo ""
echo "💡 СОВЕТ: При следующем запуске Codespace"
echo "   VNC установится автоматически за 10 секунд!"
echo "=========================================="

# 7. Создаем тестовый Electron проект если нет
if [ ! -f package.json ]; then
    echo ""
    echo "⚠️  Electron проект не найден"
    echo "Создаю тестовый проект..."
    
    cat > package.json << 'EOF'
{
  "name": "electron-vnc-demo",
  "version": "1.0.0",
  "description": "Electron app for VNC Codespace",
  "main": "main.js",
  "scripts": {
    "start": "electron .",
    "dev": "electron . --debug"
  },
  "devDependencies": {
    "electron": "^25.0.0"
  }
}
EOF

    cat > main.js << 'EOF'
const { app, BrowserWindow } = require('electron')

function createWindow() {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  })
  
  win.loadFile('index.html')
  win.webContents.openDevTools()
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})
EOF

    cat > index.html << 'EOF'
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Electron VNC Demo</title>
    <style>
        body {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            font-family: Arial, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
        }
        .container {
            text-align: center;
            padding: 40px;
            background: rgba(0,0,0,0.3);
            border-radius: 20px;
        }
        h1 {
            font-size: 3em;
            margin-bottom: 20px;
        }
        p {
            font-size: 1.2em;
            margin-bottom: 10px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎉 Electron VNC Works!</h1>
        <p>✅ Successfully running in GitHub Codespaces</p>
        <p>🔧 VNC + Electron integration is working</p>
        <p>🚀 Ready for development!</p>
        <p id="info">Loading system info...</p>
    </div>
    
    <script>
        document.getElementById('info').textContent = 
            `Platform: ${process.platform} | Node: ${process.versions.node} | Electron: ${process.versions.electron}`;
    </script>
</body>
</html>
EOF

    echo "✅ Тестовый Electron проект создан!"
    echo "📦 Устанавливаем Electron..."
    npm install
fi

echo ""
echo "🚀 Для запуска Electron:"
echo "   cd /workspaces/$REPO_NAME"
echo "   npm start"
echo "   или"
echo "   ~/run-electron.sh"
echo ""