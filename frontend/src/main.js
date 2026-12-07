import '@a1rth/css-normalize';
import './styles/main.scss';
import './styles/layout/navigation.scss';

import { initCategoryExpand, initHomeNavigation } from './app/scripts/home-navigation.js';
import { initApp } from './app/scripts/init.js';
import { initReviewsSlider } from './app/scripts/reviews-slider.js';
import { initSeoHome } from './app/scripts/seo-home.js';
import { initShopPages } from './app/scripts/shop-pages.js';
import { initNavigation } from './app/scripts/navigation.js';

document.addEventListener('DOMContentLoaded', () => {
	const app = initApp();
	initNavigation();
	initHomeNavigation();
	initCategoryExpand();
	initReviewsSlider();
	initSeoHome();
	initShopPages(app);
});
