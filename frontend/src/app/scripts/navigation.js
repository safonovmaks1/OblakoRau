// МОБИЛЬНОЕ МЕНЮ И ВЫПАДАЮЩИЕ КАТЕГОРИИ
export function initNavigation() {
	const menu = document.querySelector('[data-mobile-menu]');
	const overlay = document.querySelector('[data-mobile-menu-overlay]');
	const toggle = document.querySelector('[data-mobile-menu-toggle]');
	const close = document.querySelector('[data-mobile-menu-close]');
	const panels = [...document.querySelectorAll('[data-menu-panel]')];
	const history = ['main'];

	if (menu && overlay && toggle) {
		const setPanel = (name) => {
			panels.forEach((panel) => panel.classList.toggle('is-active', panel.dataset.menuPanel === name));
		};
		const openMenu = () => {
			menu.classList.add('is-open');
			overlay.classList.add('is-visible');
			menu.setAttribute('aria-hidden', 'false');
			toggle.setAttribute('aria-expanded', 'true');
			document.body.classList.add('menu-is-open');
			history.splice(0, history.length, 'main');
			setPanel('main');
		};
		const closeMenu = () => {
			menu.classList.remove('is-open');
			overlay.classList.remove('is-visible');
			menu.setAttribute('aria-hidden', 'true');
			toggle.setAttribute('aria-expanded', 'false');
			document.body.classList.remove('menu-is-open');
		};
		toggle.addEventListener('click', openMenu);
		close?.addEventListener('click', closeMenu);
		overlay.addEventListener('click', closeMenu);
		menu.querySelectorAll('[data-menu-open]').forEach((button) => {
			button.addEventListener('click', () => {
				const next = button.dataset.menuOpen;
				if (!panels.some((panel) => panel.dataset.menuPanel === next)) return;
				history.push(next);
				setPanel(next);
			});
		});
		menu.querySelectorAll('[data-menu-back]').forEach((button) => {
			button.addEventListener('click', () => {
				if (history.length > 1) history.pop();
				setPanel(history[history.length - 1]);
			});
		});
		menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
		document.addEventListener('keydown', (event) => {
			if (event.key === 'Escape' && menu.classList.contains('is-open')) closeMenu();
		});
	}

	const more = document.querySelector('[data-nav-more]');
	const moreMenu = document.querySelector('[data-nav-more-menu]');
	if (more && moreMenu) {
		const closeMore = () => {
			moreMenu.classList.remove('is-open');
			more.setAttribute('aria-expanded', 'false');
		};
		more.addEventListener('click', (event) => {
			event.stopPropagation();
			const open = !moreMenu.classList.contains('is-open');
			moreMenu.classList.toggle('is-open', open);
			more.setAttribute('aria-expanded', String(open));
		});
		document.addEventListener('click', (event) => {
			if (!moreMenu.contains(event.target) && !more.contains(event.target)) closeMore();
		});
		document.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') closeMore();
		});
	}
}