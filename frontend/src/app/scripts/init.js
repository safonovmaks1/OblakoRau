import {
	createCartService,
	STORAGE_KEY as CART_STORAGE_KEY,
} from '../../services/cart/cart-service.js';
import {
	createFavoritesService,
	STORAGE_KEY as FAVORITES_STORAGE_KEY,
} from '../../services/favorites/favorites-service.js';
import { createLocalStorageAdapter } from '../../services/storage/local-storage-adapter.js';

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

	function updateCounters() {
		const cartCount = cart.getItemCount();
		const favoritesCount = favorites.getItemCount();

		cartCounters.forEach((counter) => {
			counter.textContent = String(cartCount);
		});

		favoritesCounters.forEach((counter) => {
			counter.textContent = String(favoritesCount);
		});
	}

	cart.subscribe(updateCounters);
	favorites.subscribe(updateCounters);
	updateCounters();

	return { cart, favorites };
}
