# TAG

Лента мест города + карта + чат + коллекции. Flask + Socket.IO + SQLite/Postgres, фронтенд на чистом JS.

## Структура

```
requirements.txt      зависимости Python
Procfile              команда запуска на сервере (Railway)
bot/bot.py            Telegram-бот
miniapp/
  app.py              сервер: модели, API, страницы
  geocoder.py         поиск координат адресов сетевых заведений
  delete_accounts.py  удаление аккаунтов из консоли
  templates/          HTML-страницы (только разметка)
  static/
    css/              стили страниц (index, chats, profile, auth, collections, social)
    js/               скрипты страниц; places-data.js — карточки мест всех городов
    branches.json     адреса и координаты точек сетей
    photos/           фото мест
```

## Запуск локально (Windows)

```
cd /d D:\0415\0415
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy miniapp\.env.example miniapp\.env      (и заполнить .env)
cd miniapp
python app.py
```

Сайт: http://127.0.0.1:5000
