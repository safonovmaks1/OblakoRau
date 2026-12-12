# OBLACKO RAI — Storefront UI

**A multi-page storefront interface prototype for a fashion retail concept.**

The repository contains source assets and a generated static website for the OBLACKO RAI storefront concept. It demonstrates a broad e-commerce user interface; it does not include a production commerce backend.

## Included pages

- Home page, catalog, category and product layouts.
- Brand, about, blog, and contact pages.
- Cart, checkout, and order confirmation screens.
- Login, registration, profile, and order-history screens.
- Delivery, payment, FAQ, warranty, and policy pages.

## Technology

- HTML5
- SCSS
- JavaScript
- Gulp 5 task runner
- Webpack stream and Babel
- BrowserSync
- Swiper

## Requirements

- Node.js
- npm

## Development

Install dependencies:

```bash
npm install
```

Start the development workflow with file watching and BrowserSync:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Build the static documentation/site output:

```bash
npm run build:docs
```

The generated static pages are stored in `docs/`.

## Project status and limitations

This is a frontend prototype. Product, cart, checkout, account, and order screens are interface examples; no production payment, inventory, or order-processing service is included in this repository.

The generated HTML currently references a browser map API key. Restrict that key to the intended domains and apply provider-side quotas; never use a browser key as a server secret.

## Русская версия

<details>
<summary>Описание проекта на русском</summary>

**OBLACKO RAI** — многостраничный прототип интерфейса интернет-магазина одежды.

В проект входят главная страница, каталог, карточки товаров, корзина, оформление заказа, страницы авторизации и профиля, а также информационные и юридические страницы.

### Стек

HTML, SCSS, JavaScript, Gulp 5, Webpack Stream, Babel, BrowserSync и Swiper.

### Запуск

```bash
npm install
npm run dev
```

Production-сборка:

```bash
npm run build
```

Сборка статического сайта в каталог `docs/`:

```bash
npm run build:docs
```

Это frontend-прототип, а не готовая платёжная или торговая система: серверная логика заказов, оплаты и складского учёта в репозитории отсутствует.

</details>

## Author

Maksim Safonov
