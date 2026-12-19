// МОДАЛЬНЫЕ ОКНА И КНОПКА ПРОКРУТКИ НАВЕРХ
import { getProduct, formatPrice } from '../../data/products.js';
import { mockApi } from '../../services/api/mock-api.js';

export function initModals(app) {
	let activeModal = null;
	let previousFocus = null;
	let quickViewProduct = null;
	let quickViewVariant = null;
	let quickViewQuantity = 1;

	const getFocusable = (modal) => [...modal.querySelectorAll(
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
	)].filter((node) => node.getClientRects().length);

	const close = () => {
		if (!activeModal) return;
		activeModal.hidden = true;
		activeModal.classList.remove('is-open');
		activeModal.setAttribute('aria-hidden', 'true');
		document.body.classList.remove('modal-open');
		const restore = previousFocus;
		activeModal = null;
		previousFocus = null;
		if (restore instanceof HTMLElement) restore.focus();
	};

	const quickView = document.querySelector('#checkout-card');
	const renderQuickView = (product) => {
		if (!quickView || !product) return;
		quickViewProduct = product;
		quickViewVariant = product.variants.find((variant) => variant.stock > 0) || product.variants[0];
		quickViewQuantity = 1;
		const set = (name, value) => {
			const node = quickView.querySelector('[data-quick-view-' + name + ']');
			if (node) node.textContent = value || '';
		};
		set('title', product.title);
		set('brand', product.brand);
		set('sku', 'Артикул: ' + product.sku);
		set('price', formatPrice(product.price));
		set('description', product.description);
		const image = quickView.querySelector('[data-quick-view-image]');
		if (image) { image.src = product.image; image.alt = product.imageAlt || product.title; }
		const link = quickView.querySelector('[data-quick-view-link]');
		if (link) link.href = '/product.html?id=' + encodeURIComponent(product.id);
		const variants = quickView.querySelector('[data-quick-view-variants]');
		if (variants) {
			variants.replaceChildren();
			const label = document.createElement('span');
			label.className = 'quick-view__label';
			label.textContent = product.category.includes('shoes') ? 'Размер обуви' : 'Размер / вариант';
			const options = document.createElement('div');
			options.className = 'quick-view__variant-list';
			product.variants.forEach((variant) => {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'quick-view__variant';
				button.textContent = variant.label;
				button.dataset.variantId = variant.id;
				button.disabled = variant.stock < 1;
				button.setAttribute('aria-pressed', String(variant.id === quickViewVariant?.id));
				options.append(button);
			});
			variants.append(label, options);
		}
		const favorite = quickView.querySelector('[data-quick-view-favorite]');
		if (favorite) {
			const active = app?.favorites?.hasItem(product.id) || false;
			favorite.textContent = active ? '♥ В избранном' : '♡ В избранное';
			favorite.setAttribute('aria-pressed', String(active));
		}
		const buy = quickView.querySelector('[data-buy-product]');
		if (buy) buy.dataset.buyProduct = product.title;
		updateQuickViewControls();
	};

	function updateQuickViewControls() {
		if (!quickView || !quickViewProduct || !quickViewVariant) return;
		quickView.querySelectorAll('[data-variant-id]').forEach((button) => {
			button.setAttribute('aria-pressed', String(button.dataset.variantId === quickViewVariant.id));
		});
		const quantity = quickView.querySelector('[data-quick-view-quantity]');
		const stock = quickView.querySelector('[data-quick-view-stock]');
		const minus = quickView.querySelector('[data-quick-view-minus]');
		const plus = quickView.querySelector('[data-quick-view-plus]');
		const add = quickView.querySelector('[data-quick-view-add]');
		if (quantity) quantity.textContent = String(quickViewQuantity);
		if (stock) stock.textContent = quickViewVariant.stock > 0 ? 'В наличии' : 'Нет в наличии';
		if (minus) minus.disabled = quickViewQuantity <= 1;
		if (plus) plus.disabled = quickViewQuantity >= quickViewVariant.stock;
		if (add) add.disabled = quickViewVariant.stock < 1;
	}

	quickView?.addEventListener('click', (event) => {
		const variantButton = event.target.closest('[data-variant-id]');
		if (variantButton && quickView.contains(variantButton)) {
			quickViewVariant = quickViewProduct?.variants.find((variant) => variant.id === variantButton.dataset.variantId) || quickViewVariant;
			quickViewQuantity = 1;
			updateQuickViewControls();
			return;
		}
		if (event.target.closest('[data-quick-view-minus]')) {
			quickViewQuantity = Math.max(1, quickViewQuantity - 1);
			updateQuickViewControls();
		}
		if (event.target.closest('[data-quick-view-plus]')) {
			quickViewQuantity = Math.min(quickViewVariant.stock, quickViewQuantity + 1);
			updateQuickViewControls();
		}
		if (event.target.closest('[data-quick-view-add]') && quickViewProduct && quickViewVariant) {
			try {
				app.cart.addItem({ id: quickViewProduct.id, variantId: quickViewVariant.id, stock: quickViewVariant.stock }, quickViewQuantity);
				const add = quickView.querySelector('[data-quick-view-add]');
				add.textContent = 'Добавлено в корзину';
			} catch (error) {
				const stock = quickView.querySelector('[data-quick-view-stock]');
				if (stock) stock.textContent = error.message;
			}
		}
		if (event.target.closest('[data-quick-view-favorite]') && quickViewProduct && app?.favorites) {
			app.favorites.toggleItem(quickViewProduct.id);
			const favorite = quickView.querySelector('[data-quick-view-favorite]');
			const active = app.favorites.hasItem(quickViewProduct.id);
			favorite.textContent = active ? '♥ В избранном' : '♡ В избранное';
			favorite.setAttribute('aria-pressed', String(active));
		}
	});

	document.addEventListener('click', (event) => {
		const trigger = event.target.closest('[data-modal-open]');
		if (!trigger) return;
		const modal = document.querySelector(trigger.dataset.modalOpen);
		if (!modal) return;
		event.preventDefault();
		if (activeModal && activeModal !== modal) close();
		previousFocus = trigger;
		if (modal === quickView && trigger.dataset.quickViewId) {
			renderQuickView(getProduct(trigger.dataset.quickViewId));
		}
		const buyProduct = modal.querySelector('[data-buy-product]');
		if (buyProduct && trigger.dataset.buyProduct) {
			buyProduct.textContent = trigger.dataset.buyProduct;
			const field = modal.querySelector('[name="product"]');
			if (field) field.value = trigger.dataset.buyProduct;
		}
		activeModal = modal;
		modal.hidden = false;
		modal.classList.add('is-open');
		modal.setAttribute('aria-hidden', 'false');
		document.body.classList.add('modal-open');
		getFocusable(modal)[0]?.focus();
	});

	document.addEventListener('click', (event) => {
		if (event.target.closest('[data-modal-close],[data-modal-overlay]')) close();
	});
	document.addEventListener('keydown', (event) => {
		if (!activeModal) return;
		if (event.key === 'Escape') { event.preventDefault(); close(); return; }
		if (event.key !== 'Tab') return;
		const focusable = getFocusable(activeModal);
		if (!focusable.length) { event.preventDefault(); return; }
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
		else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
	});

	document.querySelectorAll('[data-demo-modal-form]').forEach((form) => form.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!form.reportValidity()) return;
		const message = form.querySelector('[data-modal-message]');
		const modalId = form.closest('[data-modal]')?.id;
		const data = Object.fromEntries(new FormData(form));
		const submit = form.querySelector('[type="submit"]');
		const label = submit?.textContent;
		if (submit) { submit.disabled = true; submit.textContent = 'Отправка…'; }
		try {
			if (modalId === 'feedback') {
				await mockApi.submitReview({ name: data.name, email: data.email, rating: data.rating, text: data.message });
			} else {
				await mockApi.contact({
					name: data.name,
					email: data.email || '',
					phone: data.phone || '',
					message: [data.product ? 'Товар: ' + data.product : '', data.message || 'Заявка на покупку в один клик'].filter(Boolean).join(' — '),
				});
			}
			if (message) { message.textContent = modalId === 'feedback' ? 'Спасибо! Отзыв отправлен на модерацию.' : 'Сообщение сохранено. Мы получили вашу заявку в демо-системе.'; message.hidden = false; }
			form.reset();
		} catch (error) {
			if (message) { message.textContent = error.message; message.hidden = false; message.classList.add('is-error'); }
		} finally {
			if (submit) { submit.disabled = false; submit.textContent = label || 'Отправить'; }
		}
	}));

	const topButton = document.querySelector('[data-scroll-top]');
	topButton?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
	window.addEventListener('scroll', () => {
		if (topButton) topButton.classList.toggle('is-visible', window.scrollY > 500);
	}, { passive: true });
}