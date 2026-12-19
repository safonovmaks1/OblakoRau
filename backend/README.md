# AUREL Commerce API

Отдельное Node.js API-приложение с PostgreSQL. Vite Mock API остаётся демо-режимом по умолчанию; production adapter включается явно через frontend env.

Полная инструкция локального запуска: [docs/LOCAL-SETUP-RU.md](../docs/LOCAL-SETUP-RU.md).

## Требования

- Node.js 24 LTS или новее.
- PostgreSQL 15+.
- Docker Compose v2 для самого простого локального запуска.

## Реализовано

- REST API v1, PostgreSQL pool, миграции 001–007, OpenAPI 3.1.
- Российские defaults: ru-RU, RUB (копейки в БД), Europe/Moscow.
- Каталог, категории, поиск, пагинация, варианты, характеристики и остатки.
- Демо seed из fixture-каталога фронтенда.
- Регистрация, вход, выход, профиль, scrypt password hashes и hashed session tokens.
- Гостевая и пользовательская корзины, синхронизация, проверка stock, перенос корзины при регистрации/входе.
- Избранное для авторизованных покупателей.
- Гостевое и авторизованное оформление заказа, idempotency, транзакционное списание остатков.
- Просмотр заказа, отмена неоплаченного заказа и однократное восстановление списанного stock.
- Публичные формы обращений, отзывов на модерацию и подписок.
- Фиксация согласия на обработку персональных данных при регистрации, заказе и подписке с версией политики из CONSENT_POLICY_VERSION.
- Роли owner/admin/manager, admin login, dashboard, каталог CRUD, заказы, покупатели, отзывы, обращения, подписки, настройки и audit log.
- CLI для создания первого owner: npm run create-admin.
- Rate limit, CORS allowlist, лимит тела запроса, параметризованные SQL и безопасные заголовки.

## Запуск через Docker Compose

Из корня репозитория:

1. Скопировать .env.example в .env и задать длинный случайный POSTGRES_PASSWORD.
2. Выполнить docker compose up --build -d.
3. Применить миграции: docker compose exec api npm run migrate.
4. Заполнить тестовый каталог: docker compose exec api npm run seed:demo.
5. Создать первого owner — пароль не передавать аргументом команды:

```bash
read -s ADMIN_PASSWORD
export ADMIN_PASSWORD
docker compose exec -e ADMIN_PASSWORD="$ADMIN_PASSWORD" api npm run create-admin -- owner@example.ru "Владелец магазина" owner
unset ADMIN_PASSWORD
```

6. Проверить http://127.0.0.1:3001/api/v1/health.

## Подключение frontend

По умолчанию frontend продолжает работать в demo mode. Для локальной проверки нового API:

1. Скопировать frontend/.env.example в frontend/.env.
2. Установить VITE_API_MODE=production.
3. Установить VITE_API_BASE_URL=http://127.0.0.1:3001.
4. Перезапустить Vite.

Production adapter подключает каталог, категории, корзину, избранное для вошедшего покупателя, регистрацию/вход, профиль, guest/customer orders, подписки и административную панель. Старые demo-данные локальной корзины не переносятся в production API.

## Не готово к реальной коммерческой эксплуатации

- Реальные платежи и webhook verification (YooKassa/другой провайдер).
- ККТ/ОФД и проверка сценариев 54-ФЗ.
- Расчёт доставки, интеграция СДЭК и уведомления email/SMS.
- Production backup/restore, security review, нагрузочные и браузерные end-to-end тесты.
- Развёртывание backend и PostgreSQL в российской инфраструктуре и юридическая проверка процессов обработки персональных данных.

Значение ru-privacy-v1 — техническая версия-заглушка: владелец должен согласовать и синхронизировать её с опубликованной политикой и юридическими текстами. Сам факт записи согласия не означает автоматическое соответствие 152-ФЗ.

Создание заказа пока не означает получение оплаты: payment_status остаётся unpaid. Стоимость доставки сохраняется как 0 до подключения тарифного провайдера. Не подключать API к реальным покупателям до завершения перечисленных этапов.
