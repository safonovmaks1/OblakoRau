// МОБИЛЬНОЕ МЕНЮ И ВЫПАДАЮЩИЕ КАТЕГОРИИ
// СОБИРАЕМ МОБИЛЬНОЕ ДЕРЕВО ИЗ АКТУАЛЬНОЙ НАВИГАЦИИ DESKTOP
function buildMobileCategoryPanels(menu) {
	const catalogPanel = menu?.querySelector('[data-menu-panel="catalog"]');
	const desktopNav = document.querySelector('.catalog-nav__inner');
	const viewport = menu?.querySelector('.mobile-menu__viewport');
	if (!catalogPanel || !desktopNav || !viewport) return;

	const back = catalogPanel.querySelector('[data-menu-back]');
	const caption = catalogPanel.querySelector('.mobile-menu__caption');
	if (!back || !caption) return;

	menu.querySelectorAll('[data-menu-panel]').forEach((panel) => {
		if (!['main', 'catalog'].includes(panel.dataset.menuPanel)) panel.remove();
	});
	catalogPanel.replaceChildren(back, caption);

	const addLink = (parent, source, label = source.textContent.trim()) => {
		const link = document.createElement('a');
		link.className = 'mobile-menu__link';
		link.href = source.getAttribute('href') || source.href;
		link.textContent = label;
		parent.append(link);
		return link;
	};

	let panelIndex = 0;
	[...desktopNav.children].forEach((item) => {
		if (item.matches('.catalog-nav__item--catalog, [data-nav-more], [data-nav-more-menu]')) return;

		if (item.matches('.catalog-nav__item')) {
			const mainLink = item.querySelector(':scope > a');
			if (!mainLink) return;
			const dropdownLinks = [...item.querySelectorAll(':scope > .catalog-nav__dropdown a')];
			if (!dropdownLinks.length) {
				addLink(catalogPanel, mainLink);
				return;
			}

			const panelName = 'category-' + panelIndex++;
			const openButton = document.createElement('button');
			openButton.className = 'mobile-menu__link';
			openButton.type = 'button';
			openButton.dataset.menuOpen = panelName;
			openButton.append(document.createTextNode(mainLink.textContent.trim()));
			const arrow = document.createElement('span');
			arrow.textContent = '→';
			openButton.append(arrow);
			catalogPanel.append(openButton);

			const panel = document.createElement('section');
			panel.className = 'mobile-menu__panel';
			panel.dataset.menuPanel = panelName;
			panel.setAttribute('aria-hidden', 'true');
			panel.setAttribute('inert', '');
			const panelBack = document.createElement('button');
			panelBack.className = 'mobile-menu__back';
			panelBack.type = 'button';
			panelBack.dataset.menuBack = '';
			panelBack.textContent = '← Каталог';
			const panelCaption = document.createElement('p');
			panelCaption.className = 'mobile-menu__caption';
			panelCaption.textContent = mainLink.textContent.trim();
			panel.append(panelBack, panelCaption);

			const seen = new Set();
			[mainLink, ...dropdownLinks].forEach((source) => {
				const href = source.getAttribute('href') || source.href;
				if (seen.has(href)) return;
				seen.add(href);
				addLink(panel, source);
			});
			viewport.append(panel);
			return;
		}

		if (item.matches('a[href]')) addLink(catalogPanel, item);
	});
}

export function initNavigation() {
	const menu = document.querySelector('[data-mobile-menu]');
	const overlay = document.querySelector('[data-mobile-menu-overlay]');
	const toggle = document.querySelector('[data-mobile-menu-toggle]');
	const closeButton = document.querySelector('[data-mobile-menu-close]');
	buildMobileCategoryPanels(menu);
	const panels = [...document.querySelectorAll('[data-menu-panel]')];
	const history = ['main'];
	let lastFocused = null;

	if (menu && overlay && toggle && panels.length) {
		const setPanel = (name) => {
			panels.forEach((panel) => {
				const active = panel.dataset.menuPanel === name;
				panel.classList.toggle('is-active', active);
				panel.setAttribute('aria-hidden', String(!active));
				panel.toggleAttribute('inert', !active);
				if (active) panel.scrollTop = 0;
			});
		};
		const openMenu = () => {
			lastFocused = document.activeElement;
			menu.classList.add('is-open');
			overlay.classList.add('is-visible');
			menu.setAttribute('aria-hidden', 'false');
			menu.removeAttribute('inert');
			overlay.setAttribute('aria-hidden', 'false');
			toggle.setAttribute('aria-expanded', 'true');
			toggle.setAttribute('aria-label', 'Закрыть меню');
			document.body.classList.add('menu-is-open');
			history.splice(0, history.length, 'main');
			setPanel('main');
			closeButton?.focus();
		};
		const closeMenu = () => {
			menu.classList.remove('is-open');
			overlay.classList.remove('is-visible');
			menu.setAttribute('aria-hidden', 'true');
			menu.setAttribute('inert', '');
			overlay.setAttribute('aria-hidden', 'true');
			toggle.setAttribute('aria-expanded', 'false');
			toggle.setAttribute('aria-label', 'Открыть меню');
			document.body.classList.remove('menu-is-open');
			history.splice(0, history.length, 'main');
			setPanel('main');
			if (lastFocused instanceof HTMLElement) lastFocused.focus();
		};
		toggle.addEventListener('click', () => menu.classList.contains('is-open') ? closeMenu() : openMenu());
		closeButton?.addEventListener('click', closeMenu);
		overlay.addEventListener('click', closeMenu);
		menu.querySelectorAll('[data-menu-open]').forEach((button) => {
			button.addEventListener('click', () => {
				const next = button.dataset.menuOpen;
				if (!panels.some((panel) => panel.dataset.menuPanel === next)) return;
				history.push(next);
				setPanel(next);
				panels.find((panel) => panel.dataset.menuPanel === next)?.querySelector('a,button')?.focus();
			});
		});
		menu.querySelectorAll('[data-menu-back]').forEach((button) => {
			button.addEventListener('click', () => {
				if (history.length > 1) history.pop();
				setPanel(history[history.length - 1]);
				panels.find((panel) => panel.dataset.menuPanel === history[history.length - 1])?.querySelector('a,button')?.focus();
			});
		});
		menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
		document.addEventListener('keydown', (event) => {
			if (!menu.classList.contains('is-open')) return;
			if (event.key === 'Escape') closeMenu();
			if (event.key === 'Tab') {
				const focusable = [...menu.querySelectorAll('a[href], button:not([disabled])')].filter((node) => node.getClientRects().length);
				if (!focusable.length) return;
				const first = focusable[0], last = focusable[focusable.length - 1];
				if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
				else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
			}
		});
		window.addEventListener('resize', () => {
			if (window.matchMedia('(min-width: 768px)').matches && menu.classList.contains('is-open')) closeMenu();
		}, { passive: true });
	}

	document.querySelectorAll('[data-info-sidebar] a').forEach((link) => {
		const current = new URL(link.href, location.origin).pathname === location.pathname;
		if (current) { link.classList.add('is-active'); link.setAttribute('aria-current', 'page'); }
	});
	// ДОПОЛНИТЕЛЬНОЕ МЕНЮ ПО ФАКТИЧЕСКОМУ ПЕРЕПОЛНЕНИЮ
	const navInner = document.querySelector('.catalog-nav__inner');
	const more = navInner?.querySelector('[data-nav-more]');
	const moreMenu = navInner?.querySelector('[data-nav-more-menu]');

	if (navInner && more && moreMenu) {
		const getTopLevelItems = () => [...navInner.children].filter((node) => node !== more && node !== moreMenu);
		const closeMore = () => {
			moreMenu.classList.remove('is-open');
			more.setAttribute('aria-expanded', 'false');
		};
		const openMore = () => {
			if (more.hidden) return;
			moreMenu.classList.add('is-open');
			more.setAttribute('aria-expanded', 'true');
		};
		const renderMoreMenu = (overflowItems) => {
			moreMenu.replaceChildren();
			overflowItems.forEach((item) => {
				const group = document.createElement('div');
				group.className = 'catalog-nav__more-group';
				const addLink = (source, className = '') => {
					const link = document.createElement('a');
					link.href = source.href;
					link.className = 'catalog-nav__more-link' + (className ? ' ' + className : '');
					link.textContent = source.textContent.trim();
					group.append(link);
				};
				const mainLink = item.matches('a') ? item : item.querySelector(':scope > a');
				if (mainLink) addLink(mainLink);
				item.querySelectorAll(':scope > .catalog-nav__dropdown a').forEach((link) => addLink(link, 'catalog-nav__more-link--sub'));
				if (group.childElementCount) moreMenu.append(group);
			});
		};

		const updateOverflow = () => {
			if (window.matchMedia('(max-width: 767.98px)').matches) {
				closeMore();
				more.hidden = true;
				return;
			}

			const items = getTopLevelItems();
			items.forEach((item) => {
				item.classList.remove('is-overflowed');
				item.removeAttribute('aria-hidden');
				item.removeAttribute('inert');
				item.style.removeProperty('display');
			});

			const previousJustify = navInner.style.justifyContent;
			navInner.style.justifyContent = 'flex-start';
			const styles = getComputedStyle(navInner);
			const gap = Number.parseFloat(styles.columnGap || styles.gap) || 0;
			const padding = (Number.parseFloat(styles.paddingLeft) || 0) + (Number.parseFloat(styles.paddingRight) || 0);
			const available = Math.max(0, navInner.clientWidth - padding);
			const widths = items.map((item) => item.getBoundingClientRect().width);
			const totalWidth = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, items.length - 1) * gap;

			let overflow = [];
			if (totalWidth > available + 1) {
				more.hidden = false;
				more.style.display = 'flex';
				const moreWidth = more.getBoundingClientRect().width || 38;
				const itemSpace = Math.max(0, available - moreWidth - gap);
				let used = 0;
				let visibleCount = 0;
				items.forEach((item, index) => {
					const width = widths[index];
					const nextUsed = used + width + (visibleCount ? gap : 0);
					if (nextUsed <= itemSpace + 1) {
						used = nextUsed;
						visibleCount += 1;
						return;
					}
					overflow.push(item);
				});
			}

			overflow.forEach((item) => {
				item.classList.add('is-overflowed');
				item.setAttribute('aria-hidden', 'true');
				item.setAttribute('inert', '');
			});
			renderMoreMenu(overflow);
			more.hidden = overflow.length === 0;
			more.classList.toggle('is-visible', overflow.length > 0);
			more.style.removeProperty('display');
			navInner.style.justifyContent = previousJustify;
			if (!overflow.length) closeMore();
		};

		more.addEventListener('pointerenter', openMore);
		more.addEventListener('pointerleave', (event) => {
			if (event.relatedTarget && moreMenu.contains(event.relatedTarget)) return;
			closeMore();
		});
		moreMenu.addEventListener('pointerleave', (event) => {
			if (event.relatedTarget && more.contains(event.relatedTarget)) return;
			closeMore();
		});
		more.addEventListener('focus', openMore);
		more.addEventListener('blur', (event) => {
			if (!moreMenu.contains(event.relatedTarget)) closeMore();
		});
		moreMenu.addEventListener('focusout', (event) => {
			if (!moreMenu.contains(event.relatedTarget) && event.relatedTarget !== more) closeMore();
		});
		moreMenu.addEventListener('click', (event) => {
			if (event.target.closest('a')) closeMore();
		});
		document.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') {
				closeMore();
				more.blur();
			}
		});

		let resizeFrame = 0;
		const scheduleUpdate = () => {
			cancelAnimationFrame(resizeFrame);
			resizeFrame = requestAnimationFrame(updateOverflow);
		};
		if ('ResizeObserver' in window) {
			const observer = new ResizeObserver(scheduleUpdate);
			observer.observe(navInner);
		}
		window.addEventListener('resize', scheduleUpdate, { passive: true });
		if (document.fonts?.ready) document.fonts.ready.then(scheduleUpdate);
		scheduleUpdate();
	}
}