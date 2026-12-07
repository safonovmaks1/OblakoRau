import {
	createCartService,
	STORAGE_KEY as CART_STORAGE_KEY,
} from '../../services/cart/cart-service.js';
import {
	createFavoritesService,
	STORAGE_KEY as FAVORITES_STORAGE_KEY,
} from '../../services/favorites/favorites-service.js';
import { createLocalStorageAdapter } from '../../services/storage/local-storage-adapter.js';
import { getProduct, formatPrice } from '../../data/products.js';

// ИНИЦИАЛИЗАЦИЯ ПРИЛОЖЕНИЯ

export function initApp() {
	const cart = createCartService(
		createLocalStorageAdapter(CART_STORAGE_KEY)
	);

	const favorites = createFavoritesService(
		createLocalStorageAdapter(FAVORITES_STORAGE_KEY)
	);

	const cartCounters = [...document.querySelectorAll('[data-cart-count]')];
	const favoritesCounters = [...document.querySelectorAll('[data-favorites-count]')];
	const cartPreview = document.querySelector('[data-cart-preview]');

	function renderCartPreview(state) {
		if (!cartPreview) return;
		cartPreview.replaceChildren();

		const title = document.createElement('h3');
		title.className = 'cart-popover__title';
		title.textContent = state.items.length ? 'В вашей корзине' : 'Ваша корзина пуста';
		cartPreview.append(title);

		if (!state.items.length) {
			const message = document.createElement('p');
			message.className = 'cart-popover__text';
			message.textContent = 'Выберите понравившийся товар в каталоге и добавьте его в корзину.';
			const link = document.createElement('a');
			link.className = 'button cart-popover__button';
			link.href = '/catalog.html';
			link.textContent = 'Перейти в каталог';
			cartPreview.append(message, link);
			return;
		}

		const list = document.createElement('div');
		list.className = 'cart-popover__list';
		let total = 0;
		state.items.forEach((item) => {
			const product = getProduct(item.productId);
			if (!product) return;
			const variant = product.variants.find((entry) => entry.id === item.variantId);
			const lineTotal = product.price * item.quantity;
			total += lineTotal;

			const row = document.createElement('a');
			row.className = 'cart-popover__item';
			row.href = '/product.html?id=' + encodeURIComponent(product.id);

			const image = document.createElement('img');
			image.src = product.image;
			image.alt = '';
			image.loading = 'lazy';

			const info = document.createElement('span');
			info.className = 'cart-popover__item-info';
			const name = document.createElement('strong');
			name.textContent = product.title;
			const meta = document.createElement('small');
			meta.textContent = (variant ? variant.label + ' · ' : '') + item.quantity + ' шт.';
			info.append(name, meta);

			const price = document.createElement('strong');
			price.className = 'cart-popover__item-price';
			price.textContent = formatPrice(lineTotal);
			row.append(image, info, price);
			list.append(row);
		});
		const footer = document.createElement('div');
		footer.className = 'cart-popover__footer';
		const sumLabel = document.createElement('span');
		sumLabel.textContent = 'Итого';
		const sum = document.createElement('strong');
		sum.textContent = formatPrice(total);
		footer.append(sumLabel, sum);

		const link = document.createElement('a');
		link.className = 'button cart-popover__button';
		link.href = '/cart.html';
		link.textContent = 'Перейти в корзину';
		cartPreview.append(list, footer, link);
	}

	function updateCounters(state = cart.getState()) {
		const cartCount = state.items.reduce((total, item) => total + item.quantity, 0);
		const favoritesCount = favorites.getItemCount();
		cartCounters.forEach((counter) => { counter.textContent = String(cartCount); });
		favoritesCounters.forEach((counter) => { counter.textContent = String(favoritesCount); });
		renderCartPreview(state);
	}

	cart.subscribe(updateCounters);
	favorites.subscribe(updateCounters);
	updateCounters();
	return { cart, favorites };
}
