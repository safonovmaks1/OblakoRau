import '@a1rth/css-normalize';
import './styles/main.scss';

import { initCategoryExpand, initHomeNavigation } from './app/scripts/home-navigation.js';
import { initApp } from './app/scripts/init.js';
import { initReviewsSlider } from './app/scripts/reviews-slider.js';
import { initSeoHome } from './app/scripts/seo-home.js';
import { initShopPages } from './app/scripts/shop-pages.js';

document.addEventListener('DOMContentLoaded', () => {
	const app = initApp();
	initHomeNavigation();
	initCategoryExpand();
	initReviewsSlider();
	initSeoHome();
	initShopPages(app);
});
