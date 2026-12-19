# AUREL Commerce API — foundation

Отдельное Node.js API-приложение для production-направления. Vite Mock API остаётся режимом по умолчанию. В frontend добавлен отдельный production adapter, который можно включить через `VITE_API_MODE=production`; переключение не происходит автоматически.

## Требования

- Node.js 24 LTS (локально допускается Node.js 22+).
- PostgreSQL 15+.
- Docker Compose — для локального запуска без ручной установки PostgreSQL.

## Запуск через Docker

1. Скопировать `.env.example` в корневой `.env`.
2. Задать длинный случайный `POSTGRES_PASSWORD`.
3. Запустить `docker compose up --build -d`.
4. Применить миграции: `docker compose exec api npm run migrate`.
5. Заполнить демонстрационный каталог: `docker compose exec api npm run seed:demo`.
6. Создать первого владельца панели (пароль не передавайте аргументом команды): `read -s ADMIN_PASSWORD; export ADMIN_PASSWORD; docker compose exec -e ADMIN_PASSWORD="$ADMIN_PASSWORD" api npm run create-admin -- owner@example.ru "Владелец магазина" owner; unset ADMIN_PASSWORD`.
7. Проверить `http://localhost:3001/api/v1/health` и `http://localhost:3001/api/v1/products`.

## Локальный запуск API

Из каталога `backend`:

```sh
npm install
DATABASE_URL=postgres://aurel:password@localhost:5432/aurel npm run migrate
DATABASE_URL=postgres://aurel:password@localhost:5432/aurel npm run seed:demo
DATABASE_URL=postgres://aurel:password@localhost:5432/aurel npm run dev
```

В production обязательно задавать `NODE_ENV=production`, `DATABASE_URL` и явный список `CORS_ORIGINS`. Пароли и ключи не хранить в Git.

## Реализовано

- отдельный HTTP API и пул PostgreSQL;
- конфигурация с российскими настройками ru-RU / RUB / Europe/Moscow;
- проверка соединения с БД;
- чтение активных категорий и каталога с поиском/пагинацией, вариантами и характеристиками;
- команда `npm run seed:demo` для наполнения локальной PostgreSQL тестовым каталогом из fixtures витрины;
- параметризованные SQL-запросы;
- ограничение частоты запросов, CORS allowlist, лимит пагинации и безопасные заголовки;
- миграция реляционной модели каталога, вариантов, покупателей, сессий, корзин, избранного, заказов, платежей и аудита;
- OpenAPI 3.1 и тесты базовых сценариев.
- Регистрация, вход, выход и проверка customer session.
- Гостевая и пользовательская корзина, проверка доступности вариантов, изменение и удаление позиций.
- Объединение гостевой корзины с корзиной покупателя при регистрации или входе.
- Избранное для авторизованных покупателей.
- Создание заказа в PostgreSQL-транзакции: фиксация снимков покупателя/доставки/товаров, списание остатков, очистка корзины и аудит.
- Отмена неоплаченного заказа в статусе pending с однократным возвратом списанного остатка; backorder-позиции не увеличивают склад при отмене.
- Idempotency-Key для повторного запроса создания заказа.

## Интеграция frontend

Для панели администратора первый owner создаётся CLI-командой `npm run create-admin`; роли owner/admin/manager проверяются сервером. В `frontend/src/services/api/mock-api.js` добавлен переключаемый адаптер. По умолчанию остаётся `VITE_API_MODE=demo` и работает прежний Mock API. Для локальной проверки нового backend скопируйте `frontend/.env.example` в `frontend/.env`, задайте `VITE_API_MODE=production` и `VITE_API_BASE_URL=http://127.0.0.1:3001`, затем перезапустите Vite. В production adapter уже подключены каталог, категории, корзина, избранное для вошедшего покупателя, регистрация/вход, профиль и guest/customer orders. Старые demo-данные локальной корзины не переносятся в production API.

## Не готово к реальной коммерческой эксплуатации

Админ API и безопасная ролевая авторизация администраторов, платёжный провайдер, фискализация, интеграция доставки, уведомления, полноценный перенос всех mock-данных и production hardening. Оплата заказа не выполняется; доставка пока сохраняется как выбранный способ и адрес без расчёта тарифа. Перед запуском с реальными покупателями нужны security review, резервное копирование/восстановление, нагрузочные и end-to-end тесты, юридическая проверка и подключение российских провайдеров.
