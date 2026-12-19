# OBLAKO RAI — Mock Backend и Admin Panel

Локальный backend для разработки и демонстрации магазина. Сервер подключён как middleware Vite и запускается вместе с frontend:

```bash
cd frontend
npm run dev
```

API доступно на том же origin по адресу `/api`. Проверка состояния: `GET /api/health`.

## Что реализовано

| Область | Методы |
| --- | --- |
| Каталог | `GET /api/products`, `GET /api/products/:id`, `GET /api/categories` |
| Корзина | `GET /api/cart`, `PUT /api/cart`, `DELETE /api/cart` |
| Избранное | `GET /api/favorites`, `PUT /api/favorites` |
| Аккаунт | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me` |
| Заказы | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:number/payment`, `PATCH /api/orders/:number/cancel` |
| Формы | `POST /api/contact`, `POST /api/reviews`, `POST /api/subscriptions` |\n| Администрирование | `POST /api/admin/login`, `GET /api/admin/overview`, CRUD `/api/admin/products`, `GET/PATCH /api/admin/orders`, `GET /api/admin/customers`, `GET/PATCH /api/admin/reviews`, `GET/PATCH /api/admin/messages`, `GET/DELETE /api/admin/subscriptions`, `GET/PUT /api/admin/settings` |

## Хранение данных

- При первом запросе создаётся `.mock-data/database.json` в папке `frontend`.
- Каталог и начальные остатки загружаются из `src/data/products.js`.
- Корзина и избранное гостя привязаны к постоянному идентификатору браузера.
- После входа корзина и избранное привязываются к пользователю.
- Пользователи, заказы, заявки, отзывы, подписки и остатки сохраняются между перезапусками Vite.
- Пароли не сохраняются в открытом виде; для демонстрации используется хеширование Node.js scrypt.

Чтобы сбросить тестовую базу и восстановить исходные товары, остановите Vite и удалите папку `.mock-data`:

```bash
rm -rf .mock-data
```

## Демонстрационные ограничения

Это mock backend, а не production-сервер. Он не предоставляет реальную оплату, отправку e-mail/SMS, службы доставки, CRM, налоговые/юридические документы, администрирование каталога или защиту от атак. Заказы создаются со статусом `pending`, платёж не списывается. Данные хранятся в одном JSON-файле; для реального запуска потребуются база данных, полноценная авторизация, права доступа, валидация, rate limiting, резервное копирование и отдельный серверный deployment.

Backend подключён к Vite dev server. Он предназначен для локальной разработки и QA, не включается в статическую production-сборку.
