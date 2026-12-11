// НАВИГАЦИЯ КАТАЛОГА

export function initHomeNavigation() {
	const navigation = document.querySelector('.catalog-nav');
	const navigationInner = navigation?.querySelector('.catalog-nav__inner');

	if (!navigationInner) return;


	const links = [...navigationInner.querySelectorAll(':scope > a')];
	const moreButton = navigationInner.querySelector('.catalog-nav__more');

	if (!links.length || !moreButton) return;

	let dropdown = navigationInner.querySelector('.catalog-nav__dropdown');

	if (!dropdown) {
		dropdown = document.createElement('div');
		dropdown.className = 'catalog-nav__dropdown';
		moreButton.insertAdjacentElement('afterend', dropdown);
	}

	function closeDropdown() {
		dropdown.classList.remove('is-open');
		moreButton.setAttribute('aria-expanded', 'false');
	}

	function openDropdown() {
		if (!dropdown.children.length) return;

		dropdown.classList.add('is-open');
		moreButton.setAttribute('aria-expanded', 'true');
	}

	moreButton.addEventListener('click', (event) => {
		event.stopPropagation();

		if (dropdown.classList.contains('is-open')) {
			closeDropdown();
		} else {
			openDropdown();
		}
	});

	dropdown.addEventListener('click', (event) => {
		if (event.target.closest('a')) closeDropdown();
	});

	document.addEventListener('click', (event) => {
		if (!navigation.contains(event.target)) closeDropdown();
	});

	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') closeDropdown();
	});

	function updateNavigation() {
		closeDropdown();

		links.forEach((link) => {
			link.hidden = false;
			link.style.display = '';
		});

		dropdown.replaceChildren();
		moreButton.style.display = 'flex';

		const availableWidth = navigationInner.clientWidth;
		const styles = window.getComputedStyle(navigationInner);
		const gap = parseFloat(styles.columnGap) || 0;
		const moreWidth = moreButton.getBoundingClientRect().width;

		let visibleLinks = [...links];
		let totalWidth = visibleLinks.reduce((sum, link) => {
			return sum + link.getBoundingClientRect().width;
		}, 0);

		totalWidth += gap * Math.max(0, visibleLinks.length - 1);

		if (totalWidth <= availableWidth) {
			moreButton.style.display = 'none';
			return;
		}

		const hiddenLinks = [];

		while (
			totalWidth + moreWidth + (visibleLinks.length ? gap : 0) > availableWidth &&
			visibleLinks.length > 1
		) {
			const link = visibleLinks.pop();

			totalWidth -= link.getBoundingClientRect().width;
			if (visibleLinks.length) totalWidth -= gap;

			link.style.display = 'none';
			hiddenLinks.unshift(link);
		}

		if (!hiddenLinks.length) {
			moreButton.style.display = 'none';
			return;
		}

		hiddenLinks.forEach((link) => {
			const dropdownLink = link.cloneNode(true);
			dropdownLink.removeAttribute('style');
			dropdownLink.removeAttribute('hidden');
			dropdown.append(dropdownLink);
		});
	}

	if ('ResizeObserver' in window) {
		const resizeObserver = new ResizeObserver(updateNavigation);
		resizeObserver.observe(navigationInner);
	}

	window.addEventListener('resize', updateNavigation, { passive: true });

	if (document.fonts?.ready) {
		document.fonts.ready.then(updateNavigation);
	}

	updateNavigation();
}

// ПРЕВЬЮ КАТЕГОРИЙ

export function initCategoryExpand() {
	document.querySelectorAll('.category-card').forEach((sourceCard) => {
		let card = sourceCard;

		// Убираем вложенные интерактивные элементы из ссылки-карточки.
		if (card instanceof HTMLAnchorElement) {
			const href = card.getAttribute('href');
			const article = document.createElement('article');
			article.className = card.className;
			while (card.firstChild) article.append(card.firstChild);

			const imageWrap = article.querySelector('.category-card__image');
			if (imageWrap && href) {
				const imageLink = document.createElement('a');
				imageLink.className = 'category-card__image-link';
				imageLink.href = href;
				imageLink.setAttribute('aria-label', article.querySelector('h2')?.textContent.trim() || 'Открыть категорию');
				while (imageWrap.firstChild) imageLink.append(imageWrap.firstChild);
				imageWrap.append(imageLink);
			}

			const heading = article.querySelector('h2');
			if (heading && href) {
				const headingLink = document.createElement('a');
				headingLink.href = href;
				headingLink.textContent = heading.textContent.trim();
				headingLink.setAttribute('aria-label', 'Открыть категорию: ' + headingLink.textContent);
				heading.replaceChildren(headingLink);
			}
			card.replaceWith(article);
			card = article;
		}

		const list = card.querySelector('ul');
		if (!list || list.dataset.teaserReady === 'true') return;

		const items = [...list.children];
		const visibleCount = 10;
		if (items.length <= visibleCount) return;

		const hiddenItems = items.slice(visibleCount);
		hiddenItems.forEach((item) => { item.hidden = true; });

		const moreItem = document.createElement('li');
		moreItem.className = 'category-card__more-item';
		const moreButton = document.createElement('button');
		moreButton.className = 'category-card__more';
		moreButton.type = 'button';
		moreButton.setAttribute('aria-expanded', 'false');
		moreButton.textContent = `+ Ещё ${hiddenItems.length}`;
		moreButton.addEventListener('click', () => {
			const expanded = moreButton.getAttribute('aria-expanded') !== 'true';
			hiddenItems.forEach((item) => { item.hidden = !expanded; });
			moreButton.setAttribute('aria-expanded', String(expanded));
			moreButton.textContent = expanded ? 'Свернуть' : `+ Ещё ${hiddenItems.length}`;
		});
		moreItem.append(moreButton);
		list.append(moreItem);
		list.dataset.teaserReady = 'true';
	});
}
