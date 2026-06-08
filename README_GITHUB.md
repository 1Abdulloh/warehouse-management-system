# Как загрузить проект на GitHub

Пошаговая инструкция для публикации системы управления складом на GitHub.

---

## Что понадобится

- Аккаунт на [GitHub](https://github.com)
- [Git](https://git-scm.com/download/win) установлен на компьютере
- Проект находится в папке `prog`

---

## Шаг 1. Создайте репозиторий на GitHub

1. Войдите на https://github.com
2. Нажмите **+** → **New repository**
3. Укажите имя, например: `warehouse-management-system`
4. Выберите **Public** или **Private**
5. **Не** ставьте галочки «Add README» / «Add .gitignore» — они уже есть в проекте
6. Нажмите **Create repository**

---

## Шаг 2. Откройте терминал в папке проекта

В PowerShell или CMD:

```bat
cd C:\Users\Пользователь\Desktop\OmGTU\diplom\prog
```

(замените путь на свой, если папка лежит в другом месте)

---

## Шаг 3. Инициализируйте Git и сделайте первый коммит

```bat
git init
git add .
git status
git commit -m "Initial commit: система управления складом"
```

Команда `git status` покажет, какие файлы попадут в репозиторий.

### Что НЕ попадёт в GitHub (уже в `.gitignore`)

| Папка / файл | Почему исключён |
|---|---|
| `backend/venv/` | Виртуальное окружение Python (~сотни МБ) |
| `frontend/node_modules/` | Зависимости Node.js (~сотни МБ) |
| `backend/data/*.db` | База данных с реальными данными |
| `backend/qr_codes/` | Сгенерированные QR-коды |
| `.env` | Секретные ключи |

> **Важно:** база данных с товарами, сотрудниками и продажами **не загружается** на GitHub. Для переноса данных используйте [README_PORTABLE.md](README_PORTABLE.md).

---

## Шаг 4. Привяжите репозиторий и отправьте код

Замените `ВАШ_ЛОГИН` и `ИМЯ_РЕПОЗИТОРИЯ` на свои значения:

```bat
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/ИМЯ_РЕПОЗИТОРИЯ.git
git push -u origin main
```

GitHub попросит логин и пароль (или токен доступа).

---

## Шаг 5. Проверка

Откройте страницу репозитория на GitHub. Должны быть видны:

```
prog/
├── backend/
├── frontend/
├── start.bat
├── README.md
├── README_GITHUB.md
├── README_PORTABLE.md
└── .gitignore
```

---

## Как клонировать проект на другом компьютере

```bat
git clone https://github.com/ВАШ_ЛОГИН/ИМЯ_РЕПОЗИТОРИЯ.git
cd ИМЯ_РЕПОЗИТОРИЯ
start.bat
```

При первом запуске `start.bat` автоматически:
- создаст `backend/venv` и установит Python-зависимости;
- установит `frontend/node_modules`;
- запустит backend (порт 8000) и frontend (порт 5173).

Затем откройте http://localhost:5173 и пройдите мастер настройки.

---

## Обновление кода на GitHub (после изменений)

```bat
cd C:\Users\Пользователь\Desktop\OmGTU\diplom\prog
git add .
git commit -m "Описание изменений"
git push
```

---

## Создание токена доступа (если Git не принимает пароль)

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens**
2. **Generate new token (classic)**
3. Поставьте галочку `repo`
4. Скопируйте токен — используйте его вместо пароля при `git push`

---

## Частые ошибки

| Ошибка | Решение |
|---|---|
| `git: command not found` | Установите Git с https://git-scm.com |
| `remote origin already exists` | `git remote remove origin`, затем снова `git remote add origin ...` |
| Очень долгий push | Проверьте, что в коммит не попали `venv` и `node_modules` |
| `Authentication failed` | Используйте Personal Access Token вместо пароля |

---

## Рекомендации для диплома

- Название репозитория: `warehouse-management-system` или `diplom-sklad`
- В описании репозитория на GitHub укажите: «Автоматизированная система управления складской работой»
- Добавьте в README ссылку на репозиторий после публикации
