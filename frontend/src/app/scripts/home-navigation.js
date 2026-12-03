export function initHomeNavigation() {
	const navigation = document.querySelector('.catalog-nav');
	const navigationInner = navigation?.querySelector('.catalog-nav__inner');

	if (!navigationInner) return;

	const links = [...navigationInner.querySelectorAll('a')];
	const moreButton = navigationInner.querySelector('.catalog-nav__more');

	if (!links.length || !moreButton) return;

	let dropdown = navigationInner.querySelector('.catalog-nav__dropdown');

	if (!dropdown) {
		dropdown = document.createElement('div');
		dropdown.className = 'catalog-nav__dropdown';

		moreButton.insertAdjacentElement('afterend', dropdown);
	}

	moreButton.setAttribute('aria-expanded', 'false');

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

		const isOpen = dropdown.classList.contains('is-open');

		if (isOpen) {
			closeDropdown();
		} else {
			openDropdown();
		}
	});

	dropdown.addEventListener('click', (event) => {
		if (event.target.closest('a')) {
			closeDropdown();
		}
	});

	document.addEventListener('click', (event) => {
		if (!navigation.contains(event.target)) {
			closeDropdown();
		}
	});

	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') {
			closeDropdown();
		}
	});

	function updateNavigation() {
		closeDropdown();

		dropdown.innerHTML = '';

		links.forEach((link) => {
			link.hidden = false;
			link.style.display = '';
		});

		moreButton.style.display = 'none';

		const availableWidth = navigationInner.clientWidth;

		const styles = window.getComputedStyle(navigationInner);
		const gap = parseFloat(styles.columnGap) || 0;

		const moreWidth = moreButton.offsetWidth;

		let totalWidth = links.reduce((sum, link) => {
			return sum + link.offsetWidth;
		}, 0);

		totalWidth += gap * (links.length - 1);

		const hiddenLinks = [];

		while (totalWidth + moreWidth + gap > availableWidth && links.length - hiddenLinks.length > 1) {
			const link = links[links.length - 1 - hiddenLinks.length];

			totalWidth -= link.offsetWidth + gap;

			link.style.display = 'none';

			hiddenLinks.unshift(link);
		}

		if (!hiddenLinks.length) {
			moreButton.style.display = 'none';
			return;
		}

		moreButton.style.display = 'flex';

		hiddenLinks.forEach((link) => {
			const dropdownLink = link.cloneNode(true);

			dropdownLink.removeAttribute('style');
			dropdownLink.removeAttribute('hidden');

			dropdown.append(dropdownLink);
		});
	}

	const resizeObserver = new ResizeObserver(() => {
		updateNavigation();
	});

	resizeObserver.observe(navigationInner);

	window.addEventListener('resize', updateNavigation);

	if (document.fonts?.ready) {
		document.fonts.ready.then(updateNavigation);
	}

	updateNavigation();
}

export function initCategoryExpand() {
	document.querySelectorAll('.category-card').forEach((card) => {
		const list = card.querySelector('ul');

		if (!list) return;

		const items = [...list.children];
		const visibleCount = 10;

		if (items.length <= visibleCount) return;

		const hiddenItems = items.slice(visibleCount);

		hiddenItems.forEach((item) => {
			item.hidden = true;
		});

		const moreItem = document.createElement('li');
		moreItem.className = 'category-card__more-item';

		const moreLink = document.createElement('button');

		moreLink.className = 'category-card__more';
		moreLink.type = 'button';
		moreLink.textContent = '+ Ещё';

		moreLink.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();

			hiddenItems.forEach((item) => {
				item.hidden = false;
			});

			moreItem.remove();
		});

		moreItem.append(moreLink);
		list.append(moreItem);
	});
}
