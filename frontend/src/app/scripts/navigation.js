// МОБИЛЬНОЕ МЕНЮ И ВЫПАДАЮЩИЕ КАТЕГОРИИ
export function initNavigation() {
	const menu = document.querySelector('[data-mobile-menu]');
	const overlay = document.querySelector('[data-mobile-menu-overlay]');
	const toggle = document.querySelector('[data-mobile-menu-toggle]');
	const closeButton = document.querySelector('[data-mobile-menu-close]');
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
	const more = document.querySelector('[data-nav-more]');
	const moreMenu = document.querySelector('[data-nav-more-menu]');
	if (more && moreMenu) {
		const closeMore = () => { moreMenu.classList.remove('is-open'); more.setAttribute('aria-expanded', 'false'); };
		more.addEventListener('click', (event) => {
			event.stopPropagation();
			const open = !moreMenu.classList.contains('is-open');
			moreMenu.classList.toggle('is-open', open);
			more.setAttribute('aria-expanded', String(open));
		});
		document.addEventListener('click', (event) => { if (!moreMenu.contains(event.target) && !more.contains(event.target)) closeMore(); });
		document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMore(); });
	}
}
