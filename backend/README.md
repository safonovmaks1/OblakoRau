# AUREL Commerce API — foundation

Отдельное Node.js API-приложение для production-направления. Текущий Vite Mock API не заменяется этим сервисом и продолжает обслуживать демо-витрину до завершения миграции frontend.

## Требования

- Node.js 24 LTS (локально допускается Node.js 22+).
- PostgreSQL 15+.
- Docker Compose — для локального запуска без ручной установки PostgreSQL.

## Запуск через Docker

1. Скопировать `.env.example` в корневой `.env`.
2. Задать длинный случайный `POSTGRES_PASSWORD`.
3. Запустить `docker compose up --build -d`.
4. Применить миграции: `docker compose exec api npm run migrate`.
5. Проверить `http://localhost:3001/api/v1/health`.

## Локальный запуск API

Из каталога `backend`:

```sh
npm install
DATABASE_URL=postgres://aurel:password@localhost:5432/aurel npm run migrate
DATABASE_URL=postgres://aurel:password@localhost:5432/aurel npm run dev
```

В production обязательно задавать `NODE_ENV=production`, `DATABASE_URL` и явный список `CORS_ORIGINS`. Пароли и ключи не хранить в Git.

## Реализовано в первой итерации

- отдельный HTTP API и пул PostgreSQL;
- конфигурация с российскими настройками ru-RU / RUB / Europe/Moscow;
- проверка соединения с БД;
- чтение активных категорий и каталога с поиском/пагинацией;
- параметризованные SQL-запросы;
- ограничение частоты запросов, CORS allowlist, лимит пагинации и безопасные заголовки;
- миграция реляционной модели каталога, вариантов, покупателей, сессий, корзин, избранного, заказов, платежей и аудита;
- OpenAPI 3.1 и тесты базовых сценариев.

## Пока не реализовано

Регистрация/авторизация, корзина, оформление заказа, транзакционное резервирование остатков, админ API, платежи, фискализация, доставка, уведомления и переключение frontend на этот API. До реализации этих частей сервис не предназначен для приёма реальных заказов.
