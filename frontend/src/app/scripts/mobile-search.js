import { formatPrice, products } from '../../data/products.js';

export function initMobileSearch() {
	const toggle = document.querySelector('[data-mobile-search-toggle]');
	const overlay = document.querySelector('[data-mobile-search]');
	const form = document.querySelector('[data-mobile-search-form]');
	const input = document.querySelector('[data-mobile-search-input]');
	const scope = document.querySelector('[data-mobile-search-scope]');
	const results = document.querySelector('[data-mobile-search-results]');
	const allLink = document.querySelector('[data-mobile-search-all]');
	if (!toggle || !overlay || !form || !input || !results) return;
	const isMobile = () => window.matchMedia('(max-width: 767.98px)').matches;
	const close = () => { overlay.hidden = true; document.body.classList.remove('mobile-search-open'); input.value = ''; results.replaceChildren(); if (allLink) allLink.hidden = true; };
	const open = () => { overlay.hidden = false; document.body.classList.add('mobile-search-open'); input.focus(); };
	toggle.addEventListener('click', (event) => { if (!isMobile()) return; event.preventDefault(); open(); });
	document.querySelectorAll('[data-mobile-search-close]').forEach((button) => button.addEventListener('click', close));
	document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !overlay.hidden) close(); });
	const render = () => {
		const query = input.value.trim().toLocaleLowerCase('ru'); results.replaceChildren();
		if (!query) { if (allLink) allLink.hidden = true; return; }
		const matches = products.filter((product) => [product.title, product.brand, product.sku].join(' ').toLocaleLowerCase('ru').includes(query)).slice(0, 6);
		matches.forEach((product) => {
			const link = document.createElement('a'); link.className = 'mobile-search__result'; link.href = '/product.html?id=' + encodeURIComponent(product.id);
			const image = document.createElement('img'); image.src = product.image; image.alt = product.imageAlt; image.loading = 'lazy';
			const info = document.createElement('span'); info.className = 'mobile-search__result-info';
			const title = document.createElement('strong'); title.textContent = product.title;
			const brand = document.createElement('small'); brand.textContent = product.brand;
			const price = document.createElement('b'); price.textContent = formatPrice(product.price);
			info.append(title, brand, price); link.append(image, info); results.append(link);
		});
		if (!matches.length) { const empty = document.createElement('p'); empty.className = 'mobile-search__empty'; empty.textContent = 'Ничего не найдено. Попробуйте изменить запрос.'; results.append(empty); }
		if (allLink) { allLink.href = '/catalog.html?q=' + encodeURIComponent(input.value.trim()); allLink.hidden = matches.length === 0; }
	};
	input.addEventListener('input', render); scope?.addEventListener('change', render);
	form.addEventListener('submit', (event) => { event.preventDefault(); const query = input.value.trim(); if (query) window.location.href = '/catalog.html?q=' + encodeURIComponent(query); });
	window.addEventListener('resize', () => { if (!isMobile() && !overlay.hidden) close(); }, { passive: true });
}