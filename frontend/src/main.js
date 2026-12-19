import '@a1rth/css-normalize';
import './styles/main.scss';
import './styles/layout/navigation.scss';

import { initCategoryExpand } from './app/scripts/home-navigation.js';
import { initApp } from './app/scripts/init.js';
import { initReviewsSlider } from './app/scripts/reviews-slider.js';
import { initSeoHome } from './app/scripts/seo-home.js';
import { initShopPages } from './app/scripts/shop-pages.js';
import { initNavigation } from './app/scripts/navigation.js';
import { initHomeProductSliders } from './app/scripts/home-products.js';
import { initAccountPages } from './app/scripts/account-pages.js';
import { initContactMap } from './app/scripts/contact-map.js';
import { initModals } from './app/scripts/modals.js';
import { initBrandPages } from './app/scripts/brand-pages.js';
import { initMobileSearch } from './app/scripts/mobile-search.js';
import { initFormValidation } from './app/scripts/form-validation.js';

document.addEventListener('DOMContentLoaded', () => {
	const app = initApp();
	initNavigation();
	initCategoryExpand();
	initReviewsSlider();
	initHomeProductSliders();
	initSeoHome();
	initContactMap();
	initBrandPages();
	initMobileSearch();
	initFormValidation();

	app.ready.then(() => {
		initShopPages(app);
		initAccountPages(app);
		initModals(app);
	}).catch((error) => console.error('Ошибка инициализации магазина:', error));
});
