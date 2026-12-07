import { formatPrice, products } from '../../data/products.js';

export function initBrandPages() {
	const root = document.querySelector('[data-brand-products]');
	if (!root) return;
	root.replaceChildren();
	products.filter((product) => product.brand === 'Valentino').forEach((product) => {
		const card = document.createElement('a');
		card.className = 'info-page__card';
		card.href = '/product.html?id=' + encodeURIComponent(product.id);
		const image = document.createElement('img');
		image.src = product.image;
		image.alt = product.imageAlt;
		image.loading = 'lazy';
		const title = document.createElement('strong');
		title.textContent = product.title;
		const price = document.createElement('span');
		price.textContent = formatPrice(product.price);
		card.append(image, title, price);
		root.append(card);
	});
}