import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';
import { products, formatPrice } from '../../data/products.js';
import 'swiper/css';

// КАРУСЕЛИ ТОВАРОВ НА ГЛАВНОЙ
function createSlide(product) {
	const link = document.createElement('a');
	link.className = 'home-product-card swiper-slide';
	link.href = `/product.html?id=${encodeURIComponent(product.id)}`;
	const media = document.createElement('span');
	media.className = 'home-product-card__media';
	const image = document.createElement('img');
	image.src = product.image;
	image.alt = product.imageAlt;
	image.loading = 'lazy';
	media.append(image);
	const brand = document.createElement('span');
	brand.className = 'home-product-card__brand';
	brand.textContent = product.brand;
	const title = document.createElement('strong');
	title.className = 'home-product-card__title';
	title.textContent = product.title;
	const price = document.createElement('span');
	price.className = 'home-product-card__price';
	price.textContent = formatPrice(product.price);
	link.append(media, brand, title, price);
	return link;
}

export function initHomeProductSliders() {
	document.querySelectorAll('[data-home-products]').forEach((root) => {
		const type = root.dataset.homeProducts;
		const track = root.querySelector('.swiper-wrapper');
		const slider = root.querySelector('.swiper');
		const section = root.closest('.home-products');
		if (!track || !slider || !section) return;
		const chosen = type === 'new'
			? [...products].slice().reverse().slice(0, 6)
			: [...products].filter((product) => ['bags', 'clothing', 'women-shoes', 'men-shoes', 'glasses', 'accessories'].includes(product.category));
		track.replaceChildren(...chosen.map(createSlide));
		if (!chosen.length) return;
		const prev = section.querySelector('[data-products-prev]');
		const next = section.querySelector('[data-products-next]');
		new Swiper(slider, {
			modules: [Navigation],
			slidesPerView: 2,
			spaceBetween: 12,
			speed: 450,
			watchOverflow: true,
			navigation: { prevEl: prev, nextEl: next },
			breakpoints: {
				576: { slidesPerView: 3, spaceBetween: 14 },
				768: { slidesPerView: 4, spaceBetween: 16 },
				1200: { slidesPerView: 5, spaceBetween: 20 },
			},
		});
	});
}
