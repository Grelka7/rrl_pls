### Мануал с консольными командами в git vs code на пк

```bash

git pull   # Получить свежие изменения с GitHub
git pull origin main # Получить свежие изменения с GitHub
git add .  # Добавить все новые и измененные файлы
git commit -m "Проверка" # "Описание что сделали"
git push  # Отправить на Github
git log --oneline 
git checkout 9604318 -- renderer.js
git checkout -b twopass # Создать ветку
git checkout twopass    # Создать ветку
git branch              # Проверить какие есть ветки


git pull && git add . && git commit -m "Проверка" && git push # одной командой дикий лол

gsave #alias для одной команды



Настройка коротких команд alias

# Откройте файл
nano ~/.bashrc

# Добавьте в конец:
alias gsync='git pull && git add . && git commit -m "Update: $(date +"%Y-%m-%d %H:%M")" && git push'
alias gsave='git add . && git commit -m "Save" && git push'
alias gupdate='git pull'


# Обновите настройки:
bash
source ~/.bashrc


```bash
vnc-start      # Запустить VNC
vnc-stop       # Остановить VNC
vnc-restart    # Перезапустить VNC
vnc-status     # Проверить статус




### Electron

npm run dist  # Сборка приложения
npm install   # Обновить зависимости
erun          # Короткая команда на пк Grenka npx electron --disable-gpu --no-sandbox .