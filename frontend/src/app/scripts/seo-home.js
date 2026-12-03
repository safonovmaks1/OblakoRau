export function initSeoHome() {
	const content = document.querySelector('.seo-home__content');
	const button = content?.querySelector('.seo-home__more');

	if (!content || !button) return;

	button.addEventListener('click', () => {
		const isExpanded = content.classList.toggle('is-expanded');

		button.setAttribute('aria-expanded', String(isExpanded));

		button.textContent = isExpanded ? button.dataset.hideText : button.dataset.showText;
	});
}
